import { csvCell } from '../../_lib/csv';
import { verifyClerkRequest } from '../../_lib/clerkAuth';
import {
  MIN_SIGNING_SECRET_LENGTH,
  buildUnsubscribeUrl,
  isUsableSigningSecret,
} from '../../_lib/newsletterTokens';

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = unknown>(): Promise<{ results: T[] }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface Env {
  DB?: D1Database;
  CLERK_ISSUER?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  NEWSLETTER_SIGNING_SECRET?: string;
  SITE_URL?: string;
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type Lang = 'en' | 'fil';

const FOOTER_COPY: Record<Lang, { reason: string; action: string }> = {
  en: {
    reason: 'You’re receiving this because you subscribed to the CivicTech Journal newsletter.',
    action: 'Unsubscribe',
  },
  fil: {
    reason: 'Natanggap mo ito dahil nag-subscribe ka sa newsletter ng CivicTech Journal.',
    action: 'Mag-unsubscribe',
  },
};

function unsubscribeHtmlFooter(url: string, lang: Lang): string {
  const copy = FOOTER_COPY[lang];
  return `<div style="background:#F7F8FA;padding:0 16px 32px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;">
    <tr><td style="padding:0;font-size:12px;line-height:1.55;color:#666666;text-align:center;">
      ${copy.reason} <a href="${escapeHtml(url)}" style="color:#0A44BD;text-decoration:underline;">${copy.action}</a>
    </td></tr>
  </table>
</div>`;
}

/** Inserts the footer before `</body>` when the HTML is a full document, otherwise appends it. */
function withHtmlFooter(html: string, footer: string): string {
  const bodyEnd = html.toLowerCase().lastIndexOf('</body');
  if (bodyEnd === -1) return `${html}\n${footer}`;
  return `${html.slice(0, bodyEnd)}${footer}${html.slice(bodyEnd)}`;
}

function withTextFooter(text: string, url: string, lang: Lang): string {
  const copy = FOOTER_COPY[lang];
  return `${text}\n\n---\n${copy.reason}\n${copy.action}: ${url}`;
}

/**
 * Adds the recipient's own unsubscribe link to the HTML and text bodies, plus the
 * RFC 2369 / RFC 8058 headers that mail clients use for their one-click unsubscribe button.
 */
async function personalizeForRecipient(
  message: { html: string; text: string },
  email: string,
  lang: Lang,
  siteUrl: string,
  secret: string
) {
  const url = await buildUnsubscribeUrl(siteUrl, email, secret);
  return {
    ...(message.html ? { html: withHtmlFooter(message.html, unsubscribeHtmlFooter(url, lang)) } : {}),
    ...(message.text ? { text: withTextFooter(message.text, url, lang) } : {}),
    headers: {
      'List-Unsubscribe': `<${url}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}

async function requireEditorOrAdmin(request: Request, env: Env) {
  const user = await verifyClerkRequest(request, env);
  if (!user) return { error: json({ ok: false, error: 'Unauthorized.' }, 401) };
  if (user.role !== 'admin' && user.role !== 'editor') {
    return { error: json({ ok: false, error: 'Forbidden.' }, 403) };
  }
  return { user };
}

export async function onRequestGet({ request, env }: PagesContext) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }
  const auth = await requireEditorOrAdmin(request, env);
  if (auth.error) return auth.error;

  const { results } = await env.DB.prepare(
    "SELECT email, lang, created_at FROM newsletter_subscribers WHERE status = 'active' ORDER BY created_at DESC"
  ).all<{ email: string; lang: string; created_at: string }>();

  const url = new URL(request.url);
  if (url.searchParams.get('format') === 'csv') {
    const lines = ['email,lang,created_at'];
    for (const row of results) {
      lines.push([row.email, row.lang, row.created_at].map(csvCell).join(','));
    }
    return new Response(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="civictech-subscribers.csv"',
      },
    });
  }

  return json({
    ok: true,
    activeCount: results.length,
    configured: Boolean(env.RESEND_API_KEY),
    unsubscribeConfigured: isUsableSigningSecret(env.NEWSLETTER_SIGNING_SECRET),
    fromEmail: env.RESEND_FROM_EMAIL || 'CivicTech Journal <onboarding@resend.dev>',
  });
}

export async function onRequestPost({ request, env }: PagesContext) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }
  const auth = await requireEditorOrAdmin(request, env);
  if (auth.error) return auth.error;

  if (!env.RESEND_API_KEY) {
    return json({ ok: false, error: 'RESEND_API_KEY is not configured.' }, 503);
  }

  // Every newsletter email must carry a working unsubscribe link (Privacy Policy, RA 10173,
  // Gmail/Yahoo bulk-sender rules), so refuse to send at all without a signing secret.
  const signingSecret = env.NEWSLETTER_SIGNING_SECRET;
  if (!isUsableSigningSecret(signingSecret)) {
    return json(
      {
        ok: false,
        error: signingSecret
          ? `NEWSLETTER_SIGNING_SECRET must be at least ${MIN_SIGNING_SECRET_LENGTH} characters. Generate one with: openssl rand -base64 32`
          : 'NEWSLETTER_SIGNING_SECRET is not configured. Newsletter emails need it for their unsubscribe links, so sending is disabled until it is set.',
      },
      503
    );
  }

  let body: { subject?: string; html?: string; text?: string; testEmail?: string };
  try {
    body = (await request.json()) as {
      subject?: string;
      html?: string;
      text?: string;
      testEmail?: string;
    };
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const subject = (body.subject || '').trim();
  const html = (body.html || '').trim();
  const text = (body.text || '').trim();
  if (!subject || (!html && !text)) {
    return json({ ok: false, error: 'Subject and message body (html or text) are required.' }, 400);
  }

  const fromEmail = env.RESEND_FROM_EMAIL || 'CivicTech Journal <onboarding@resend.dev>';
  const testEmail = (body.testEmail || '').trim().toLowerCase();
  const siteUrl = (env.SITE_URL || new URL(request.url).origin).replace(/\/+$/, '');
  const message = { html, text };

  if (testEmail) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [testEmail],
        subject: `[TEST] ${subject}`,
        ...(await personalizeForRecipient(message, testEmail, 'en', siteUrl, signingSecret)),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return json({ ok: false, error: 'Resend API error.', details: data }, res.status);
    }
    return json({ ok: true, sent: 1, mode: 'test', details: data });
  }

  const { results } = await env.DB.prepare(
    "SELECT email, lang FROM newsletter_subscribers WHERE status = 'active' ORDER BY created_at DESC"
  ).all<{ email: string; lang: string }>();

  if (results.length === 0) {
    return json({ ok: true, sent: 0, mode: 'broadcast' });
  }

  let sent = 0;
  const CHUNK_SIZE = 100;
  for (let i = 0; i < results.length; i += CHUNK_SIZE) {
    const chunk = results.slice(i, i + CHUNK_SIZE);
    const payload = await Promise.all(
      chunk.map(async (row) => ({
        from: fromEmail,
        to: [row.email],
        subject,
        ...(await personalizeForRecipient(
          message,
          row.email,
          row.lang === 'fil' ? 'fil' : 'en',
          siteUrl,
          signingSecret
        )),
      }))
    );

    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const details = await res.json().catch(() => ({}));
      return json({ ok: false, error: 'Resend batch error.', sent, details }, res.status);
    }
    sent += chunk.length;
  }

  return json({ ok: true, sent, mode: 'broadcast' });
}
