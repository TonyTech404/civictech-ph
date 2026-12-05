import { ensureApiKeysTable, sha256Hex, type ApiKeyRow, type D1Database } from './apiKeys';

interface JwkKey {
  kid?: string;
  kty: string;
  n?: string;
  e?: string;
  alg?: string;
  use?: string;
}

export interface VerifiedClerkUser {
  userId: string;
  role: string;
  email: string;
  name?: string;
}

export interface ClerkConfig {
  CLERK_ISSUER?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
}

let cachedJwks: { issuer: string; keys: JwkKey[]; fetchedAt: number } | null = null;

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - input.length % 4) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function decodeJwtPart<T>(part: string): T {
  return JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(part))) as T;
}

async function getJwks(issuer: string, refresh = false): Promise<JwkKey[]> {
  const now = Date.now();
  if (cachedJwks && cachedJwks.issuer === issuer && now - cachedJwks.fetchedAt < (refresh ? 5_000 : 300_000)) {
    return cachedJwks.keys;
  }
  const res = await fetch(`${issuer}/.well-known/jwks.json`, { headers: { 'User-Agent': 'civictech-ph' } });
  if (!res.ok) throw new Error('Clerk signing keys are unavailable.');
  const data = (await res.json()) as { keys?: JwkKey[] };
  const keys = data.keys ?? [];
  cachedJwks = { issuer, keys, fetchedAt: now };
  return keys;
}

export async function verifyClerkRequest(request: Request, env: ClerkConfig): Promise<VerifiedClerkUser | null> {
  // The issuer must come from the same instance as the front-end publishable key.
  const issuer = (env.CLERK_ISSUER || '').trim().replace(/\/+$/, '');
  if (!issuer || !issuer.startsWith('https://')) return null;
  const authorization = request.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;
  const parts = authorization.slice(7).trim().split('.');
  if (parts.length !== 3) return null;
  try {
    const [headerPart, payloadPart, signature] = parts;
    const header = decodeJwtPart<{ alg?: string; kid?: string }>(headerPart);
    const payload = decodeJwtPart<{
      sub?: string; sid?: string; iss?: string; exp?: number; nbf?: number; azp?: string; sts?: string;
      role?: string; email?: string; public_metadata?: { role?: string }; metadata?: { role?: string };
    }>(payloadPart);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return null;
    if (typeof payload.sub !== 'string' || !payload.sub || typeof payload.sid !== 'string' || !payload.sid) return null;
    if (payload.iss !== issuer || payload.sts === 'pending') return null;
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp < now - 10) return null;
    if (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf) || payload.nbf > now + 10)) return null;
    const parties = env.CLERK_AUTHORIZED_PARTIES?.split(',').map((party) => party.trim()).filter(Boolean) || [new URL(request.url).origin];
    if (payload.azp !== undefined && (typeof payload.azp !== 'string' || !parties.includes(payload.azp))) return null;
    let keys = await getJwks(issuer);
    if (!keys.some((key) => key.kid === header.kid)) keys = await getJwks(issuer, true);
    const jwk = keys.find((key) => key.kid === header.kid && key.kty === 'RSA' && (!key.use || key.use === 'sig') && (!key.alg || key.alg === 'RS256'));
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk as JsonWebKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key,
      base64UrlToUint8Array(signature) as unknown as BufferSource, new TextEncoder().encode(`${headerPart}.${payloadPart}`));
    if (!valid) return null;

    if (env.CLERK_SECRET_KEY) {
      // Default Clerk session tokens omit email and public metadata. Resolve both
      // from the verified user so a fresh Clerk instance needs no JWT template.
      const response = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(payload.sub)}`, {
        headers: { Authorization: `Bearer ${env.CLERK_SECRET_KEY}`, 'User-Agent': 'civictech-ph' },
      });
      if (!response.ok) return null;
      const user = await response.json() as {
        id: string; banned?: boolean; locked?: boolean; first_name?: string; last_name?: string;
        public_metadata?: { role?: string }; primary_email_address_id?: string;
        email_addresses?: { id: string; email_address: string }[];
      };
      if (user.id !== payload.sub || user.banned || user.locked) return null;
      const email = user.email_addresses?.find((item) => item.id === user.primary_email_address_id)?.email_address || '';
      return { userId: user.id, role: String(user.public_metadata?.role || '').toLowerCase(), email,
        name: [user.first_name, user.last_name].filter(Boolean).join(' ') };
    }
    const role = payload.role || payload.public_metadata?.role || payload.metadata?.role;
    return { userId: payload.sub, role: typeof role === 'string' ? role.toLowerCase() : '',
      email: typeof payload.email === 'string' ? payload.email : '' };
  } catch {
    return null;
  }
}

export async function verifyApiOrClerkRequest(
  request: Request,
  env: ClerkConfig & { DB?: D1Database }
): Promise<VerifiedClerkUser | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();

  if (token.startsWith('ctph_')) {
    if (!env.DB) return null;
    try {
      await ensureApiKeysTable(env.DB);
      const keyHash = await sha256Hex(token);
      const row = await env.DB.prepare(
        `SELECT id, user_id, user_email, user_name, role
         FROM api_keys
         WHERE key_hash = ? AND revoked_at IS NULL
         LIMIT 1`
      )
        .bind(keyHash)
        .first<Pick<ApiKeyRow, 'id' | 'user_id' | 'user_email' | 'user_name' | 'role'>>();

      if (!row) return null;

      await env.DB.prepare("UPDATE api_keys SET last_used_at = datetime('now') WHERE id = ?")
        .bind(row.id)
        .run()
        .catch(() => {});

      return {
        userId: row.user_id,
        role: (row.role || '').toLowerCase(),
        email: row.user_email || '',
        name: row.user_name || '',
      };
    } catch {
      return null;
    }
  }

  return verifyClerkRequest(request, env);
}
