import { sha256Hex } from '../../_lib/apiKeys';
import { page } from './unsubscribe';
interface Context { request: Request; env: { DB?: D1Database } }

const unavailable = () => page({
  status: 503,
  title: 'Try again later',
  kicker: 'Newsletter',
  heading: 'We couldn’t process this right now.',
  headingFil: 'Hindi namin ito maproseso sa ngayon.',
  body: `<div class="copy">
      <p>Confirming subscriptions is temporarily unavailable. Please try the link again later.</p>
      <p lang="fil">Pansamantalang hindi available ang pagkumpirma ng subscription. Pakisubukang muli ang link mamaya.</p>
    </div>`,
});

const invalid = () => page({
  status: 400,
  title: 'Invalid link',
  kicker: 'Newsletter',
  heading: 'This confirmation link isn’t valid.',
  headingFil: 'Hindi valid ang confirmation link na ito.',
  body: `<div class="copy">
      <p>It may have expired or already been used. Confirmation links last 24 hours. Request a new one from the <a href="/newsletter">newsletter page</a>.</p>
      <p lang="fil">Maaaring nag-expire na ito o nagamit na. Tumatagal lamang nang 24 oras ang link. Humiling ng bago sa <a href="/newsletter">pahina ng newsletter</a>.</p>
    </div>`,
});

/** `token` must already match /^[a-f0-9]{64}$/, so it is safe to embed. */
const confirmForm = (token: string) => page({
  status: 200,
  title: 'Confirm your subscription',
  kicker: 'Newsletter',
  heading: 'Confirm your subscription',
  headingFil: 'Kumpirmahin ang iyong subscription',
  body: `<div class="copy">
      <p>Confirm that you want to receive The CivicTech Journal Weekly by email. You can unsubscribe at any time.</p>
      <p lang="fil">Kumpirmahin na gusto mong matanggap ang The CivicTech Journal Weekly sa email. Maaari kang mag-unsubscribe anumang oras.</p>
    </div>
    <form method="post"><input type="hidden" name="token" value="${token}">
      <button type="submit">Confirm subscription<span class="alt" lang="fil">Kumpirmahin ang subscription</span></button>
    </form>
    <div class="links">
      <p>Didn’t ask to subscribe? Close this page and you won’t be added.</p>
      <p lang="fil">Hindi ka nag-subscribe? Isara ang pahinang ito at hindi ka idadagdag.</p>
    </div>`,
});

const confirmed = () => page({
  status: 200,
  title: 'Subscription confirmed',
  kicker: 'Newsletter',
  heading: 'You’re subscribed.',
  headingFil: 'Naka-subscribe ka na.',
  body: `<div class="copy">
      <p>Thanks for subscribing to The CivicTech Journal Weekly. You can manage or stop it from your <a href="/profile">Account Profile</a> or from any issue.</p>
      <p lang="fil">Salamat sa pag-subscribe sa The CivicTech Journal Weekly. Mapapamahalaan o maihihinto mo ito sa iyong <a href="/profile">Account Profile</a> o mula sa anumang isyu.</p>
    </div>
    <div class="links">
      <p><a href="/">Read the latest stories on CivicTech Journal</a></p>
      <p lang="fil"><a href="/">Basahin ang mga pinakabagong ulat sa CivicTech Journal</a></p>
    </div>`,
});

export async function onRequestGet({ request, env }: Context) {
  const token = new URL(request.url).searchParams.get('token') || '';
  if (!env.DB) return unavailable();
  if (!/^[a-f0-9]{64}$/.test(token)) return invalid();
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare('SELECT 1 FROM newsletter_confirmations WHERE token_hash=? AND expires_at>?')
    .bind(hash, Math.floor(Date.now() / 1000)).first();
  if (!row) return invalid();
  // A GET never subscribes: mail scanners can safely prefetch this page.
  return confirmForm(token);
}
export async function onRequestPost({ request, env }: Context) {
  if (!env.DB) return unavailable();
  const token = new URL(request.url).searchParams.get('token') || String((await request.formData()).get('token') || '');
  if (!/^[a-f0-9]{64}$/.test(token)) return invalid();
  const hash = await sha256Hex(token);
  const result = await env.DB.batch([
    env.DB.prepare(`INSERT INTO newsletter_subscribers (email, lang, status)
      SELECT email, lang, 'active' FROM newsletter_confirmations WHERE token_hash=? AND expires_at>?
      ON CONFLICT(email) DO UPDATE SET lang=excluded.lang, status='active', updated_at=datetime('now')`)
      .bind(hash, Math.floor(Date.now() / 1000)),
    env.DB.prepare('DELETE FROM newsletter_confirmations WHERE token_hash=?').bind(hash),
  ]);
  return result[0].meta.changes ? confirmed() : invalid();
}
