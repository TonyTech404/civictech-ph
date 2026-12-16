import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import {
  handleVolunteersDelete,
  handleVolunteersGet,
  handleVolunteersPatch,
  onRequestPost,
  type VolunteerApplicationRow,
} from '../functions/api/volunteers';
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

test('POST /api/volunteers validates and stores signups; GET/PATCH/DELETE enforce admin role', async (t) => {
  const platform = await getPlatformProxy<Env>({ persist: false });
  const env = {
    ...platform.env,
    TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
    SITE_URL: 'https://civictech.ph',
  };
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ success: true, hostname: 'civictech.ph', action: 'volunteer' })
  );
  try {
    // Reject invalid payload
    const badRes = await onRequestPost({
      request: new Request('https://civictech.ph/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test', email: 'not-an-email', roles: [], background: '' }),
      }),
      env,
    });
    assert.equal(badRes.status, 400);

    // Public signup succeeds
    const postRes = await onRequestPost({
      request: new Request('https://civictech.ph/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Maria Santos',
          email: 'maria@example.org',
          roles: ['Reporter / Field Writer', 'Data & Budget Analyst'],
          location: 'Quezon City',
          availability: 'Weekly contributor',
          background: 'Covered local LGU budgets and open-data projects for 3 years.',
          turnstileToken: 'test-token',
        }),
      }),
      env,
    });
    assert.equal(postRes.status, 201);

    // Non-admin / anonymous rejected
    const anonGet = await handleVolunteersGet(
      new Request('https://civictech.ph/api/volunteers'),
      env,
      anonUser
    );
    assert.equal(anonGet.status, 401);

    const writerGet = await handleVolunteersGet(
      new Request('https://civictech.ph/api/volunteers'),
      env,
      writerUser
    );
    assert.equal(writerGet.status, 403);

    // Admin can list, update status & notes, and delete
    const adminGet = await handleVolunteersGet(
      new Request('https://civictech.ph/api/volunteers'),
      env,
      adminUser
    );
    assert.equal(adminGet.status, 200);
    const listBody = (await adminGet.json()) as { ok: boolean; volunteers: VolunteerApplicationRow[] };
    assert.equal(listBody.ok, true);
    assert.equal(listBody.volunteers.length, 1);
    const created = listBody.volunteers[0];
    assert.equal(created.name, 'Maria Santos');
    assert.equal(created.email, 'maria@example.org');
    assert.equal(created.status, 'new');

    const patchRes = await handleVolunteersPatch(
      new Request('https://civictech.ph/api/volunteers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: created.id,
          status: 'contacted',
          adminNotes: 'Invited to editorial onboarding call.',
        }),
      }),
      env,
      adminUser
    );
    assert.equal(patchRes.status, 200);
    const patchBody = (await patchRes.json()) as { ok: boolean; volunteer: VolunteerApplicationRow };
    assert.equal(patchBody.volunteer.status, 'contacted');
    assert.equal(patchBody.volunteer.admin_notes, 'Invited to editorial onboarding call.');

    const delRes = await handleVolunteersDelete(
      new Request(`https://civictech.ph/api/volunteers?id=${created.id}`, { method: 'DELETE' }),
      env,
      adminUser
    );
    assert.equal(delRes.status, 200);
  } finally {
    await platform.dispose();
  }
});
