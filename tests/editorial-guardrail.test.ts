import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import { buildAuthorAvatarMap, lookupAuthorAvatar } from '../functions/_lib/authorAvatars';
import worker, { type Env } from '../worker/index';

test('writers must go through editorial approval to publish or edit published articles', async (t) => {
  const platform = await getPlatformProxy<Env>({ persist: false });
  const issuer = 'https://editorial-guardrail.clerk.test';
  const env = {
    ...platform.env,
    CLERK_ISSUER: issuer,
    CLERK_SECRET_KEY: 'test-secret',
    CLERK_AUTHORIZED_PARTIES: 'https://civictech.test',
    API_RATE_LIMITER: { limit: async () => ({ success: true }) },
    USER_RATE_LIMITER: { limit: async () => ({ success: true }) },
  };

  try {
    for (const file of ['../db/migrations/0001_initial.sql', '../db/migrations/0004_editorial_review.sql']) {
      const sqlText = await readFile(new URL(file, import.meta.url), 'utf8');
      await env.DB.batch(
        sqlText
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => env.DB.prepare(s))
      );
    }

    const pair = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify']
    );
    const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'guardrail-test', use: 'sig', alg: 'RS256' };
    const makeUser = (id: string, role: string) => ({
      id,
      first_name: id,
      last_name: 'Staff',
      image_url: '',
      banned: false,
      locked: false,
      public_metadata: { role },
      unsafe_metadata: {},
      primary_email_address_id: `email_${id}`,
      email_addresses: [{ id: `email_${id}`, email_address: `${id}@example.org`, verification: { status: 'verified' } }],
    });
    const users = {
      admin: makeUser('admin', 'admin'),
      editor: makeUser('editor', 'editor'),
      reviewer: makeUser('reviewer', 'reviewer'),
      writer: makeUser('writer', 'writer'),
    };

    t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.href === `${issuer}/.well-known/jwks.json`) return Response.json({ keys: [jwk] });
      const id = decodeURIComponent(url.pathname.split('/').pop() || '') as keyof typeof users;
      return users[id] ? Response.json(users[id]) : new Response(null, { status: 404 });
    });

    const tokens = new Map<string, string>();
    for (const id of Object.keys(users)) {
      const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'guardrail-test' })).toString('base64url');
      const payload = Buffer.from(
        JSON.stringify({ sub: id, sid: `sess_${id}`, iss: issuer, exp: Math.floor(Date.now() / 1000) + 600, azp: 'https://civictech.test' })
      ).toString('base64url');
      const signature = await crypto.subtle.sign(
        'RSASSA-PKCS1-v1_5',
        pair.privateKey,
        new TextEncoder().encode(`${header}.${payload}`)
      );
      tokens.set(id, `${header}.${payload}.${Buffer.from(signature).toString('base64url')}`);
    }

    const req = (id: string | null, method: string, path: string, body?: unknown) =>
      worker.fetch(
        new Request(`https://civictech.test${path}`, {
          method,
          headers: {
            'Content-Type': 'application/json',
            ...(id && tokens.has(id) ? { Authorization: `Bearer ${tokens.get(id)}` } : {}),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        }),
        env
      );

    // 1. Writer cannot publish directly or set homepage placement.
    const directPub = await req('writer', 'POST', '/api/articles', {
      slug: 'guardrail-story',
      title: 'Guardrail Story',
      deck: 'Summary',
      content: 'Body copy',
      status: 'published',
    });
    assert.equal(directPub.status, 403);

    const featAttempt = await req('writer', 'POST', '/api/articles', {
      slug: 'guardrail-story',
      title: 'Guardrail Story',
      deck: 'Summary',
      content: 'Body copy',
      status: 'pending_review',
      isFeatured: true,
    });
    assert.equal(featAttempt.status, 403);

    // 2. Writer submits for review -> hidden from public endpoints.
    const submitRes = await req('writer', 'POST', '/api/articles', {
      slug: 'guardrail-story',
      title: 'Guardrail Story',
      deck: 'Summary',
      content: 'Body copy',
      status: 'pending_review',
    });
    assert.equal(submitRes.status, 201);
    const submitData = (await submitRes.json()) as { status: string };
    assert.equal(submitData.status, 'pending_review');

    assert.equal((await req(null, 'GET', '/api/articles?slug=guardrail-story')).status, 404);
    const publicList = (await (await req(null, 'GET', '/api/articles')).json()) as { articles: unknown[] };
    assert.equal(publicList.articles.length, 0);

    // 3. Writer cannot self-approve via reviewAction or MCP update_article.
    assert.equal(
      (await req('writer', 'PATCH', '/api/articles', { slug: 'guardrail-story', reviewAction: 'approve' })).status,
      403
    );
    const mcpRes = await req('writer', 'POST', '/api/mcp', {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'update_article',
        arguments: {
          slug: 'guardrail-story',
          title: 'Guardrail Story',
          deck: 'Summary',
          content: 'Body copy',
          status: 'published',
        },
      },
    });
    const mcpBody = (await mcpRes.json()) as { result?: { isError?: boolean } };
    assert.equal(mcpBody.result?.isError, true);

    // 4. Editor requests changes with a revision note -> returns to draft with note visible to writer.
    const rejectRes = await req('editor', 'PATCH', '/api/articles', {
      slug: 'guardrail-story',
      reviewAction: 'request_changes',
      reviewNote: 'Please cite the primary source.',
    });
    assert.equal(rejectRes.status, 200);
    const writerFetch = (await (await req('writer', 'GET', '/api/articles?slug=guardrail-story')).json()) as {
      article: { status: string; review_note: string };
    };
    assert.equal(writerFetch.article.status, 'draft');
    assert.equal(writerFetch.article.review_note, 'Please cite the primary source.');

    // 5. Writer resubmits and Editor approves -> goes live; public view hides internal review_note.
    assert.equal(
      (
        await req('writer', 'PATCH', '/api/articles', {
          slug: 'guardrail-story',
          title: 'Guardrail Story',
          deck: 'Summary',
          content: 'Body copy with source',
          status: 'pending_review',
        })
      ).status,
      200
    );
    assert.equal(
      (await req('editor', 'PATCH', '/api/articles', { slug: 'guardrail-story', reviewAction: 'approve' })).status,
      200
    );
    const publicFetch = await req(null, 'GET', '/api/articles?slug=guardrail-story');
    assert.equal(publicFetch.status, 200);
    const publicJson = (await publicFetch.json()) as { article: Record<string, unknown> };
    assert.equal(publicJson.article.status, 'published');
    assert.equal('review_note' in publicJson.article, false);

    // 6. Writer editing a published article cannot keep it published directly -> must re-submit for review.
    assert.equal(
      (
        await req('writer', 'PATCH', '/api/articles', {
          slug: 'guardrail-story',
          title: 'Guardrail Story v2',
          deck: 'Summary',
          content: 'Updated body',
          status: 'published',
        })
      ).status,
      403
    );
    const reEditRes = await req('writer', 'PATCH', '/api/articles', {
      slug: 'guardrail-story',
      title: 'Guardrail Story v2',
      deck: 'Summary',
      content: 'Updated body',
      status: 'pending_review',
    });
    assert.equal(reEditRes.status, 200);
    assert.equal((await req(null, 'GET', '/api/articles?slug=guardrail-story')).status, 404);

    // 7. Reviewer role: can view, request changes, or tag ready_to_publish; cannot create, edit, publish, delete, or send newsletter.
    assert.equal(
      (await req('reviewer', 'POST', '/api/articles', { title: 'Nope', deck: 'D', content: 'C' })).status,
      403
    );
    assert.equal(
      (
        await req('reviewer', 'PATCH', '/api/articles', {
          slug: 'guardrail-story',
          title: 'Hacked',
          deck: 'D',
          content: 'C',
        })
      ).status,
      403
    );
    assert.equal(
      (await req('reviewer', 'PATCH', '/api/articles', { slug: 'guardrail-story', reviewAction: 'approve' })).status,
      403
    );
    assert.equal((await req('reviewer', 'DELETE', '/api/articles?slug=guardrail-story')).status, 403);
    assert.equal((await req('reviewer', 'POST', '/api/newsletter/send', { subject: 'S', intro: 'I', slugs: [] })).status, 403);

    assert.equal((await req('reviewer', 'GET', '/api/articles?slug=guardrail-story')).status, 200);
    assert.equal(
      (
        await req('reviewer', 'PATCH', '/api/articles', {
          slug: 'guardrail-story',
          reviewAction: 'mark_ready',
          reviewNote: 'Checked sources.',
        })
      ).status,
      200
    );
    // ready_to_publish remains private until editor/admin publishes
    assert.equal((await req(null, 'GET', '/api/articles?slug=guardrail-story')).status, 404);
    assert.equal(
      (await req('editor', 'PATCH', '/api/articles', { slug: 'guardrail-story', reviewAction: 'approve' })).status,
      200
    );
    const finalPublic = (await (await req(null, 'GET', '/api/articles?slug=guardrail-story')).json()) as {
      article: { status: string; reviewed_by?: string; author_avatar?: string; author_email?: string };
    };
    assert.equal(finalPublic.article.status, 'published');
    assert.equal(finalPublic.article.reviewed_by, 'editor Staff');
    assert.equal('author_email' in finalPublic.article, false);
    assert.equal(typeof finalPublic.article.author_avatar, 'string');

    const finalPublicList = (await (await req(null, 'GET', '/api/articles')).json()) as {
      articles: Array<Record<string, unknown>>;
    };
    assert.equal(finalPublicList.articles.length, 1);
    assert.equal('author_email' in finalPublicList.articles[0], false);
    assert.equal(typeof finalPublicList.articles[0].author_avatar, 'string');
  } finally {
    await platform.dispose();
  }
});

test('author avatar map matches email, userId, and name while skipping users without custom/OAuth images', () => {
  const map = buildAuthorAvatarMap([
    {
      id: 'user_writer',
      first_name: 'Ana',
      last_name: 'Reyes',
      image_url: 'https://img.clerk.com/ana.webp',
      has_image: true,
      email_addresses: [{ id: 'em_1', email_address: 'Ana.Reyes@civictech.ph' }],
    },
    {
      id: 'user_no_img',
      first_name: 'No',
      last_name: 'Photo',
      image_url: 'https://img.clerk.com/default.png',
      has_image: false,
      email_addresses: [{ id: 'em_2', email_address: 'nophoto@civictech.ph' }],
    },
  ]);

  assert.equal(lookupAuthorAvatar(map, 'ana.reyes@civictech.ph', 'Other Name'), 'https://img.clerk.com/ana.webp');
  assert.equal(lookupAuthorAvatar(map, 'user_writer', ''), 'https://img.clerk.com/ana.webp');
  assert.equal(lookupAuthorAvatar(map, '', 'Ana Reyes'), 'https://img.clerk.com/ana.webp');
  assert.equal(lookupAuthorAvatar(map, 'nophoto@civictech.ph', 'No Photo'), '');
});
