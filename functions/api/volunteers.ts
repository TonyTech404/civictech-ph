import { verifyClerkRequest, type VerifiedClerkUser } from '../_lib/clerkAuth';
import { validEmail } from '../_lib/email';
import { checkFormGuard, withinDailyNotifyLimit } from '../_lib/formGuard';

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success: boolean }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface Env {
  DB?: D1Database;
  CLERK_SECRET_KEY?: string;
  CLERK_ISSUER?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  CONTACT_TO_EMAIL?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

export type VolunteerStatus = 'new' | 'contacted' | 'onboarded' | 'archived';

export interface VolunteerApplicationRow {
  id: number;
  name: string;
  email: string;
  roles: string;
  location: string;
  background: string;
  availability: string;
  status: VolunteerStatus;
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

const VALID_STATUSES = new Set<VolunteerStatus>(['new', 'contacted', 'onboarded', 'archived']);

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

let ensuredVolunteersTable = false;

async function ensureVolunteersTable(db: D1Database) {
  if (ensuredVolunteersTable) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS volunteer_applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        roles TEXT NOT NULL,
        location TEXT NOT NULL DEFAULT '',
        background TEXT NOT NULL,
        availability TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'new',
        admin_notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_volunteer_applications_email_created
        ON volunteer_applications (email, created_at)`
    )
    .run();
  ensuredVolunteersTable = true;
}

function collapseLine(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeRoles(raw: unknown): string {
  if (Array.isArray(raw)) {
    const cleaned = raw
      .map((item) => collapseLine(item, 60))
      .filter(Boolean);
    return Array.from(new Set(cleaned)).join(', ').slice(0, 300);
  }
  return collapseLine(raw, 300);
}

type VerifyUserFn = (request: Request, env: Env) => Promise<VerifiedClerkUser | null>;

async function requireAdmin(request: Request, env: Env, verifyUser: VerifyUserFn = verifyClerkRequest) {
  const user = await verifyUser(request, env);
  if (!user) return { error: json({ ok: false, error: 'Authentication required.' }, 401) };
  if (user.role !== 'admin') return { error: json({ ok: false, error: 'Admin access required.' }, 403) };
  return { user };
}

export async function onRequestPost({ request, env }: PagesContext) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }

  let body: {
    name?: string;
    email?: string;
    roles?: string[] | string;
    location?: string;
    background?: string;
    availability?: string;
    website?: unknown;
    elapsedMs?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ ok: false, error: 'Invalid body.' }, 400);
  }

  const guard = checkFormGuard(body);
  // Answer bots as if the signup was saved, so they get no signal to adapt to.
  if (guard === 'bot') return json({ ok: true }, 201);
  if (guard === 'stale') {
    return json({ ok: false, error: 'Please reload the page and submit the form again.' }, 400);
  }

  const name = collapseLine(body.name, 120);
  const email = String(body.email ?? '').trim().toLowerCase();
  const roles = normalizeRoles(body.roles);
  const location = collapseLine(body.location, 120);
  const background = String(body.background ?? '').trim();
  const availability = collapseLine(body.availability, 80);

  if (background.length > 4000) {
    return json({ ok: false, error: 'Background must be 4,000 characters or fewer.' }, 400);
  }
  if (!name || !email || !validEmail(email) || !roles || !background) {
    return json(
      { ok: false, error: 'Name, valid email, role interest, and background are required.' },
      400
    );
  }

  await ensureVolunteersTable(env.DB);

  // One application per email per day is enough; repeats are answered as saved but not stored.
  const recent = await env.DB.prepare(
    `SELECT id FROM volunteer_applications
     WHERE email = ? AND created_at >= datetime('now', '-1 day')
     LIMIT 1`
  )
    .bind(email)
    .first<{ id: number }>();
  if (recent) return json({ ok: true }, 201);

  await env.DB.prepare(
    `INSERT INTO volunteer_applications (name, email, roles, location, background, availability)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(name, email, roles, location, background, availability)
    .run();

  if (
    env.RESEND_API_KEY &&
    env.CONTACT_TO_EMAIL &&
    (await withinDailyNotifyLimit(env.DB, 'volunteer_applications'))
  ) {
    const fromEmail = env.RESEND_FROM_EMAIL || 'CivicTech Journal <onboarding@resend.dev>';
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [env.CONTACT_TO_EMAIL],
          reply_to: email,
          subject: `[CivicTech Journal · Volunteer Signup] ${name}`,
          text: [
            `Name: ${name}`,
            `Email: ${email}`,
            `Roles: ${roles}`,
            location ? `Location: ${location}` : null,
            availability ? `Availability: ${availability}` : null,
            '',
            background,
          ]
            .filter((line) => line !== null)
            .join('\n'),
        }),
      });
    } catch {
      // Best-effort email notification; D1 record is saved
    }
  }

  return json({ ok: true }, 201);
}

export async function handleVolunteersGet(
  request: Request,
  env: Env,
  verifyUser: VerifyUserFn = verifyClerkRequest
) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }
  const auth = await requireAdmin(request, env, verifyUser);
  if (auth.error) return auth.error;

  await ensureVolunteersTable(env.DB);
  const result = await env.DB.prepare(
    `SELECT id, name, email, roles, location, background, availability, status, admin_notes, created_at, updated_at
     FROM volunteer_applications
     ORDER BY created_at DESC, id DESC`
  ).all<VolunteerApplicationRow>();

  return json({ ok: true, volunteers: result.results ?? [] });
}

export async function onRequestGet({ request, env }: PagesContext) {
  return handleVolunteersGet(request, env);
}

export async function handleVolunteersPatch(
  request: Request,
  env: Env,
  verifyUser: VerifyUserFn = verifyClerkRequest
) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }
  const auth = await requireAdmin(request, env, verifyUser);
  if (auth.error) return auth.error;

  let body: { id?: number; status?: string; adminNotes?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return json({ ok: false, error: 'Valid volunteer application id is required.' }, 400);
  }

  const nextStatus = body.status ? String(body.status).trim().toLowerCase() : undefined;
  if (nextStatus !== undefined && !VALID_STATUSES.has(nextStatus as VolunteerStatus)) {
    return json({ ok: false, error: 'Invalid status.' }, 400);
  }

  const nextNotes =
    body.adminNotes !== undefined ? String(body.adminNotes).trim().slice(0, 2000) : undefined;
  if (nextStatus === undefined && nextNotes === undefined) {
    return json({ ok: false, error: 'Provide status or adminNotes to update.' }, 400);
  }

  await ensureVolunteersTable(env.DB);
  const existing = await env.DB.prepare(
    `SELECT id, name, email, roles, location, background, availability, status, admin_notes, created_at, updated_at
     FROM volunteer_applications WHERE id = ?`
  )
    .bind(id)
    .first<VolunteerApplicationRow>();

  if (!existing) {
    return json({ ok: false, error: 'Volunteer application not found.' }, 404);
  }

  const statusToSave = (nextStatus as VolunteerStatus | undefined) ?? existing.status;
  const notesToSave = nextNotes ?? existing.admin_notes;

  await env.DB.prepare(
    `UPDATE volunteer_applications
     SET status = ?, admin_notes = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(statusToSave, notesToSave, id)
    .run();

  const updated = await env.DB.prepare(
    `SELECT id, name, email, roles, location, background, availability, status, admin_notes, created_at, updated_at
     FROM volunteer_applications WHERE id = ?`
  )
    .bind(id)
    .first<VolunteerApplicationRow>();

  return json({ ok: true, volunteer: updated });
}

export async function onRequestPatch({ request, env }: PagesContext) {
  return handleVolunteersPatch(request, env);
}

export async function handleVolunteersDelete(
  request: Request,
  env: Env,
  verifyUser: VerifyUserFn = verifyClerkRequest
) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }
  const auth = await requireAdmin(request, env, verifyUser);
  if (auth.error) return auth.error;

  const url = new URL(request.url);
  let id = Number(url.searchParams.get('id'));
  if (!Number.isInteger(id) || id <= 0) {
    try {
      const body = (await request.json()) as { id?: number };
      id = Number(body?.id);
    } catch {
      // ignore
    }
  }
  if (!Number.isInteger(id) || id <= 0) {
    return json({ ok: false, error: 'Valid volunteer application id is required.' }, 400);
  }

  await ensureVolunteersTable(env.DB);
  await env.DB.prepare('DELETE FROM volunteer_applications WHERE id = ?').bind(id).run();
  return json({ ok: true });
}

export async function onRequestDelete({ request, env }: PagesContext) {
  return handleVolunteersDelete(request, env);
}
