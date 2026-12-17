import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../worker/index';
import { buildUnsubscribeUrl } from '../functions/_lib/newsletterTokens';
import { validEmail } from '../functions/_lib/email';

test('email validation excludes formula payloads, malformed addresses, and control characters', () => {
  for (const value of ['=HYPERLINK("https://example.invalid/@example.org","Audit")', '+a@example.org', '@a@example.org', '-a@example.org',
    'a\nb@example.org', 'a@example..org', 'a..b@example.org', 'a@-example.org', `${'a'.repeat(65)}@example.org`]) assert.equal(validEmail(value), false, value);
  for (const value of ['reader@example.org', 'jason+newsletter@bettergov.ph', 'a.b-c_d@example.co.uk']) assert.equal(validEmail(value), true, value);
});

test('newsletter changes require verified ownership or a fresh single-use confirmation', async t => {
  const platform = await getPlatformProxy<Env>({ persist: false });
  const allow = { limit: async () => ({ success: true }) };
  const env = { ...platform.env, API_RATE_LIMITER: allow, FORM_RATE_LIMITER: allow, USER_RATE_LIMITER: allow,
    CLERK_ISSUER: 'https://newsletter.clerk.test', CLERK_SECRET_KEY: 'test-only', CLERK_AUTHORIZED_PARTIES: 'https://civictech.test',
    SITE_URL: 'https://civictech.test', TURNSTILE_SECRET_KEY: 'turnstile-test', RESEND_API_KEY: 'resend-test',
    NEWSLETTER_SIGNING_SECRET: 'test-signing-secret-that-is-long-enough' };
  try {
    for (const name of (await readdir(new URL('../db/migrations/', import.meta.url))).sort()) {
      const schema = await readFile(new URL(`../db/migrations/${name}`, import.meta.url), 'utf8');
      await env.DB.batch(schema.split(';').map(sql => sql.trim()).filter(Boolean).map(sql => env.DB.prepare(sql)));
    }
    const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const jwk = { ...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'newsletter-test', use: 'sig', alg: 'RS256' };
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'newsletter-test' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'reader', sid: 'session', iss: env.CLERK_ISSUER, azp: env.SITE_URL, exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url');
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${header}.${payload}`));
    const token = `${header}.${payload}.${Buffer.from(signature).toString('base64url')}`;
    const sent: { text: string; to: string[] }[] = [];
    let verification: { success: boolean; hostname: string; action: string } = { success: true, hostname: 'civictech.test', action: 'newsletter' };
    t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
      if (url === `${env.CLERK_ISSUER}/.well-known/jwks.json`) return Response.json({ keys: [jwk] });
      if (url === 'https://api.clerk.com/v1/users/reader') return Response.json({ id: 'reader', primary_email_address_id: 'own', public_metadata: {}, email_addresses: [
        { id: 'own', email_address: 'owner@example.org', verification: { status: 'verified' } },
        { id: 'victim', email_address: 'victim@example.org', verification: { status: 'unverified' } },
      ] });
      if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') return Response.json(verification);
      assert.equal(url, 'https://api.resend.com/emails');
      sent.push(JSON.parse(String(init?.body)));
      return Response.json({ id: 'test-mail' });
    });
    const request = (path: string, body?: unknown, auth = false) => worker.fetch(new Request(env.SITE_URL + path, {
      method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), env);
    const status = (email: string) => env.DB.prepare('SELECT status FROM newsletter_subscribers WHERE email=?').bind(email).first<{ status: string }>();
    await env.DB.prepare("INSERT INTO newsletter_subscribers(email,status) VALUES ('victim@example.org','unsubscribed')").run();
    assert.equal((await request('/api/newsletter', { email: 'victim@example.org', action: 'unsubscribe' })).status, 403);
    assert.equal((await request('/api/newsletter?email=victim@example.org', undefined, true)).status, 403);
    const signup = { email: 'victim@example.org', turnstileToken: 'test-token', lang: 'fil' };
    assert.equal((await request('/api/newsletter', signup, true)).status, 202);
    assert.equal((await status(signup.email))?.status, 'unsubscribed');
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0].to, [signup.email]);
    assert.equal((await request('/api/newsletter', signup)).status, 202);
    assert.equal(sent.length, 1, 'recipient cooldown prevents repeated mail');
    const link = new URL(sent[0].text.match(/https:\/\/\S+/)![0]);
    assert.equal((await request(link.pathname + link.search)).status, 200);
    assert.equal((await status(signup.email))?.status, 'unsubscribed', 'scanner GET never activates');
    const confirm = () => worker.fetch(new Request(link, { method: 'POST', body: new URLSearchParams({ token: link.searchParams.get('token')! }) }), env);
    assert.equal((await confirm()).status, 200);
    assert.equal((await status(signup.email))?.status, 'active');
    assert.equal((await confirm()).status, 400, 'confirmation is consumed atomically');
    assert.equal((await request('/api/newsletter', { email: 'owner@example.org' }, true)).status, 200);
    assert.equal((await status('owner@example.org'))?.status, 'active');
    assert.equal((await request('/api/newsletter', { email: 'owner@example.org', action: 'unsubscribe' }, true)).status, 200);
    assert.equal((await status('owner@example.org'))?.status, 'unsubscribed');
    const unsubscribe = new URL(await buildUnsubscribeUrl(env.SITE_URL, signup.email, env.NEWSLETTER_SIGNING_SECRET));
    assert.equal((await request(unsubscribe.pathname + unsubscribe.search, {})).status, 200);
    assert.equal((await status(signup.email))?.status, 'unsubscribed');
    assert.equal((await confirm()).status, 400, 'old confirmation cannot undo later opt-out');
    await request('/api/newsletter', { email: 'pending@example.org', turnstileToken: 'test-token' });
    const pendingLink = new URL(sent.at(-1)!.text.match(/https:\/\/\S+/)![0]);
    const pendingOptOut = new URL(await buildUnsubscribeUrl(env.SITE_URL, 'pending@example.org', env.NEWSLETTER_SIGNING_SECRET));
    await request(pendingOptOut.pathname + pendingOptOut.search, {});
    assert.equal((await worker.fetch(new Request(pendingLink, { method: 'POST', body: new URLSearchParams({ token: pendingLink.searchParams.get('token')! }) }), env)).status, 400);
    assert.equal((await status('pending@example.org'))?.status, 'unsubscribed');
    await request('/api/newsletter', { email: 'expiry@example.org', turnstileToken: 'test-token' });
    await env.DB.prepare("UPDATE newsletter_confirmations SET expires_at=0 WHERE email='expiry@example.org'").run();
    const expiredLink = new URL(sent.at(-1)!.text.match(/https:\/\/\S+/)![0]);
    assert.equal((await request(expiredLink.pathname + expiredLink.search)).status, 400);
    for (const invalid of [{ success: false }, { hostname: 'other.invalid' }, { action: 'contact' }]) {
      verification = { success: true, hostname: 'civictech.test', action: 'newsletter', ...invalid };
      assert.equal((await request('/api/newsletter', { email: 'denied@example.org', turnstileToken: 'test-token' })).status, 403);
    }
    assert.equal(await status('denied@example.org'), null);
    // /contact has no Turnstile since PR #60; the form guard (honeypot + fill time) filters bots instead.
    const contact = { name: 'Reader', email: 'owner@example.org', message: 'A real message', website: '', elapsedMs: 12_000 };
    assert.equal((await request('/api/contact', contact)).status, 201);
    assert.equal((await request('/api/contact', { ...contact, message: 'Spam', website: 'https://spam.example' })).status, 201, 'honeypot answers like success');
    assert.equal((await request('/api/contact', { ...contact, message: 'Spam', elapsedMs: 400 })).status, 201, 'too-fast answers like success');
    assert.equal((await request('/api/contact', { name: 'Reader', email: 'owner@example.org', message: 'Spam' })).status, 400);
    assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM contact_messages').first<{ n: number }>())?.n, 1);

  } finally { await platform.dispose(); }
});
