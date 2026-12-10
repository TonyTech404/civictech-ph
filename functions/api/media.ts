import type { D1Database } from '../_lib/apiKeys';
import { verifyApiOrClerkRequest } from '../_lib/clerkAuth';

interface Env {
  DB?: D1Database;
  UPLOADS?: R2Bucket;
  CLERK_ISSUER?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
}

const IMAGE_KEY_RE = /^images\/[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g)$/;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function formatLabel(key: string): string {
  const filename = key.replace(/^images\//, '').replace(/\.[^.]+$/, '');
  const withoutHash = filename.replace(/-[a-f0-9]{8}(?:-[a-f0-9-]+)?$/i, '');
  return (withoutHash || filename).replace(/[-_]+/g, ' ').trim();
}

export async function onRequestGet({ request, env }: { request: Request; env: Env }) {
  const user = await verifyApiOrClerkRequest(request, env);
  if (!user) {
    return json({ ok: false, error: 'Authentication required.' }, 401);
  }
  if (user.role !== 'admin' && user.role !== 'editor' && user.role !== 'writer') {
    return json(
      { ok: false, error: 'Only admin, editor, or writer accounts can browse the media library.' },
      403
    );
  }
  if (!env.UPLOADS) {
    return json({ ok: false, error: 'Image storage is not configured.' }, 503);
  }

  const query = (new URL(request.url).searchParams.get('q') || '').trim().toLowerCase();
  const listed = await env.UPLOADS.list({ prefix: 'images/', limit: 200 });

  const items = listed.objects
    .filter((obj) => IMAGE_KEY_RE.test(obj.key))
    .sort((a, b) => (b.uploaded?.getTime() ?? 0) - (a.uploaded?.getTime() ?? 0))
    .map((obj) => ({
      url: `/media/${obj.key}`,
      key: obj.key,
      label: formatLabel(obj.key),
      size: obj.size,
      uploadedAt: obj.uploaded?.toISOString() ?? '',
    }))
    .filter((item) => !query || item.label.toLowerCase().includes(query) || item.key.toLowerCase().includes(query))
    .slice(0, 100);

  return json({ ok: true, items });
}
