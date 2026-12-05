import {
  ensureApiKeysTable,
  generateApiKeyToken,
  sha256Hex,
  type D1Database,
} from '../_lib/apiKeys';
import { verifyClerkRequest } from '../_lib/clerkAuth';

interface Env {
  DB?: D1Database;
  CLERK_ISSUER?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function canUseApi(role: string): boolean {
  return role === 'admin' || role === 'editor' || role === 'writer';
}

export async function onRequestGet({ request, env }: PagesContext) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }

  const user = await verifyClerkRequest(request, env);
  if (!user) {
    return json({ ok: false, error: 'Authentication required.' }, 401);
  }
  if (!canUseApi(user.role)) {
    return json(
      { ok: false, error: 'Only admin, editor, or writer accounts can manage API keys.' },
      403
    );
  }

  await ensureApiKeysTable(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT id, label, key_prefix, role, last_used_at, created_at
     FROM api_keys
     WHERE user_id = ? AND revoked_at IS NULL
     ORDER BY created_at DESC, id DESC`
  )
    .bind(user.userId)
    .all();

  return json({ ok: true, keys: results });
}

export async function onRequestPost({ request, env }: PagesContext) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }

  const user = await verifyClerkRequest(request, env);
  if (!user) {
    return json({ ok: false, error: 'Authentication required.' }, 401);
  }
  if (!canUseApi(user.role)) {
    return json(
      { ok: false, error: 'Only admin, editor, or writer accounts can create API keys.' },
      403
    );
  }

  let body: { label?: string; userName?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  const label = (body.label || 'AI Client').trim().slice(0, 60) || 'AI Client';
  const userName = (body.userName || '').trim().slice(0, 100);

  await ensureApiKeysTable(env.DB);

  const countRow = await env.DB.prepare(
    'SELECT COUNT(*) as total FROM api_keys WHERE user_id = ? AND revoked_at IS NULL'
  )
    .bind(user.userId)
    .first<{ total: number }>();

  if ((countRow?.total ?? 0) >= 10) {
    return json(
      { ok: false, error: 'Maximum of 10 active API keys reached. Revoke an unused key first.' },
      400
    );
  }

  const { plaintext, prefix } = generateApiKeyToken();
  const keyHash = await sha256Hex(plaintext);

  await env.DB.prepare(
    `INSERT INTO api_keys (user_id, user_email, user_name, role, label, key_prefix, key_hash, clerk_issuer)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(user.userId, user.email, userName, user.role, label, prefix, keyHash, (env.CLERK_ISSUER || '').replace(/\/+$/, ''))
    .run();

  const created = await env.DB.prepare(
    `SELECT id, label, key_prefix, role, last_used_at, created_at
     FROM api_keys
     WHERE key_hash = ?
     LIMIT 1`
  )
    .bind(keyHash)
    .first();

  return json({ ok: true, key: created, plaintextKey: plaintext }, 201);
}

export async function onRequestDelete({ request, env }: PagesContext) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }

  const user = await verifyClerkRequest(request, env);
  if (!user) {
    return json({ ok: false, error: 'Authentication required.' }, 401);
  }
  if (!canUseApi(user.role)) {
    return json(
      { ok: false, error: 'Only admin, editor, or writer accounts can revoke API keys.' },
      403
    );
  }

  const url = new URL(request.url);
  const id = Number(url.searchParams.get('id'));
  if (!Number.isInteger(id) || id <= 0) {
    return json({ ok: false, error: 'Valid key id is required.' }, 400);
  }

  await ensureApiKeysTable(env.DB);
  await env.DB.prepare(
    `UPDATE api_keys
     SET revoked_at = datetime('now')
     WHERE id = ? AND user_id = ? AND revoked_at IS NULL`
  )
    .bind(id, user.userId)
    .run();

  return json({ ok: true, revokedId: id });
}
