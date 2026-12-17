import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import { ensureContactTable } from '../functions/_lib/contactTable';
import { NOTIFY_DAILY_LIMIT, checkFormGuard, withinDailyNotifyLimit } from '../functions/_lib/formGuard';
import type { Env } from '../worker/index';

test('form guard separates people, bots and stale pages', () => {
  assert.equal(checkFormGuard({ website: '', elapsedMs: 9000 }), 'ok');
  assert.equal(checkFormGuard({ elapsedMs: 9000 }), 'ok');
  assert.equal(checkFormGuard({ website: 'https://spam.example', elapsedMs: 9000 }), 'bot');
  assert.equal(checkFormGuard({ website: 42, elapsedMs: 9000 }), 'bot');
  assert.equal(checkFormGuard({ website: '', elapsedMs: 1200 }), 'bot');
  assert.equal(checkFormGuard({ website: '' }), 'stale');
  assert.equal(checkFormGuard({ website: '', elapsedMs: '9000' }), 'stale');
});

test('notification emails stop after the daily limit, and contact columns survive concurrent migration', async () => {
  const platform = await getPlatformProxy<Env>({ persist: false });
  const env = platform.env;
  try {
    // Legacy table from 0001_initial.sql, before status/updated_at existed
    await env.DB.prepare(
      `CREATE TABLE contact_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        topic TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ).run();

    // Two first requests after a deploy both try to add the missing columns
    await Promise.all([ensureContactTable(env.DB), ensureContactTable(env.DB)]);
    const columns = await env.DB.prepare('PRAGMA table_info(contact_messages)').all<{ name: string }>();
    const names = (columns.results ?? []).map((c) => c.name);
    assert.ok(names.includes('status'));
    assert.ok(names.includes('updated_at'));

    const insert = env.DB.prepare(
      `INSERT INTO contact_messages (name, email, topic, message) VALUES ('A', 'a@example.org', 'Tip', 'Hi')`
    );
    // Old rows do not count toward today's limit
    await env.DB.prepare(
      `INSERT INTO contact_messages (name, email, topic, message, created_at)
       VALUES ('Old', 'old@example.org', 'Tip', 'Hi', datetime('now', '-2 days'))`
    ).run();
    for (let i = 0; i < NOTIFY_DAILY_LIMIT; i++) await insert.run();
    assert.equal(await withinDailyNotifyLimit(env.DB, 'contact_messages'), true);
    await insert.run();
    assert.equal(await withinDailyNotifyLimit(env.DB, 'contact_messages'), false);
  } finally {
    await platform.dispose();
  }
});
