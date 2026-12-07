import { Turnstile } from '../components/Turnstile';
import { useUser } from '@clerk/react';
import { useState, type FormEvent } from 'react';
import { Footer } from '../components/Footer';
import { SiteHeader } from '../components/SiteHeader';
import type { CategorySlug } from '../data/articles';
import { TRANSLATIONS, type Lang } from '../data/i18n';
import type { InfoPageSlug } from '../data/infoPages';

const ACCENT = '#0A44BD';
const HAS_CLERK = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

interface NewsletterPageProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  onBackHome: () => void;
  onOpenCivicTools: () => void;
  onOpenSubmit: (hash?: string) => void;
  onOpenCategory: (slug: CategorySlug) => void;
  onOpenInfo: (slug: InfoPageSlug) => void;
}

function NewsletterSignupCard({ lang, firstName }: { lang: Lang; firstName?: string }) {
  const t = TRANSLATIONS[lang];
  const isEn = lang === 'en';
  const [turnstileToken, setTurnstileToken] = useState('');
  const [verificationReset, setVerificationReset] = useState(0);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribedEmail, setSubscribedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = email.trim();
    if (!clean) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean, lang, turnstileToken, firstName: firstName || undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || (isEn ? 'Could not submit. Please try again.' : 'Hindi naisumite. Pakisubukang muli.'));
        return;
      }
      setSubscribedEmail(clean);
    } catch {
      setError(isEn ? 'Network error. Please try again.' : 'May error sa koneksyon. Pakisubukang muli.');
    } finally {
      setSubmitting(false);
      setVerificationReset(value => value + 1);
    }
  };

  return (
    <aside
      aria-labelledby="newsletter-signup-heading"
      className="newsletter-page-aside"
      style={{
        flex: '1 1 300px',
        minWidth: 0,
        background: '#F4F6FA',
        border: '1px solid #DDE3EE',
        borderTop: `3px solid ${ACCENT}`,
        padding: '28px 26px',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <p
        style={{
          margin: '0 0 8px',
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: ACCENT,
        }}
      >
        {isEn ? 'Free Weekly Dispatch' : 'Libreng Lingguhang Balita'}
      </p>
      <h2
        id="newsletter-signup-heading"
        style={{
          margin: 0,
          fontFamily: 'var(--font-sans)',
          fontSize: 30,
          fontWeight: 600,
          lineHeight: 1.15,
        }}
      >
        {t.home.nlTitle}
      </h2>
      <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.55, color: '#444' }}>
        {t.home.nlDesc}
      </p>

      {subscribedEmail ? (
        <div
          role="status"
          style={{
            marginTop: 20,
            padding: '14px 16px',
            background: '#fff',
            borderLeft: `3px solid ${ACCENT}`,
            fontSize: 14,
            lineHeight: 1.5,
            color: '#1A1A1A',
          }}
        >
          <p style={{ margin: 0, fontWeight: 600 }}>
            {isEn
              ? `Check your inbox (${subscribedEmail}).`
              : `Tingnan ang iyong inbox (${subscribedEmail}).`}
          </p>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#555' }}>
            {isEn
              ? 'If confirmation is needed, follow the link in your email to finish subscribing.'
              : 'Kung kailangan ng kumpirmasyon, sundan ang link sa iyong email upang makumpleto ang subscription.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSubscribedEmail(null);
              setEmail('');
            }}
            style={{
              marginTop: 10,
              border: 'none',
              background: 'transparent',
              padding: 0,
              color: ACCENT,
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            {isEn ? 'Subscribe another email' : 'Mag-subscribe ng ibang email'}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label
            htmlFor="newsletter-page-email"
            style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#333' }}
          >
            {isEn ? 'Email address' : 'Email address'}
          </label>
          <input
            id="newsletter-page-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t.home.nlPlaceholder}
            style={{
              width: '100%',
              minHeight: 46,
              padding: '0 14px',
              border: '1px solid #111',
              background: '#fff',
              fontFamily: 'inherit',
              fontSize: 15,
              boxSizing: 'border-box',
            }}
          />
          <Turnstile action="newsletter" onToken={setTurnstileToken} resetKey={verificationReset} />
          <button
            type="submit"
            disabled={submitting || !turnstileToken}
            style={{
              width: '100%',
              minHeight: 46,
              border: 'none',
              background: ACCENT,
              color: '#fff',
              fontFamily: 'inherit',
              fontSize: 15,
              fontWeight: 600,
              cursor: submitting ? 'wait' : 'pointer',
              opacity: submitting ? 0.75 : 1,
            }}
          >
            {submitting ? (isEn ? 'Subscribing…' : 'Sine-save…') : t.home.nlSignUp}
          </button>
          {error && (
            <p role="alert" style={{ margin: 0, fontSize: 13, color: '#C62828' }}>
              {error}
            </p>
          )}
        </form>
      )}

      <div style={{ marginTop: 'auto', paddingTop: 24, borderTop: '1px solid #DDE3EE' }}>
        <p
          style={{
            margin: '0 0 10px',
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: '#555',
          }}
        >
          {isEn ? 'What arrives every Friday' : 'Ano ang darating tuwing Biyernes'}
        </p>
        <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14, lineHeight: 1.5, color: '#333' }}>
          <li>
            {isEn
              ? 'Open data releases, budget analyses, and procurement trackers'
              : 'Mga bagong open data, pagsusuri sa badyet, at procurement tracker'}
          </li>
          <li>
            {isEn
              ? 'Dispatches on Philippine digital government & public services'
              : 'Mga ulat tungkol sa digital na pamahalaan at serbisyong publiko'}
          </li>
          <li>
            {isEn
              ? 'Community spotlights, civic tech tools, fellowships, and events'
              : 'Mga tampok na builder, civic tech tool, fellowship, at event'}
          </li>
        </ul>
      </div>
    </aside>
  );
}

function NewsletterSignupWithClerk({ lang }: { lang: Lang }) {
  const { user } = useUser();
  return <NewsletterSignupCard lang={lang} firstName={user?.firstName || undefined} />;
}

export function NewsletterPage({
  lang,
  onLangChange,
  onBackHome,
  onOpenCivicTools,
  onOpenSubmit,
  onOpenCategory,
  onOpenInfo,
}: NewsletterPageProps) {
  const isEn = lang === 'en';

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'Inter, system-ui, sans-serif',
        color: '#111',
        background: '#fff',
      }}
    >
      <SiteHeader
        lang={lang}
        onLangChange={onLangChange}
        onBackHome={onBackHome}
        onOpenCategory={onOpenCategory}
        onOpenCivicTools={onOpenCivicTools}
      />

      <main
        id="main-content"
        className="newsletter-page-main"
        style={{
          flex: '1 0 auto',
          width: '100%',
          maxWidth: 1380,
          margin: '0 auto',
          padding: '40px 24px 72px',
          boxSizing: 'border-box',
        }}
      >
        <div className="category-desk-band" style={{ textAlign: 'center' }}>
          <p
            style={{
              margin: '0 0 8px',
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: ACCENT,
            }}
          >
            {isEn ? 'CivicTech Journal · By BetterGov.ph' : 'CivicTech Journal · Ng BetterGov.ph'}
          </p>
          <h1
            className="newsletter-page-title"
            style={{
              margin: 0,
              fontFamily: 'var(--font-sans)',
              fontSize: 40,
              fontWeight: 600,
              lineHeight: 1.12,
            }}
          >
            {isEn ? 'Newsletter & About CivicTech Journal' : 'Newsletter at Tungkol sa CivicTech Journal'}
          </h1>
          <p style={{ margin: '12px auto 0', maxWidth: 720, fontSize: 17, lineHeight: 1.55, color: '#444' }}>
            {isEn
              ? 'Independent reporting, open data briefings, and community updates from the BetterGov.ph volunteer newsroom—delivered free every Friday.'
              : 'Malayang pag-uulat, mga briefing sa open data, at balita mula sa boluntaryong newsroom ng BetterGov.ph—libre tuwing Biyernes.'}
          </p>
        </div>

        <div className="newsletter-page-grid" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'stretch' }}>
          {/* About, Mission & Vision */}
          <div style={{ flex: '1.35 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 28 }}>
            <section style={{ borderBottom: '1px solid #E5E5E5', paddingBottom: 24 }}>
              <h2
                style={{
                  margin: '0 0 10px',
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: ACCENT,
                }}
              >
                {isEn ? 'About CivicTech Journal' : 'Tungkol sa CivicTech Journal'}
              </h2>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.65, color: '#333' }}>
                {isEn
                  ? 'CivicTech Journal is an independent public-interest newsroom and open directory run by BetterGov.ph volunteers. We document how engineers, researchers, journalists, and civil society groups across the Philippines build digital tools that make government data and public services easier for everyone to use.'
                  : 'Ang CivicTech Journal ay isang malayang newsroom at bukas na direktoryo na pinapatakbo ng mga boluntaryo ng BetterGov.ph. Idinodokumento namin kung paano gumagawa ang mga engineer, mananaliksik, mamamahayag, at civil society group ng mga digital tool para gawing mas malinaw at madaling gamitin ang pampublikong datos at serbisyo.'}
              </p>
            </section>

            <section style={{ borderBottom: '1px solid #E5E5E5', paddingBottom: 24 }}>
              <h2
                style={{
                  margin: '0 0 10px',
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: ACCENT,
                }}
              >
                {isEn ? 'Our Mission' : 'Aming Misyon'}
              </h2>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.65, color: '#333' }}>
                {isEn
                  ? 'To make Philippine governance, public budgets, and digital public services transparent, understandable, and actionable—connecting citizens and builders with open datasets, practical field guides, and independent reporting.'
                  : 'Gawing malinaw, madaling maunawaan, at kapaki-pakinabang ang pamamahala, pampublikong badyet, at mga serbisyong digital sa Pilipinas—sa pamamagitan ng pag-uugnay ng mga mamamayan at builder sa open data, praktikal na gabay, at malayang pag-uulat.'}
              </p>
            </section>

            <section>
              <h2
                style={{
                  margin: '0 0 10px',
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: ACCENT,
                }}
              >
                {isEn ? 'Our Vision' : 'Aming Bisyon'}
              </h2>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.65, color: '#333' }}>
                {isEn
                  ? 'A Philippines where public institutions are open by default, government websites and services work reliably for every Filipino, and communities everywhere have the data and tools to participate in democracy.'
                  : 'Isang Pilipinas kung saan bukas ang mga pampublikong institusyon, maaasahan ang mga serbisyo at website ng gobyerno para sa bawat Pilipino, at may sapat na datos at kasangkapan ang bawat komunidad upang makilahok sa demokrasya.'}
              </p>
            </section>
          </div>

          {HAS_CLERK ? (
            <NewsletterSignupWithClerk lang={lang} />
          ) : (
            <NewsletterSignupCard lang={lang} />
          )}
        </div>
      </main>

      <Footer
        lang={lang}
        onBackHome={onBackHome}
        onOpenCivicTools={onOpenCivicTools}
        onOpenSubmit={onOpenSubmit}
        onOpenInfo={onOpenInfo}
      />
    </div>
  );
}
