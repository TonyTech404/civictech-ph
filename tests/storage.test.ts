import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../worker/index';
import { sha256Hex } from '../functions/_lib/apiKeys';

test('Worker routes use real local D1 and R2 bindings', async (t) => {
  const platform = await getPlatformProxy<Env>({ persist: false });
  const env = { ...platform.env, API_RATE_LIMITER: { limit: async () => ({ success: true }) }, FORM_RATE_LIMITER: { limit: async () => ({ success: true }) }, USER_RATE_LIMITER: { limit: async () => ({ success: true }) }, CLERK_SECRET_KEY: 'test-secret', CLERK_ISSUER: 'https://clerk.test', RESEND_API_KEY: undefined, RESEND_AUDIENCE_ID: undefined };
  try {
    const schema = await readFile(new URL('../db/migrations/0001_initial.sql', import.meta.url), 'utf8');
    await env.DB.batch(schema.split(';').map((sql) => sql.trim()).filter(Boolean).map((sql) => env.DB.prepare(sql)));
    const migration = await readFile(new URL('../db/migrations/0002_key_identity.sql', import.meta.url), 'utf8');
    await env.DB.batch(migration.split(';').map(sql => sql.trim()).filter(Boolean).map(sql => env.DB.prepare(sql)));
    let currentRole = 'writer';
    let banned = false;
    let locked = false;
    let deleted = false;
    t.mock.method(globalThis, 'fetch', async () => deleted ? new Response(null, { status: 404 }) : Response.json({ id: 'test-writer', banned, locked, public_metadata: { role: currentRole },
      primary_email_address_id: 'email_1', email_addresses: [{ id: 'email_1', email_address: 'writer@example.org', verification: { status: 'verified' } }] }));
    const consent = await readFile(new URL('../db/migrations/0003_newsletter_consent.sql', import.meta.url), 'utf8');
    await env.DB.batch(consent.split(';').map(sql => sql.trim()).filter(Boolean).map(sql => env.DB.prepare(sql)));
    const token = 'ctph_integration_test';
    await env.DB.prepare(`INSERT INTO api_keys (user_id, role, label, key_prefix, key_hash, clerk_issuer)
      VALUES ('test-writer', 'writer', 'Test', 'ctph_test', ?, 'https://clerk.test')`)
      .bind(await sha256Hex(token)).run();
    const request = (path: string, method = 'GET', body?: unknown, auth = false) => worker.fetch(new Request(`https://civictech.test${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), env);

    assert.equal((await request('/api/articles', 'POST', { title: 'Denied' })).status, 401);
    const created = await request('/api/articles', 'POST', {
      title: 'D1 migration', deck: 'Integration test', content: 'Stored in D1', status: 'pending_review', category: 'events', eventDate: '2026-12-05',
    }, true);
    assert.equal(created.status, 201, await created.clone().text());
    const { slug } = await created.json() as { slug: string };
    await env.DB.prepare("UPDATE articles SET status = 'published' WHERE slug = ?").bind(slug).run();
    const draftResponse = await request('/api/articles', 'POST', { title: 'Private draft', deck: 'Private', content: 'Secret', status: 'draft' }, true);
    const draft = await draftResponse.json() as { slug: string };
    assert.equal((await request(`/api/articles?slug=${draft.slug}`)).status, 404);
    const ownDraft = await request(`/api/articles?slug=${draft.slug}`, 'GET', undefined, true);
    assert.equal(ownDraft.status, 200);
    assert.equal((await ownDraft.text()).includes('author_email'), false);
    await env.DB.prepare("UPDATE articles SET author_email = 'other@example.org' WHERE slug = ?").bind(draft.slug).run();
    assert.equal((await request(`/api/articles?slug=${draft.slug}`, 'GET', undefined, true)).status, 404);
    await env.DB.prepare("UPDATE api_keys SET clerk_issuer = 'https://wrong.test'").run();
    assert.equal((await request('/api/articles', 'POST', { title: 'Denied' }, true)).status, 401);
    await env.DB.prepare("UPDATE api_keys SET clerk_issuer = 'https://clerk.test'").run();
    currentRole = 'admin';
    // Promotion does not expand an older writer-scoped API key.
    assert.equal((await request(`/api/articles?slug=${draft.slug}`, 'GET', undefined, true)).status, 404);
    await env.DB.prepare("UPDATE api_keys SET role='admin'").run();
    assert.equal((await request(`/api/articles?slug=${draft.slug}`, 'GET', undefined, true)).status, 200);
    currentRole = 'writer';
    // Demotion caps even an admin-scoped key immediately.
    assert.equal((await request(`/api/articles?slug=${draft.slug}`, 'GET', undefined, true)).status, 404);
    for (const state of ['banned', 'locked', 'deleted', 'reader']) {
      banned = state === 'banned'; locked = state === 'locked'; deleted = state === 'deleted'; currentRole = state === 'reader' ? 'reader' : 'writer';
      assert.equal((await request('/api/articles', 'POST', { title: 'Denied' }, true)).status, 401);
    }
    banned = locked = deleted = false; currentRole = 'writer';
    await env.DB.prepare("UPDATE api_keys SET role='writer'").run();
    const list = await request('/api/articles');
    assert.equal(list.headers.get('Cache-Control'), 'no-store');
    const data = await list.json() as { articles: { slug: string; event_date: string }[] };
    assert.equal(data.articles[0].slug, slug);
    assert.equal(data.articles[0].event_date, '2026-12-05');
    // Without the form guard's fill time, the submission is refused and nothing is stored.
    assert.equal((await request('/api/contact', 'POST', { name: 'Test', email: 'test@example.org', message: 'D1 test' })).status, 400);
    assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM contact_messages').first<{ n: number }>())?.n, 0);
    assert.equal((await request('/api/newsletter', 'POST', { email: 'test@example.org', lang: 'en' })).status, 403);
    assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM newsletter_subscribers').first<{ n: number }>())?.n, 0);
    assert.equal((await request('/api/unknown')).status, 404);
    assert.equal((await request('/api/articles', 'PUT', {})).status, 405);
    const head = await request('/api/articles', 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');

    await t.test('authenticated JSON and multipart uploads round-trip through R2', async () => {
      const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
      const png = Buffer.from(base64, 'base64');
      const upload = { base64, mimeType: 'image/png', filename: '../../Budget cover.png' };
      assert.equal((await request('/api/upload-image', 'POST', upload)).status, 401);
      const response = await request('/api/upload-image', 'POST', upload, true);
      assert.equal(response.status, 201, await response.clone().text());
      const image = await response.json() as { url: string; path: string };
      assert.match(image.path, /^images\/budget-cover-[a-f0-9-]+\.png$/);
      const served = await request(image.url);
      assert.equal(served.status, 200);
      assert.equal(served.headers.get('Content-Type'), 'image/png');
      assert.match(served.headers.get('Cache-Control') || '', /immutable/);
      assert.deepEqual(Buffer.from(await served.arrayBuffer()), png);
      const stored = await env.UPLOADS.head(image.path);
      assert.equal(stored?.customMetadata?.uploadedBy, 'test-writer');
      const cached = await worker.fetch(new Request(`https://civictech.test${image.url}`, { headers: { 'If-None-Match': served.headers.get('ETag')! } }), env);
      assert.equal(cached.status, 304);
      const imageHead = await request(image.url, 'HEAD');
      assert.equal(imageHead.headers.get('Content-Length'), String(png.length));
      assert.equal(await imageHead.text(), '');
      assert.equal((await request('/media/images/missing.png')).status, 404);
      assert.equal((await request('/media/private.json')).status, 404);
      assert.equal((await request(image.url, 'DELETE')).status, 405);

      const form = new FormData();
      form.set('file', new Blob([png], { type: 'image/png' }), 'cover.png');
      const multipart = await worker.fetch(new Request('https://civictech.test/api/upload-image', {
        method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form,
      }), env);
      assert.equal(multipart.status, 201, await multipart.clone().text());
      const second = await multipart.json() as { path: string };
      assert.notEqual(second.path, image.path);

      for (const invalid of [{ ...upload, base64: '!!!=' }, { ...upload, mimeType: 'image/jpeg' }, { ...upload, base64: btoa('<html>bad</html>') }, null]) {
        assert.equal((await request('/api/upload-image', 'POST', invalid, true)).status, 400);
      }
      const tooLarge = { ...upload, base64: Buffer.alloc(5 * 1024 * 1024 + 1).toString('base64') };
      assert.equal((await request('/api/upload-image', 'POST', tooLarge, true)).status, 413);
      await env.DB.prepare("UPDATE api_keys SET role = 'reader'").run();
      assert.equal((await request('/api/upload-image', 'POST', upload, true)).status, 401);
      await env.DB.prepare("UPDATE api_keys SET role = 'writer'").run();

      const rpc = await request('/api/mcp', 'POST', {
        jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'upload_image', arguments: upload },
      }, true);
      const result = await rpc.json() as { result: { content: { text: string }[]; isError?: boolean } };
      assert.equal(result.result.isError, undefined);
      assert.match(JSON.parse(result.result.content[0].text).url, /^\/media\/images\//);
    });
  } finally {
    await platform.dispose();
  }
});
