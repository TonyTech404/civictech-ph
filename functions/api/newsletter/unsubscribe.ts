import {
  encodeEmailParam,
  isUsableSigningSecret,
  verifyUnsubscribeParams,
} from '../../_lib/newsletterTokens';

/**
 * Signed unsubscribe link for newsletter emails (see functions/api/newsletter/send.ts).
 *
 *   GET  /api/newsletter/unsubscribe?e=<base64url email>&t=<token>
 *        Verifies the token and shows a confirmation page. It never unsubscribes by
 *        itself, because mail scanners and link previewers prefetch URLs.
 *   POST /api/newsletter/unsubscribe?e=…&t=…
 *        Verifies the token and marks the subscriber unsubscribed. Accepts the
 *        confirmation page's form and RFC 8058 one-click requests
 *        (form body `List-Unsubscribe=One-Click`), which get a JSON 200.
 */

interface Env {
  DB?: D1Database;
  NEWSLETTER_SIGNING_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_AUDIENCE_ID?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const COMMON_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  // The URL carries the subscriber's token, so never leak it in a Referer header.
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

const PAGE_HEADERS: Record<string, string> = {
  ...COMMON_HEADERS,
  'Content-Type': 'text/html; charset=utf-8',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': [
    "default-src 'none'",
    "style-src 'unsafe-inline' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "img-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
  ].join('; '),
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...COMMON_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Official CivicTech Journal logo for light backgrounds: a byte-identical copy of
 * `branding/civictech-journal_civictech-journal-logo-light-bacground.png`, served from
 * `public/brand/`. The width and height attributes are its intrinsic size, so the
 * browser reserves the correct aspect ratio before the image loads.
 */
const LOGO_SRC = '/brand/civictech-journal-logo-light-background.png';
const LOGO_WIDTH = 2899;
const LOGO_HEIGHT = 729;
const LOGO_RATIO = (LOGO_WIDTH / LOGO_HEIGHT).toFixed(4);
/** Where the wordmark's "C" starts, as a multiple of logo height (same lockup as the site header). */
const LOGO_C_OFFSET = 0.995;

const PAGE_CSS = `
:root{--accent:#0A44BD;--accent-dark:#08369A;--ink:#111111;--muted:#555555;--line:#E5E5E5;--bg:#F7F8FA;color-scheme:light}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;background:var(--bg);color:var(--ink);font-family:'DM Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;padding:48px 16px;-webkit-font-smoothing:antialiased}
main{max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid var(--line);border-top:4px solid var(--accent)}
.head{padding:22px 32px 16px;border-bottom:1px solid var(--line)}
.brand{--logo-h:42px;display:flex;flex-direction:column;align-items:flex-start}
.brand-home{display:block;line-height:0}
.brand-logo{display:block;width:calc(var(--logo-h) * ${LOGO_RATIO});max-width:100%;height:auto}
.brand-by{margin:2px 0 0;padding-left:calc(var(--logo-h) * ${LOGO_C_OFFSET});font-size:13px;line-height:16px;letter-spacing:0.005em;color:var(--muted);white-space:nowrap}
.brand-by a{display:inline-block;padding:4px 0;color:var(--accent);font-weight:600;text-decoration:none}
.brand-by a:hover{color:var(--accent-dark);text-decoration:underline;text-underline-offset:3px}
.content{padding:28px 32px 32px}
.kicker{margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:var(--accent)}
h1{margin:0;font-size:26px;line-height:1.25;font-weight:700;letter-spacing:-0.015em}
.subhead{margin:6px 0 0;font-size:17px;line-height:1.4;font-weight:500;color:var(--muted)}
.copy{margin:20px 0 0}
.copy p{margin:0 0 8px}
.copy p[lang="fil"]{font-size:15px;color:var(--muted)}
.email{font-weight:600;overflow-wrap:anywhere}
form{margin:28px 0 0}
button{appearance:none;border:0;border-radius:0;background:var(--accent);color:#FFFFFF;font:inherit;font-size:15px;font-weight:600;line-height:1.3;padding:12px 24px;min-height:44px;cursor:pointer;text-align:left}
button:hover{background:var(--accent-dark)}
button .alt{display:block;font-size:13px;font-weight:400;opacity:0.9}
a{color:var(--accent)}
a:focus-visible,button:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.links{margin:28px 0 0;padding-top:18px;border-top:1px solid var(--line);font-size:14px;color:var(--muted)}
.links p{margin:0 0 6px}
@media (max-width:480px){body{padding:24px 12px}.head,.content{padding-left:20px;padding-right:20px}.head{padding-top:18px;padding-bottom:12px}.brand{--logo-h:36px}.brand-by{font-size:12px;line-height:15px}h1{font-size:22px}.subhead{font-size:16px}button{width:100%}}
`;

export interface PageOptions {
  status: number;
  title: string;
  kicker: string;
  heading: string;
  headingFil: string;
  /** Trusted HTML: callers escape any user-controlled text. */
  body: string;
}

/** Branded, bilingual page shell shared by the newsletter's signed-link pages (unsubscribe and confirm). */
export function page({ status, title, kicker, heading, headingFil, body }: PageOptions): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>${title} · CivicTech Journal</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&amp;display=swap">
<style>${PAGE_CSS}</style>
</head>
<body>
<main>
  <header class="head">
    <div class="brand">
      <a class="brand-home" href="/"><img class="brand-logo" src="${LOGO_SRC}" alt="CivicTech Journal" width="${LOGO_WIDTH}" height="${LOGO_HEIGHT}" decoding="async"></a>
      <p class="brand-by">by <a href="https://bettergov.ph">BetterGov.ph</a></p>
    </div>
  </header>
  <div class="content">
    <p class="kicker">${kicker}</p>
    <h1>${heading}</h1>
    <p class="subhead" lang="fil">${headingFil}</p>
    ${body}
  </div>
</main>
</body>
</html>`;
  return new Response(html, { status, headers: PAGE_HEADERS });
}

function confirmPage(email: string, actionUrl: string): Response {
  const safeEmail = escapeHtml(email);
  return page({
    status: 200,
    title: 'Unsubscribe',
    kicker: 'Newsletter',
    heading: 'Unsubscribe from the CivicTech Journal newsletter?',
    headingFil: 'Mag-unsubscribe sa newsletter ng CivicTech Journal?',
    body: `<div class="copy">
      <p>We'll stop sending the newsletter to <span class="email">${safeEmail}</span>. You can subscribe again at any time.</p>
      <p lang="fil">Hihinto na ang pagpapadala ng newsletter sa <span class="email">${safeEmail}</span>. Maaari kang mag-subscribe muli anumang oras.</p>
    </div>
    <form method="post" action="${escapeHtml(actionUrl)}">
      <button type="submit">Unsubscribe<span class="alt" lang="fil">Mag-unsubscribe</span></button>
    </form>
    <div class="links">
      <p><a href="/">Keep my subscription and go to CivicTech Journal</a></p>
      <p lang="fil"><a href="/">Manatiling naka-subscribe at bumalik sa CivicTech Journal</a></p>
    </div>`,
  });
}

function donePage(email: string): Response {
  const safeEmail = escapeHtml(email);
  return page({
    status: 200,
    title: 'Unsubscribed',
    kicker: 'Newsletter',
    heading: 'You’re unsubscribed.',
    headingFil: 'Na-unsubscribe ka na.',
    body: `<div class="copy">
      <p><span class="email">${safeEmail}</span> won't receive the CivicTech Journal newsletter anymore.</p>
      <p lang="fil">Hindi na makakatanggap ng newsletter ng CivicTech Journal ang <span class="email">${safeEmail}</span>.</p>
    </div>
    <div class="links">
      <p>Changed your mind? Subscribe again from your <a href="/profile">Account Profile</a> or on <a href="/">CivicTech Journal</a>.</p>
      <p lang="fil">Nagbago ang isip? Mag-subscribe muli sa iyong <a href="/profile">Account Profile</a> o sa <a href="/">CivicTech Journal</a>.</p>
    </div>`,
  });
}

function invalidLinkPage(): Response {
  return page({
    status: 400,
    title: 'Invalid link',
    kicker: 'Newsletter',
    heading: 'This unsubscribe link isn’t valid.',
    headingFil: 'Hindi valid ang unsubscribe link na ito.',
    body: `<div class="copy">
      <p>The link may be incomplete. Some email apps break long links. Open it again straight from the newsletter email, or unsubscribe from your <a href="/profile">Account Profile</a>.</p>
      <p lang="fil">Maaaring kulang ang link. Buksan itong muli mula mismo sa newsletter email, o mag-unsubscribe sa iyong <a href="/profile">Account Profile</a>.</p>
    </div>
    <div class="links">
      <p>Still need help? <a href="/contact">Contact the CivicTech Journal team</a> and we'll remove you.</p>
      <p lang="fil">Kailangan pa ng tulong? <a href="/contact">Makipag-ugnayan sa CivicTech Journal</a> at aalisin ka namin.</p>
    </div>`,
  });
}

function unavailablePage(): Response {
  return page({
    status: 503,
    title: 'Try again later',
    kicker: 'Newsletter',
    heading: 'We couldn’t process this right now.',
    headingFil: 'Hindi namin ito maproseso sa ngayon.',
    body: `<div class="copy">
      <p>Unsubscribing is temporarily unavailable. Please try the link again later.</p>
      <p lang="fil">Pansamantalang hindi available ang pag-unsubscribe. Pakisubukang muli ang link mamaya.</p>
    </div>
    <div class="links">
      <p>In a hurry? <a href="/contact">Contact the CivicTech Journal team</a> and we'll remove you.</p>
      <p lang="fil">Nagmamadali? <a href="/contact">Makipag-ugnayan sa CivicTech Journal</a> at aalisin ka namin.</p>
    </div>`,
  });
}

/** Same-origin form action that carries the already-verified parameters. */
function actionUrlFor(email: string, token: string): string {
  return `/api/newsletter/unsubscribe?e=${encodeURIComponent(encodeEmailParam(email))}&t=${encodeURIComponent(token)}`;
}

export async function onRequestGet({ request, env }: PagesContext): Promise<Response> {
  if (!isUsableSigningSecret(env.NEWSLETTER_SIGNING_SECRET)) return unavailablePage();

  const url = new URL(request.url);
  const token = url.searchParams.get('t');
  const email = await verifyUnsubscribeParams(url.searchParams.get('e'), token, env.NEWSLETTER_SIGNING_SECRET);
  if (!email || !token) return invalidLinkPage();

  return confirmPage(email, actionUrlFor(email, token));
}

interface UnsubscribeRequest {
  e: string | null;
  t: string | null;
  oneClick: boolean;
  wantsJson: boolean;
}

/**
 * Reads `e` and `t` from the query string (the List-Unsubscribe URL and the form action
 * both carry them there), falling back to the request body. Detects RFC 8058 one-click.
 */
async function readUnsubscribeRequest(request: Request): Promise<UnsubscribeRequest> {
  const url = new URL(request.url);
  let e = url.searchParams.get('e');
  let t = url.searchParams.get('t');
  let oneClick = false;

  const contentType = (request.headers.get('Content-Type') || '').toLowerCase();
  const isJsonBody = contentType.includes('application/json');
  try {
    if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      oneClick = form.get('List-Unsubscribe') === 'One-Click';
      const formE = form.get('e');
      const formT = form.get('t');
      if (!e && typeof formE === 'string') e = formE;
      if (!t && typeof formT === 'string') t = formT;
    } else if (isJsonBody) {
      const body = (await request.json()) as { e?: unknown; t?: unknown };
      if (!e && typeof body.e === 'string') e = body.e;
      if (!t && typeof body.t === 'string') t = body.t;
    }
  } catch {
    // A malformed body is ignored; the query string may still carry a valid link.
  }

  const accept = (request.headers.get('Accept') || '').toLowerCase();
  const wantsJson = oneClick || isJsonBody || !accept.includes('text/html');
  return { e, t, oneClick, wantsJson };
}

export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const { e, t, oneClick, wantsJson } = await readUnsubscribeRequest(request);

  const unavailable = (error: string) =>
    wantsJson ? json({ ok: false, error }, 503) : unavailablePage();

  if (!isUsableSigningSecret(env.NEWSLETTER_SIGNING_SECRET)) {
    return unavailable('Unsubscribe links are not configured on this environment.');
  }

  const email = await verifyUnsubscribeParams(e, t, env.NEWSLETTER_SIGNING_SECRET);
  if (!email) {
    return wantsJson ? json({ ok: false, error: 'Invalid unsubscribe link.' }, 400) : invalidLinkPage();
  }

  if (!env.DB) return unavailable('D1 database binding (DB) is not configured.');

  // Same effect as the unsubscribe action in functions/api/newsletter.ts, except the
  // subscriber's language preference is left as it is. Idempotent: repeat requests are fine,
  // and an address with no row gets an 'unsubscribed' row so it stays suppressed.
  try {
    await env.DB.batch([env.DB.prepare(
      `INSERT INTO newsletter_subscribers (email, status)
       VALUES (?, 'unsubscribed')
       ON CONFLICT(email) DO UPDATE SET
         status = 'unsubscribed',
         updated_at = datetime('now')`
    )
      .bind(email),
      env.DB.prepare('DELETE FROM newsletter_confirmations WHERE email=?').bind(email),
    ]);
  } catch {
    return unavailable('Could not update the subscription. Please try again.');
  }

  if (env.RESEND_API_KEY && env.RESEND_AUDIENCE_ID) {
    try {
      await fetch(`https://api.resend.com/audiences/${env.RESEND_AUDIENCE_ID}/contacts`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, unsubscribed: true }),
      });
    } catch {
      // Best-effort audience sync, as in functions/api/newsletter.ts
    }
  }

  if (wantsJson) return json({ ok: true, unsubscribed: true, oneClick });
  return donePage(email);
}
