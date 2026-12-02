import type { D1Database } from '../_lib/apiKeys';
import { verifyApiOrClerkRequest } from '../_lib/clerkAuth';

interface Env {
  DB?: D1Database;
  CLERK_ISSUER?: string;
  GITHUB_ASSETS_TOKEN?: string;
  GITHUB_ASSETS_REPO?: string;
  GITHUB_ASSETS_BRANCH?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
};

const MAX_BASE64_LENGTH = 6_800_000; // ~5 MB binary

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function sanitizeBaseName(raw: string): string {
  const cleaned = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'image';
}

export async function onRequestPost({ request, env }: PagesContext) {
  const user = await verifyApiOrClerkRequest(request, env);
  if (!user) {
    return json({ ok: false, error: 'Authentication required.' }, 401);
  }
  if (user.role !== 'admin' && user.role !== 'editor' && user.role !== 'writer') {
    return json(
      { ok: false, error: 'Only admin, editor, or writer accounts can upload images.' },
      403
    );
  }

  const token = (env.GITHUB_ASSETS_TOKEN || '').trim();
  if (!token) {
    return json(
      { ok: false, error: 'GITHUB_ASSETS_TOKEN secret is not configured in Cloudflare Pages.' },
      503
    );
  }

  let body: {
    base64?: string;
    mimeType?: string;
    filename?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const base64 = (body.base64 || '').trim();
  const mimeType = (body.mimeType || 'image/webp').trim().toLowerCase();
  if (!base64 || base64.length > MAX_BASE64_LENGTH) {
    return json({ ok: false, error: 'Image is missing or exceeds the 5 MB upload limit.' }, 400);
  }

  const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : null;
  if (!ext) {
    return json({ ok: false, error: 'Unsupported image format.' }, 400);
  }

  const repo = (env.GITHUB_ASSETS_REPO || 'civictech-ph/assets').trim();
  const branch = (env.GITHUB_ASSETS_BRANCH || 'main').trim();
  const baseName = sanitizeBaseName(body.filename || 'article-cover');
  const uniqueSuffix = Date.now().toString(36);
  const path = `images/${baseName}-${uniqueSuffix}.${ext}`;

  const ghRes = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'civictech-ph-newsroom',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: `Upload ${baseName}-${uniqueSuffix}.${ext}`,
      content: base64,
      branch,
    }),
  });

  if (!ghRes.ok) {
    const errBody = (await ghRes.json().catch(() => ({}))) as { message?: string };
    return json(
      { ok: false, error: errBody.message || `GitHub upload failed (${ghRes.status}).` },
      ghRes.status >= 500 ? 502 : ghRes.status
    );
  }

  const cdnUrl = `https://cdn.jsdelivr.net/gh/${repo}@${branch}/${path}`;
  return json({ ok: true, url: cdnUrl, path }, 201);
}
