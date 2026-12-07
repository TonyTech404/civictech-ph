import { verifyClerkRequest, type ClerkConfig } from '../_lib/clerkAuth';
import { sha256Hex } from '../_lib/apiKeys';
import { validEmail } from '../_lib/email';
import { verifyTurnstile, type TurnstileConfig } from '../_lib/turnstile';

interface Env extends ClerkConfig, TurnstileConfig {
  DB?: D1Database;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
}
interface Context { request: Request; env: Env }
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function onRequestGet({ request, env }: Context) {
  if (!env.DB) return json({ ok: false, error: 'Service unavailable.' }, 503);
  const caller = await verifyClerkRequest(request, env);
  if (!caller) return json({ ok: false, error: 'Authentication required.' }, 401);
  const email = (new URL(request.url).searchParams.get('email') || '').trim().toLowerCase();
  if (!validEmail(email)) return json({ ok: false, error: 'Valid email required.' }, 400);
  if (!['admin', 'editor'].includes(caller.role) && !caller.verifiedEmails?.includes(email)) {
    return json({ ok: false, error: 'You can only check your verified email addresses.' }, 403);
  }
  const row = await env.DB.prepare('SELECT status FROM newsletter_subscribers WHERE email = ?').bind(email).first<{ status: string }>();
  return json({ ok: true, subscribed: row?.status === 'active' });
}

export async function onRequestPost({ request, env }: Context) {
  if (!env.DB) return json({ ok: false, error: 'Service unavailable.' }, 503);
  let body: { email?: string; lang?: string; action?: string; turnstileToken?: string };
  try { body = await request.json(); } catch { return json({ ok: false, error: 'Invalid JSON body.' }, 400); }
  if (!body || typeof body.email !== 'string') return json({ ok: false, error: 'Valid email required.' }, 400);
  const email = body.email.trim().toLowerCase();
  if (!validEmail(email)) return json({ ok: false, error: 'Please enter a valid email address.' }, 400);
  if (body.action && !['subscribe', 'unsubscribe'].includes(body.action)) return json({ ok: false, error: 'Invalid action.' }, 400);
  const lang = body.lang === 'fil' ? 'fil' : 'en';
  const caller = await verifyClerkRequest(request, env);
  const ownsEmail = caller?.verifiedEmails?.includes(email);
  if (ownsEmail) {
    const status = body.action === 'unsubscribe' ? 'unsubscribed' : 'active';
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO newsletter_subscribers (email, lang, status) VALUES (?, ?, ?)
        ON CONFLICT(email) DO UPDATE SET lang=excluded.lang, status=excluded.status, updated_at=datetime('now')`).bind(email, lang, status),
      env.DB.prepare('DELETE FROM newsletter_confirmations WHERE email = ?').bind(email),
    ]);
    return json({ ok: true, subscribed: status === 'active' });
  }
  if (body.action === 'unsubscribe') return json({ ok: false, error: 'Sign in with this verified email or use the unsubscribe link in your newsletter.' }, 403);
  if (!await verifyTurnstile(request, body.turnstileToken, env, 'newsletter')) return json({ ok: false, error: 'Please complete the verification and try again.' }, 403);
  if (!env.RESEND_API_KEY) return json({ ok: false, error: 'Email confirmation is temporarily unavailable. Sign in to manage your own subscription.' }, 503);
  const accepted = () => json({ ok: true, pending: true, message: 'If confirmation is needed, check your inbox and confirm your subscription.' }, 202);
  // Already-active subscriptions and recent requests produce the same public response.
  const active = await env.DB.prepare("SELECT 1 FROM newsletter_subscribers WHERE email=? AND status='active'").bind(email).first();
  if (active) return accepted();
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
  const hash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  const pending = await env.DB.prepare(`INSERT INTO newsletter_confirmations (email, token_hash, lang, expires_at, requested_at)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET token_hash=excluded.token_hash, lang=excluded.lang,
    expires_at=excluded.expires_at, requested_at=excluded.requested_at WHERE newsletter_confirmations.requested_at < ? RETURNING email`)
    .bind(email, hash, lang, now + 86400, now, now - 900).first();
  if (!pending) return accepted();
  const link = new URL('/api/newsletter/confirm', env.SITE_URL || request.url);
  link.searchParams.set('token', token);
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `confirm/${hash}` },
      body: JSON.stringify({ from: env.RESEND_FROM_EMAIL || 'CivicTech Journal <onboarding@resend.dev>', to: [email],
        subject: lang === 'fil' ? 'Kumpirmahin ang iyong CivicTech Journal subscription' : 'Confirm your CivicTech Journal subscription',
        text: `Confirm your subscription to CivicTech Journal: ${link.toString()}\n\nThis link expires in 24 hours. If you did not request this, ignore this email. You have not been subscribed.` }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error('Email unavailable');
  } catch {
    await env.DB.prepare('DELETE FROM newsletter_confirmations WHERE token_hash=?').bind(hash).run();
    return json({ ok: false, error: 'Could not send confirmation. Please try again later.' }, 503);
  }
  return accepted();
}
