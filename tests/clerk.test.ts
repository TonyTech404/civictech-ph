import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyClerkRequest } from '../functions/_lib/clerkAuth';

test('Clerk verifies signed sessions for the configured instance and resolves current staff metadata', async (t) => {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'test-key', use: 'sig', alg: 'RS256' };
  const issuer = 'https://clerk.test';
  const env = { CLERK_ISSUER: issuer, CLERK_SECRET_KEY: 'test-only-secret', CLERK_AUTHORIZED_PARTIES: 'https://civictech.test' };
  let banned = false;
  let unavailable = false;
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    if (url === `${issuer}/.well-known/jwks.json`) return Response.json({ keys: [jwk] });
    assert.equal(url, 'https://api.clerk.com/v1/users/user_1');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-only-secret');
    if (unavailable) return new Response(null, { status: 503 });
    return Response.json({ id: 'user_1', banned, first_name: 'Test', last_name: 'Writer', public_metadata: { role: 'editor' },
      primary_email_address_id: 'email_1', email_addresses: [{ id: 'email_1', email_address: 'writer@example.org', verification: { status: 'verified' } }] });
  });
  const claims = { sub: 'user_1', sid: 'sess_1', iss: issuer, exp: Math.floor(Date.now() / 1000) + 60, azp: 'https://civictech.test' };
  const sign = async (overrides = {}, headerOverrides = {}) => {
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-key', ...headerOverrides })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ ...claims, ...overrides })).toString('base64url');
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${header}.${payload}`));
    return `${header}.${payload}.${Buffer.from(signature).toString('base64url')}`;
  };
  const request = (token: string) => new Request('https://civictech.test/api/articles', { headers: { Authorization: `Bearer ${token}` } });
  const token = await sign();
  assert.deepEqual(await verifyClerkRequest(request(token), env), {
    userId: 'user_1', role: 'editor', email: 'writer@example.org', name: 'Test Writer', verifiedEmails: ['writer@example.org'],
  });
  // Backend metadata wins over stale or differently configured custom claims.
  assert.equal((await verifyClerkRequest(request(await sign({ role: 'admin', email: 'other@example.org' })), env))?.role, 'editor');
  for (const invalid of [
    { iss: 'https://other.clerk.test' }, { exp: 1 }, { exp: '9999999999' }, { exp: null },
    { nbf: Math.floor(Date.now() / 1000) + 3600 }, { azp: 'https://untrusted.test' }, { sid: null }, { sts: 'pending' },
  ]) assert.equal(await verifyClerkRequest(request(await sign(invalid)), env), null);
  assert.equal(await verifyClerkRequest(request(await sign({}, { kid: 'unknown' })), env), null);
  assert.equal(await verifyClerkRequest(request(await sign({}, { alg: 'none' })), env), null);
  assert.equal(await verifyClerkRequest(request(token.replace(/\.[^.]+$/, '.AAAA')), env), null);
  assert.equal(await verifyClerkRequest(request(token), {}), null);
  assert.equal(await verifyClerkRequest(request('malformed'), env), null);
  banned = true;
  assert.equal(await verifyClerkRequest(request(token), env), null);
  banned = false;
  unavailable = true;
  assert.equal(await verifyClerkRequest(request(token), env), null);
  const fallback = await verifyClerkRequest(request(await sign({ metadata: { role: 'writer' }, email: 'writer@example.org' })), { CLERK_ISSUER: issuer });
  assert.equal(fallback?.role, 'writer');
});
