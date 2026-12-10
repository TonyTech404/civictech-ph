import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../worker/index';

test('staff roles can browse R2 media library without exposing private metadata', async (t) => {
  const platform = await getPlatformProxy<Env>({ persist: false });
  const issuer = 'https://media-library.clerk.test';
  const env = {
    ...platform.env,
    CLERK_ISSUER: issuer,
    CLERK_SECRET_KEY: 'test-secret',
    CLERK_AUTHORIZED_PARTIES: 'https://civictech.test',
    API_RATE_LIMITER: { limit: async () => ({ success: true }) },
    USER_RATE_LIMITER: { limit: async () => ({ success: true }) },
  };

  try {
    const schema = await readFile(new URL('../db/migrations/0001_initial.sql', import.meta.url), 'utf8');
    await env.DB.batch(
      schema
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => env.DB.prepare(s))
    );

    const pair = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify']
    );
    const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'media-test', use: 'sig', alg: 'RS256' };
    const makeUser = (id: string, role: string) => ({
      id,
      first_name: id,
      last_name: 'User',
      image_url: '',
      banned: false,
      locked: false,
      public_metadata: { role },
      unsafe_metadata: {},
      primary_email_address_id: `email_${id}`,
      email_addresses: [{ id: `email_${id}`, email_address: `${id}@example.org`, verification: { status: 'verified' } }],
    });
    const users = {
      writer: makeUser('writer', 'writer'),
      reader: makeUser('reader', ''),
    };

    t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.href === `${issuer}/.well-known/jwks.json`) return Response.json({ keys: [jwk] });
      const id = decodeURIComponent(url.pathname.split('/').pop() || '') as keyof typeof users;
      return users[id] ? Response.json(users[id]) : new Response(null, { status: 404 });
    });

    const tokens = new Map<string, string>();
    for (const id of Object.keys(users)) {
      const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'media-test' })).toString('base64url');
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

    await env.UPLOADS.put('images/senate-floor-12345678.webp', new Uint8Array([1, 2, 3]), {
      httpMetadata: { contentType: 'image/webp' },
      customMetadata: { uploadedBy: 'secret-user-id' },
    });
    await env.UPLOADS.put('images/not-an-image.txt', new Uint8Array([1]), {
      httpMetadata: { contentType: 'text/plain' },
    });

    const req = (id: string | null, path = '/api/media') =>
      worker.fetch(
        new Request(`https://civictech.test${path}`, {
          headers: id && tokens.has(id) ? { Authorization: `Bearer ${tokens.get(id)}` } : {},
        }),
        env
      );

    assert.equal((await req(null)).status, 401);
    assert.equal((await req('reader')).status, 403);

    const res = await req('writer');
    assert.equal(res.status, 200);
    const bodyText = await res.clone().text();
    assert.equal(bodyText.includes('secret-user-id'), false);
    const data = JSON.parse(bodyText) as { items: Array<{ url: string; label: string }> };
    assert.equal(data.items.length, 1);
    assert.equal(data.items[0].url, '/media/images/senate-floor-12345678.webp');
    assert.equal(data.items[0].label, 'senate floor');

    const filtered = (await (await req('writer', '/api/media?q=house')).json()) as { items: unknown[] };
    assert.equal(filtered.items.length, 0);
  } finally {
    await platform.dispose();
  }
});
