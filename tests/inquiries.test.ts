import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import {
  handleInquiriesDelete,
  handleInquiriesGet,
  handleInquiriesPatch,
  type ContactInquiryRow,
} from '../functions/api/inquiries';
import { onRequestPost as contactPost } from '../functions/api/contact';
import type { Env } from '../worker/index';

const adminUser = async () => ({
  userId: 'u-admin',
  email: 'admin@civictech.ph',
  name: 'Admin',
  role: 'admin',
});
const writerUser = async () => ({
  userId: 'u-writer',
  email: 'writer@civictech.ph',
  name: 'Writer',
  role: 'writer',
});
const anonUser = async () => null;

test('GET/PATCH/DELETE /api/inquiries enforce admin role, migrate legacy contact_messages, and manage statuses', async () => {
  const platform = await getPlatformProxy<Env>({ persist: false });
  const env = platform.env;
  try {
    // Simulate a legacy contact_messages table without status/updated_at
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS contact_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        topic TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ).run();

    await env.DB.prepare(
      `INSERT INTO contact_messages (name, email, topic, message) VALUES (?, ?, ?, ?)`
    )
      .bind('Juan Dela Cruz', 'juan@example.ph', 'Editorial Tip', 'Check the city procurement portal.')
      .run();

    // Verify contact POST works cleanly
    const postRes = await contactPost({
      request: new Request('https://civictech.ph/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ana Reyes',
          email: 'ana@example.ph',
          topic: 'Partnership',
          message: 'Interested in collaborating on budget explainers.',
          website: '',
          elapsedMs: 15_000,
        }),
      }),
      env: { DB: env.DB } as unknown as Parameters<typeof contactPost>[0]['env'],
    });
    assert.equal(postRes.status, 201);

    // Non-admin / anonymous rejected
    const anonGet = await handleInquiriesGet(
      new Request('https://civictech.ph/api/inquiries'),
      env,
      anonUser
    );
    assert.equal(anonGet.status, 401);

    const writerGet = await handleInquiriesGet(
      new Request('https://civictech.ph/api/inquiries'),
      env,
      writerUser
    );
    assert.equal(writerGet.status, 403);

    // Admin lists inquiries
    const adminGet = await handleInquiriesGet(
      new Request('https://civictech.ph/api/inquiries'),
      env,
      adminUser
    );
    assert.equal(adminGet.status, 200);
    const listData = (await adminGet.json()) as {
      ok: boolean;
      inquiries: ContactInquiryRow[];
    };
    assert.equal(listData.ok, true);
    assert.equal(listData.inquiries.length, 2);
    assert.equal(listData.inquiries[0].status, 'new');

    const targetId = listData.inquiries[0].id;

    // Invalid status rejected
    const badPatch = await handleInquiriesPatch(
      new Request('https://civictech.ph/api/inquiries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: targetId, status: 'bogus' }),
      }),
      env,
      adminUser
    );
    assert.equal(badPatch.status, 400);

    // Admin updates status
    const patchRes = await handleInquiriesPatch(
      new Request('https://civictech.ph/api/inquiries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: targetId, status: 'replied' }),
      }),
      env,
      adminUser
    );
    assert.equal(patchRes.status, 200);
    const patchData = (await patchRes.json()) as { ok: boolean; inquiry: ContactInquiryRow };
    assert.equal(patchData.inquiry.status, 'replied');

    // Non-admin delete rejected
    const writerDelete = await handleInquiriesDelete(
      new Request(`https://civictech.ph/api/inquiries?id=${targetId}`, { method: 'DELETE' }),
      env,
      writerUser
    );
    assert.equal(writerDelete.status, 403);

    // Admin delete succeeds
    const delRes = await handleInquiriesDelete(
      new Request(`https://civictech.ph/api/inquiries?id=${targetId}`, { method: 'DELETE' }),
      env,
      adminUser
    );
    assert.equal(delRes.status, 200);

    const afterGet = await handleInquiriesGet(
      new Request('https://civictech.ph/api/inquiries'),
      env,
      adminUser
    );
    const afterData = (await afterGet.json()) as { inquiries: ContactInquiryRow[] };
    assert.equal(afterData.inquiries.length, 1);
  } finally {
    await platform.dispose();
  }
});
