import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker, { type Env } from '../worker/index';
import { boundedBytes, RequestError } from '../worker/requestSecurity';

test('streamed body limits stop oversized input without trusting Content-Length', async () => {
  let pulls = 0;
  let canceled = false;
  const body = new ReadableStream({
    pull(controller) { pulls++; controller.enqueue(new Uint8Array(8192)); },
    cancel() { canceled = true; },
  });
  const request = new Request('https://civictech.test/api/contact', { method: 'POST', body, duplex: 'half' } as RequestInit);
  await assert.rejects(boundedBytes(request, 16384), error => error instanceof RequestError && error.status === 413);
  assert.equal(canceled, true);
  assert.ok(pulls <= 4);
});

test('API boundary rejects unsupported types, malformed bodies, and abuse before handlers run', async () => {
  let reachedHandler = false;
  const allow = { limit: async () => ({ success: true }) };
  const env = { API_RATE_LIMITER: allow, FORM_RATE_LIMITER: allow, USER_RATE_LIMITER: allow,
    DB: { prepare() { reachedHandler = true; throw new Error('Should never run'); } } } as unknown as Env;
  const request = (body: string, type = 'application/json', path = '/api/contact') => worker.fetch(new Request('https://civictech.test' + path, {
    method: 'POST', headers: { 'Content-Type': type }, body,
  }), env);
  for (const body of ['null', '[]', '1', '"text"', '{', '{"email":[]}', '{"name":42}']) {
    assert.equal((await request(body)).status, 400);
  }
  assert.equal((await request('{}', 'text/plain')).status, 415);
  assert.equal((await request(JSON.stringify({ message: 'x'.repeat(32769) }))).status, 413);
  assert.equal((await request('x'.repeat(1024 * 1024), 'application/json', '/api/mcp')).status, 401);
  assert.equal(reachedHandler, false);
  const blocked = await worker.fetch(new Request('https://civictech.test/api/contact', { method: 'POST', body: '{}' }), {
    ...env, FORM_RATE_LIMITER: { limit: async () => ({ success: false }) },
  });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('Retry-After'), '60');
  assert.equal(blocked.headers.get('Cache-Control'), 'no-store');
  assert.equal(blocked.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal((await worker.fetch(new Request('https://civictech.test/api/articles'), { ...env, API_RATE_LIMITER: undefined } as unknown as Env)).status, 503);
});
