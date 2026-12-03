/**
 * Signed, per-subscriber newsletter tokens.
 *
 * A token is HMAC-SHA-256 over the normalized (trimmed, lowercased) email address,
 * keyed with `NEWSLETTER_SIGNING_SECRET` and encoded as base64url. Tokens don't expire,
 * so an unsubscribe link in an old email keeps working. Rotating the secret invalidates
 * every link already sent.
 *
 * The signed message is `<purpose>:<email>`, so a token minted for one purpose
 * (for example `unsubscribe`) can't be replayed for another (such as a future
 * double opt-in confirmation link) that uses the same secret.
 */

export type NewsletterTokenPurpose = 'unsubscribe';

/** Shortest secret we accept. `openssl rand -base64 32` produces 44 characters. */
export const MIN_SIGNING_SECRET_LENGTH = 32;

/** RFC 5321 caps an address at 254 characters; anything longer is rejected outright. */
const MAX_EMAIL_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SIGNATURE_BYTES = 32;

const encoder = new TextEncoder();

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** True when the secret is set and long enough to sign with. */
export function isUsableSigningSecret(secret: string | undefined): secret is string {
  return typeof secret === 'string' && secret.length >= MIN_SIGNING_SECRET_LENGTH;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

// One CryptoKey per isolate and secret, so a broadcast doesn't re-import the key per recipient.
let cachedKey: { secret: string; key: Promise<CryptoKey> } | null = null;

function hmacKey(secret: string): Promise<CryptoKey> {
  if (!cachedKey || cachedKey.secret !== secret) {
    const key = crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    cachedKey = { secret, key };
  }
  return cachedKey.key;
}

async function signatureBytes(
  email: string,
  secret: string,
  purpose: NewsletterTokenPurpose
): Promise<Uint8Array> {
  const key = await hmacKey(secret);
  const message = encoder.encode(`${purpose}:${normalizeEmail(email)}`);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, message));
}

/** Compares two byte arrays in time that depends only on their length. */
function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function signNewsletterToken(
  email: string,
  secret: string,
  purpose: NewsletterTokenPurpose = 'unsubscribe'
): Promise<string> {
  return bytesToBase64Url(await signatureBytes(email, secret, purpose));
}

export async function verifyNewsletterToken(
  email: string,
  token: string,
  secret: string,
  purpose: NewsletterTokenPurpose = 'unsubscribe'
): Promise<boolean> {
  const provided = base64UrlToBytes(token);
  if (!provided || provided.length !== SIGNATURE_BYTES) return false;
  const expected = await signatureBytes(email, secret, purpose);
  return constantTimeEqual(provided, expected);
}

/** Encodes a normalized email for the `e` query parameter. */
export function encodeEmailParam(email: string): string {
  return bytesToBase64Url(encoder.encode(normalizeEmail(email)));
}

/**
 * Decodes the `e` query parameter back to a normalized email.
 * Returns null when it isn't valid base64url or doesn't look like an email address.
 */
export function decodeEmailParam(value: string | null | undefined): string | null {
  if (!value || value.length > 512) return null;
  const bytes = base64UrlToBytes(value);
  if (!bytes) return null;
  let email: string;
  try {
    email = normalizeEmail(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) return null;
  return email;
}

/**
 * Builds the per-subscriber unsubscribe URL:
 * `<origin>/api/newsletter/unsubscribe?e=<base64url email>&t=<token>`.
 * `origin` is the site's base URL (for example `SITE_URL`, or the request origin).
 */
export async function buildUnsubscribeUrl(origin: string, email: string, secret: string): Promise<string> {
  const url = new URL('/api/newsletter/unsubscribe', origin);
  url.searchParams.set('e', encodeEmailParam(email));
  url.searchParams.set('t', await signNewsletterToken(email, secret, 'unsubscribe'));
  return url.toString();
}

/**
 * Reads and verifies the `e` and `t` parameters.
 * Returns the subscriber's normalized email when the token is valid, otherwise null.
 */
export async function verifyUnsubscribeParams(
  e: string | null | undefined,
  t: string | null | undefined,
  secret: string
): Promise<string | null> {
  const email = decodeEmailParam(e);
  if (!email || !t || t.length > 128) return null;
  return (await verifyNewsletterToken(email, t, secret, 'unsubscribe')) ? email : null;
}
