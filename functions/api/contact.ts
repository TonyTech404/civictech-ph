import { ensureContactTable, type ContactD1Database } from '../_lib/contactTable';
import { validEmail } from '../_lib/email';
import { checkFormGuard, withinDailyNotifyLimit } from '../_lib/formGuard';

interface Env {
  DB?: ContactD1Database;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  CONTACT_TO_EMAIL?: string;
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

export async function onRequestPost({ request, env }: PagesContext) {
  if (!env.DB) {
    return json({ ok: false, error: 'D1 database binding (DB) is not configured.' }, 503);
  }

  let body: {
    name?: string;
    email?: string;
    topic?: string;
    message?: string;
    website?: unknown;
    elapsedMs?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  if (!body || typeof body !== 'object') return json({ ok: false, error: 'Invalid body.' }, 400);

  const guard = checkFormGuard(body);
  // Answer bots as if the message was saved, so they get no signal to adapt to.
  if (guard === 'bot') return json({ ok: true }, 201);
  if (guard === 'stale') {
    return json({ ok: false, error: 'Please reload the page and send your message again.' }, 400);
  }

  // Single-line fields feed the email subject, so collapse any line breaks.
  const name = (body.name || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 120);
  const email = (body.email || '').trim().toLowerCase();
  const topic = (body.topic || 'General Inquiry').replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
  const message = (body.message || '').trim();
  if (message.length > 4000) return json({ ok: false, error: 'Message must be 4,000 characters or fewer.' }, 400);

  if (!name || !email || !validEmail(email) || !message) {
    return json({ ok: false, error: 'Name, valid email, and message are required.' }, 400);
  }

  await ensureContactTable(env.DB);
  await env.DB.prepare(
    'INSERT INTO contact_messages (name, email, topic, message) VALUES (?, ?, ?, ?)'
  )
    .bind(name, email, topic, message)
    .run();

  if (
    env.RESEND_API_KEY &&
    env.CONTACT_TO_EMAIL &&
    (await withinDailyNotifyLimit(env.DB, 'contact_messages'))
  ) {
    const fromEmail = env.RESEND_FROM_EMAIL || 'CivicTech Journal <onboarding@resend.dev>';
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [env.CONTACT_TO_EMAIL],
          reply_to: email,
          subject: `[CivicTech Journal · ${topic}] Message from ${name}`,
          text: `Name: ${name}\nEmail: ${email}\nTopic: ${topic}\n\n${message}`,
        }),
      });
    } catch {
      // Best-effort email notification; D1 record is saved
    }
  }

  return json({ ok: true }, 201);
}
