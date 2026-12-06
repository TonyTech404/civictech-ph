import { sha256Hex } from '../../_lib/apiKeys';
interface Context { request: Request; env: { DB?: D1Database } }
const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow', 'Content-Security-Policy': "default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" };
const page = (body: string, status = 200) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CivicTech newsletter</title><main><h1>CivicTech newsletter</h1>${body}<p><a href="/">Return to CivicTech</a></p></main></html>`, { status, headers });
export async function onRequestGet({ request, env }: Context) {
  const token = new URL(request.url).searchParams.get('token') || '';
  if (!env.DB) return page('<p>Confirmation is temporarily unavailable.</p>', 503);
  if (!/^[a-f0-9]{64}$/.test(token)) return page('<p>This confirmation link is invalid or expired.</p>', 400);
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare('SELECT 1 FROM newsletter_confirmations WHERE token_hash=? AND expires_at>?')
    .bind(hash, Math.floor(Date.now() / 1000)).first();
  if (!row) return page('<p>This confirmation link is invalid or expired. Request a new link from the newsletter page.</p>', 400);
  // A GET never subscribes: mail scanners can safely prefetch this page.
  return page(`<p>Confirm that you want to receive the CivicTech newsletter.</p><form method="post"><input type="hidden" name="token" value="${token}"><button type="submit">Confirm subscription</button></form>`);
}
export async function onRequestPost({ request, env }: Context) {
  if (!env.DB) return page('<p>Confirmation is temporarily unavailable.</p>', 503);
  const token = new URL(request.url).searchParams.get('token') || String((await request.formData()).get('token') || '');
  if (!/^[a-f0-9]{64}$/.test(token)) return page('<p>This confirmation link is invalid or expired.</p>', 400);
  const hash = await sha256Hex(token);
  const result = await env.DB.batch([
    env.DB.prepare(`INSERT INTO newsletter_subscribers (email, lang, status)
      SELECT email, lang, 'active' FROM newsletter_confirmations WHERE token_hash=? AND expires_at>?
      ON CONFLICT(email) DO UPDATE SET lang=excluded.lang, status='active', updated_at=datetime('now')`)
      .bind(hash, Math.floor(Date.now() / 1000)),
    env.DB.prepare('DELETE FROM newsletter_confirmations WHERE token_hash=?').bind(hash),
  ]);
  return result[0].meta.changes ? page('<p>Your subscription is confirmed.</p>') : page('<p>This confirmation link is invalid or expired.</p>', 400);
}
