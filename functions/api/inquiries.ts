import { verifyClerkRequest, type VerifiedClerkUser } from '../_lib/clerkAuth';
import { ensureContactTable, type ContactD1Database } from '../_lib/contactTable';

interface Env {
  DB?: ContactD1Database;
  CLERK_SECRET_KEY?: string;
  CLERK_ISSUER?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

export type InquiryStatus = 'new' | 'replied' | 'resolved' | 'archived';

export interface ContactInquiryRow {
  id: number;
  name: string;
  email: string;
  topic: string;
  message: string;
  status: InquiryStatus;
  created_at: string;
  updated_at: string;
}

const VALID_STATUSES = new Set<InquiryStatus>(['new', 'replied', 'resolved', 'archived']);

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

type VerifyUserFn = (request: Request, env: Env) => Promise<VerifiedClerkUser | null>;

async function requireAdmin(request: Request, env: Env, verifyUser: VerifyUserFn = verifyClerkRequest) {
  const user = await verifyUser(request, env);
  if (!user) return { error: json({ ok: false, error: 'Authentication required.' }, 401) };
  if (user.role !== 'admin') return { error: json({ ok: false, error: 'Admin access required.' }, 403) };
  return { user };
}

export async function handleInquiriesGet(
  request: Request,
  env: Env,
  verifyUser: VerifyUserFn = verifyClerkRequest
) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }
  const auth = await requireAdmin(request, env, verifyUser);
  if (auth.error) return auth.error;

  await ensureContactTable(env.DB);
  const result = await env.DB.prepare(
    `SELECT id, name, email, topic, message,
            COALESCE(NULLIF(status, ''), 'new') AS status,
            created_at,
            COALESCE(NULLIF(updated_at, ''), created_at) AS updated_at
     FROM contact_messages
     ORDER BY created_at DESC, id DESC`
  ).all<ContactInquiryRow>();

  return json({ ok: true, inquiries: result.results ?? [] });
}

export async function onRequestGet({ request, env }: PagesContext) {
  return handleInquiriesGet(request, env);
}

export async function handleInquiriesPatch(
  request: Request,
  env: Env,
  verifyUser: VerifyUserFn = verifyClerkRequest
) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }
  const auth = await requireAdmin(request, env, verifyUser);
  if (auth.error) return auth.error;

  let body: { id?: number; status?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return json({ ok: false, error: 'Valid inquiry id is required.' }, 400);
  }

  const nextStatus = body.status ? String(body.status).trim().toLowerCase() : '';
  if (!VALID_STATUSES.has(nextStatus as InquiryStatus)) {
    return json({ ok: false, error: 'Invalid status.' }, 400);
  }

  await ensureContactTable(env.DB);
  const existing = await env.DB.prepare(
    `SELECT id FROM contact_messages WHERE id = ?`
  )
    .bind(id)
    .first<{ id: number }>();

  if (!existing) {
    return json({ ok: false, error: 'Inquiry not found.' }, 404);
  }

  await env.DB.prepare(
    `UPDATE contact_messages
     SET status = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(nextStatus, id)
    .run();

  const updated = await env.DB.prepare(
    `SELECT id, name, email, topic, message,
            COALESCE(NULLIF(status, ''), 'new') AS status,
            created_at,
            COALESCE(NULLIF(updated_at, ''), created_at) AS updated_at
     FROM contact_messages
     WHERE id = ?`
  )
    .bind(id)
    .first<ContactInquiryRow>();

  return json({ ok: true, inquiry: updated });
}

export async function onRequestPatch({ request, env }: PagesContext) {
  return handleInquiriesPatch(request, env);
}

export async function handleInquiriesDelete(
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
    return json({ ok: false, error: 'Valid inquiry id is required.' }, 400);
  }

  await ensureContactTable(env.DB);
  await env.DB.prepare('DELETE FROM contact_messages WHERE id = ?').bind(id).run();
  return json({ ok: true });
}

export async function onRequestDelete({ request, env }: PagesContext) {
  return handleInquiriesDelete(request, env);
}
