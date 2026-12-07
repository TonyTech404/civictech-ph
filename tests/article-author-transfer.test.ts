import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../worker/index';

test('only admins can transfer articles to verified active staff, changing attribution and edit ownership together', async (t) => {
  const platform = await getPlatformProxy<Env>({ persist: false });
  const issuer = 'https://author-transfer.clerk.test';
  const env = { ...platform.env, CLERK_ISSUER: issuer, CLERK_SECRET_KEY: 'test-secret', CLERK_AUTHORIZED_PARTIES: 'https://civictech.test',
    API_RATE_LIMITER: { limit: async () => ({ success: true }) }, USER_RATE_LIMITER: { limit: async () => ({ success: true }) } };
  try {
    const schema = await readFile(new URL('../db/migrations/0001_initial.sql', import.meta.url), 'utf8');
    await env.DB.batch(schema.split(';').map(sql => sql.trim()).filter(Boolean).map(sql => env.DB.prepare(sql)));
    const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const jwk = { ...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'transfer-test', use: 'sig', alg: 'RS256' };
    const makeUser = (id: string, role: string) => ({ id, first_name: id, last_name: 'Author', image_url: '', banned: false, locked: false,
      public_metadata: { role }, unsafe_metadata: { bio: `Bio of ${id}` }, primary_email_address_id: `email_${id}`,
      email_addresses: [{ id: `email_${id}`, email_address: `${id}@example.org`, verification: { status: 'verified' } }] });
    const users = { admin: makeUser('admin', 'admin'), editor: makeUser('editor', 'editor'), old: makeUser('old', 'writer'), next: makeUser('next', 'writer'), reader: makeUser('reader', '') };
    let targetFailure = 0;
    t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.href === `${issuer}/.well-known/jwks.json`) return Response.json({ keys: [jwk] });
      assert.equal(url.origin, 'https://api.clerk.com');
      if (url.pathname === '/v1/users') return Response.json(Object.values(users));
      const id = decodeURIComponent(url.pathname.split('/').pop() || '') as keyof typeof users;
      if (id === 'next' && targetFailure) return new Response(null, { status: targetFailure });
      return users[id] ? Response.json(users[id]) : new Response(null, { status: 404 });
    });
    const tokens = new Map<string, string>();
    for (const id of Object.keys(users)) {
      const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'transfer-test' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ sub: id, sid: `sess_${id}`, iss: issuer, exp: Math.floor(Date.now() / 1000) + 600, azp: 'https://civictech.test' })).toString('base64url');
      const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${header}.${payload}`));
      tokens.set(id, `${header}.${payload}.${Buffer.from(signature).toString('base64url')}`);
    }
    const request = (id: string, body?: unknown, path = '/api/articles') => worker.fetch(new Request(`https://civictech.test${path}`, {
      method: body === undefined ? 'GET' : 'PATCH', headers: { 'Content-Type': 'application/json', ...(tokens.has(id) ? { Authorization: `Bearer ${tokens.get(id)}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), env);
    await env.DB.prepare(`INSERT INTO articles (slug, category, kicker_en, kicker_fil, title_en, title_fil, deck_en, deck_fil, body_en, body_fil,
      author_name, author_email, author_bio, status, is_featured, event_date) VALUES ('private-draft', 'events', 'Event', 'Kaganapan', 'Original title', 'Pamagat',
      'Deck', 'Buod', 'Private English content', 'Pribadong nilalaman', 'Old Author', 'old@example.org', 'Old bio', 'draft', 1, '2026-12-10')`).run();
    const row = () => env.DB.prepare("SELECT * FROM articles WHERE slug = 'private-draft'").first<Record<string, unknown>>();
    const before = await row();
    const transfer = { slug: 'private-draft', transferToUserId: 'next' };

    assert.equal((await request('anonymous', transfer)).status, 401);
    for (const id of ['old', 'next', 'editor', 'reader']) assert.equal((await request(id, transfer)).status, 403, id);
    assert.deepEqual(await row(), before);
    assert.equal((await request('admin', { ...transfer, transferToUserId: null })).status, 400);
    assert.equal((await request('admin', { ...transfer, transferToUserId: '' })).status, 400);
    assert.equal((await request('admin', { ...transfer, updateAuthor: true })).status, 400);
    assert.equal((await request('admin', { ...transfer, syncAuthorBio: 'conflict' })).status, 400);
    assert.equal((await request('admin', { ...transfer, transferToUserId: 'missing' })).status, 400);
    for (const state of ['reader', 'locked', 'banned', 'unverified', 'missing-primary', 'deleted', 'unavailable']) {
      users.next.public_metadata.role = state === 'reader' ? '' : 'writer';
      users.next.locked = state === 'locked'; users.next.banned = state === 'banned';
      users.next.email_addresses[0].verification.status = state === 'unverified' ? 'unverified' : 'verified';
      users.next.primary_email_address_id = state === 'missing-primary' ? 'missing' : 'email_next';
      targetFailure = state === 'deleted' ? 404 : state === 'unavailable' ? 503 : 0;
      assert.equal((await request('admin', transfer)).status, 400, state);
      assert.deepEqual(await row(), before, state);
    }
    users.next = makeUser('next', 'writer'); targetFailure = 0;
    assert.equal((await request('admin', { ...transfer, slug: 'missing' })).status, 404);

    const result = await request('admin', { ...transfer, authorName: 'Spoofed', authorBio: 'Spoofed bio', authorEmail: 'attacker@example.org', title: 'Unwanted edit', status: 'published' });
    assert.equal(result.status, 200, await result.clone().text());
    assert.equal((await result.json() as { authorName: string }).authorName, 'next Author');
    const after = await row();
    assert.equal(after?.author_name, 'next Author'); assert.equal(after?.author_email, 'next@example.org'); assert.equal(after?.author_bio, 'Bio of next');
    const withoutAuthor = (article: Record<string, unknown> | null) => Object.fromEntries(Object.entries(article || {}).filter(([key]) => !['author_name', 'author_email', 'author_bio', 'updated_at'].includes(key)));
    assert.deepEqual(withoutAuthor(after), withoutAuthor(before), 'Only author fields and update timestamp may change');
    assert.equal((await request('old', undefined, '/api/articles?slug=private-draft')).status, 404);
    const ownDraft = await request('next', undefined, '/api/articles?slug=private-draft');
    assert.equal(ownDraft.status, 200); assert.equal((await ownDraft.text()).includes('author_email'), false);
    const ownList = await request('next', undefined, '/api/articles?all=1');
    assert.equal((await ownList.json() as { articles: unknown[] }).articles.length, 1);
    const oldList = await request('old', undefined, '/api/articles?all=1');
    assert.equal((await oldList.json() as { articles: unknown[] }).articles.length, 0);
    const edit = { slug: 'private-draft', title: 'Edited by new author', deck: 'Deck', content: 'Updated', status: 'draft' };
    assert.equal((await request('old', edit)).status, 403);
    assert.equal((await request('next', edit)).status, 200);
    assert.equal((await row())?.author_email, 'next@example.org', 'Ordinary edits preserve the transferred author');

    // The picker remains private and omits accounts that the transfer would reject.
    users.editor.locked = true; users.old.email_addresses[0].verification.status = 'unverified';
    assert.equal((await request('anonymous', undefined, '/api/users?authors=1')).status, 401);
    assert.equal((await request('next', undefined, '/api/users?authors=1')).status, 403);
    const list = await request('admin', undefined, '/api/users?authors=1&query=Author');
    assert.equal(list.status, 200);
    assert.deepEqual((await list.json() as { users: { id: string }[] }).users.map(user => user.id).sort(), ['admin', 'next']);
  } finally { await platform.dispose(); }
});
