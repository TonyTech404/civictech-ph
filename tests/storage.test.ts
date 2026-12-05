import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../worker/index';
import { sha256Hex } from '../functions/_lib/apiKeys';

test('Worker routes use migrated D1 for articles, contact, newsletter, and API keys', async () => {
  const platform = await getPlatformProxy<Env>({ persist: false });
  const env = platform.env;
  try {
    const schema = await readFile(new URL('../db/migrations/0001_initial.sql', import.meta.url), 'utf8');
    await env.DB.batch(schema.split(';').map((sql) => sql.trim()).filter(Boolean).map((sql) => env.DB.prepare(sql)));
    const token = 'ctph_integration_test';
    await env.DB.prepare(`INSERT INTO api_keys (user_id, role, label, key_prefix, key_hash)
      VALUES ('test-writer', 'writer', 'Test', 'ctph_test', ?)`)
      .bind(await sha256Hex(token)).run();
    const request = (path: string, method = 'GET', body?: unknown, auth = false) => worker.fetch(new Request(`https://civictech.test${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), env);

    assert.equal((await request('/api/articles', 'POST', { title: 'Denied' })).status, 401);
    const created = await request('/api/articles', 'POST', {
      title: 'D1 migration', deck: 'Integration test', content: 'Stored in D1', status: 'published', category: 'events', eventDate: '2026-12-05',
    }, true);
    assert.equal(created.status, 201, await created.clone().text());
    const { slug } = await created.json() as { slug: string };
    const list = await request('/api/articles');
    assert.equal(list.headers.get('Cache-Control'), 'no-store');
    const data = await list.json() as { articles: { slug: string; event_date: string }[] };
    assert.equal(data.articles[0].slug, slug);
    assert.equal(data.articles[0].event_date, '2026-12-05');
    assert.equal((await request('/api/contact', 'POST', { name: 'Test', email: 'test@example.org', message: 'D1 test' })).status, 201);
    assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM contact_messages').first<{ n: number }>())?.n, 1);
    assert.equal((await request('/api/newsletter', 'POST', { email: 'test@example.org', lang: 'en' })).status, 201);
    assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM newsletter_subscribers').first<{ n: number }>())?.n, 1);
    assert.equal((await request('/api/unknown')).status, 404);
    assert.equal((await request('/api/articles', 'PUT', {})).status, 405);
    const head = await request('/api/articles', 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
  } finally {
    await platform.dispose();
  }
});
