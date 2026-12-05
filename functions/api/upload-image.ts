import type { D1Database } from '../_lib/apiKeys';
import { verifyApiOrClerkRequest } from '../_lib/clerkAuth';

interface Env {
  DB?: D1Database;
  UPLOADS?: R2Bucket;
  CLERK_ISSUER?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_BASE64_LENGTH = 4 * Math.ceil(MAX_IMAGE_BYTES / 3);
const CACHE_CONTROL = 'public, max-age=31536000, immutable';

class UploadError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

function sanitizeBaseName(raw: string): string {
  return raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\.[^.]+$/, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'image';
}

// Bound both declared and streamed sizes before parsing JSON or multipart data.
async function readBody(request: Request, limit: number): Promise<ArrayBuffer> {
  if (Number(request.headers.get('Content-Length')) > limit) throw new UploadError('Image exceeds the 5 MB upload limit.', 413);
  if (!request.body) throw new UploadError('Image is missing.');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new UploadError('Image exceeds the 5 MB upload limit.', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes.buffer;
}

function imageExtension(bytes: Uint8Array, mime: string): string | null {
  if (mime === 'image/png' && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) return 'png';
  if (mime === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg';
  if (mime === 'image/webp' && bytes.length >= 12 && new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF'
    && new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP') return 'webp';
  return null;
}

async function parseImage(request: Request) {
  const contentType = request.headers.get('Content-Type') || '';
  let bytes: Uint8Array;
  let mimeType: string;
  let filename: string;
  if (contentType.toLowerCase().startsWith('multipart/form-data')) {
    const raw = await readBody(request, MAX_IMAGE_BYTES + 64 * 1024);
    const form = await new Response(raw, { headers: { 'Content-Type': contentType } }).formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') throw new UploadError('A file field is required.');
    bytes = new Uint8Array(await file.arrayBuffer());
    mimeType = file.type.toLowerCase();
    filename = typeof form.get('filename') === 'string' ? String(form.get('filename')) : file.name;
  } else if (contentType.toLowerCase().startsWith('application/json')) {
    const raw = await readBody(request, MAX_BASE64_LENGTH + 64 * 1024);
    const body = JSON.parse(new TextDecoder().decode(raw)) as Record<string, unknown> | null;
    if (!body || typeof body.base64 !== 'string') throw new UploadError('Image base64 is required.');
    const base64 = body.base64.trim();
    if (base64.length > MAX_BASE64_LENGTH) throw new UploadError('Image exceeds the 5 MB upload limit.', 413);
    if (!base64 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new UploadError('Invalid image base64.');
    bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'image/webp';
    filename = typeof body.filename === 'string' ? body.filename : 'article-cover';
  } else {
    throw new UploadError('Use application/json or multipart/form-data.', 415);
  }
  if (!bytes.length) throw new UploadError('Image is missing.');
  if (bytes.length > MAX_IMAGE_BYTES) throw new UploadError('Image exceeds the 5 MB upload limit.', 413);
  const ext = imageExtension(bytes, mimeType);
  if (!ext) throw new UploadError('Upload a valid JPEG, PNG, or WebP image matching its MIME type.');
  return { bytes, mimeType, filename, ext };
}

export async function onRequestPost({ request, env }: { request: Request; env: Env }) {
  const user = await verifyApiOrClerkRequest(request, env);
  if (!user) return Response.json({ ok: false, error: 'Authentication required.' }, { status: 401 });
  if (!['admin', 'editor', 'writer'].includes(user.role)) {
    return Response.json({ ok: false, error: 'Only admin, editor, or writer accounts can upload images.' }, { status: 403 });
  }
  if (!env.UPLOADS) return Response.json({ ok: false, error: 'R2 bucket binding (UPLOADS) is not configured.' }, { status: 503 });

  let image: Awaited<ReturnType<typeof parseImage>>;
  try {
    image = await parseImage(request);
  } catch (error) {
    return Response.json({ ok: false, error: error instanceof UploadError ? error.message : 'Invalid upload body.' }, {
      status: error instanceof UploadError ? error.status : 400,
    });
  }
  const path = `images/${sanitizeBaseName(image.filename)}-${crypto.randomUUID()}.${image.ext}`;
  try {
    await env.UPLOADS.put(path, image.bytes, {
      httpMetadata: { contentType: image.mimeType, cacheControl: CACHE_CONTROL },
      customMetadata: { uploadedBy: user.userId },
    });
  } catch {
    return Response.json({ ok: false, error: 'Image storage is unavailable. Please try again.' }, { status: 502 });
  }
  return Response.json({ ok: true, url: `/media/${path}`, path }, { status: 201 });
}
