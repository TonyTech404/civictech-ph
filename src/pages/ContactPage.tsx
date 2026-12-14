import { Turnstile } from '../components/Turnstile';
import { useState, type FormEvent } from 'react';
import { Footer } from '../components/Footer';
import { SiteHeader } from '../components/SiteHeader';
import type { CategorySlug } from '../data/articles';
import type { Lang } from '../data/i18n';
import type { InfoPageSlug } from '../data/infoPages';

const ACCENT = '#0A44BD';

interface ContactPageProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  onBackHome: () => void;
  onOpenCivicTools: () => void;
  onOpenSubmit: (hash?: string) => void;
  onOpenCategory: (slug: CategorySlug) => void;
  onOpenInfo: (slug: InfoPageSlug) => void;
}

export function ContactPage({
  lang,
  onLangChange,
  onBackHome,
  onOpenCivicTools,
  onOpenSubmit,
  onOpenCategory,
  onOpenInfo,
}: ContactPageProps) {
  const isEn = lang === 'en';
  const [turnstileToken, setTurnstileToken] = useState('');
  const [verificationReset, setVerificationReset] = useState(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('News Tip');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, topic, message, turnstileToken }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || (isEn ? 'Could not send message.' : 'Hindi maipadala ang mensahe.'));
        return;
      }
      setSent(true);
      setName('');
      setEmail('');
      setMessage('');
    } catch {
      setError(isEn ? 'Network error sending message.' : 'May error sa pagpapadala.');
    } finally {
      setSending(false);
      setVerificationReset(value => value + 1);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'var(--font-sans)',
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
          width: '100%',
          maxWidth: 1380,
          margin: '0 auto',
          padding: '40px 24px 72px',
          flex: '1 0 auto',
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
            {isEn ? 'Newsroom & Tip Line' : 'Patnugutan at Tip Line'}
          </p>
          <h1
            className="newsletter-page-title"
            style={{
              margin: 0,
              fontFamily: 'var(--font-sans)',
              fontSize: 35,
              fontWeight: 600,
              lineHeight: 1.1,
            }}
          >
            {isEn ? 'Contact CivicTech Journal' : 'Makipag-ugnayan sa CivicTech Journal'}
          </h1>
          <p style={{ margin: '12px auto 0', maxWidth: 720, fontSize: 16, lineHeight: 1.55, color: '#444' }}>
            {isEn
              ? 'Send a story tip, request a correction, suggest a civic tech project, or connect directly with the BetterGov.ph community.'
              : 'Magpadala ng tip sa balita, humiling ng pagwawasto, magmungkahi ng proyektong civic tech, o makipag-ugnayan sa komunidad ng BetterGov.ph.'}
          </p>
        </div>

        <div className="newsletter-page-grid" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'stretch' }}>
          <div style={{ flex: '1.35 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            {sent ? (
              <div
                role="status"
                style={{
                  padding: 24,
                  background: '#F4F6FA',
                  border: '1px solid #D9E2F2',
                  borderLeft: `4px solid ${ACCENT}`,
                }}
              >
                <h2 style={{ margin: '0 0 8px', fontFamily: 'var(--font-sans)', fontSize: 21 }}>
                  {isEn ? 'Message received' : 'Natanggap ang mensahe'}
                </h2>
                <p style={{ margin: '0 0 16px', fontSize: 15, lineHeight: 1.55, color: '#333' }}>
                  {isEn
                    ? 'Thank you for reaching out. Our editorial team will review your message shortly.'
                    : 'Salamat sa pakikipag-ugnayan. Susuriin ng aming patnugutan ang iyong mensahe.'}
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  style={{
                    minHeight: 40,
                    padding: '0 18px',
                    border: '1px solid #111',
                    background: '#fff',
                    color: '#111',
                    fontFamily: 'inherit',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {isEn ? 'Send another message' : 'Magpadala ng isa pang mensahe'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 16 }}>
                  <div>
                    <label htmlFor="contact-name" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                      {isEn ? 'Your Name *' : 'Pangalan *'}
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      style={{ width: '100%', padding: '10px 12px', border: '1px solid #D4D4D4', fontFamily: 'inherit', fontSize: 14, boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                      {isEn ? 'Email Address *' : 'Email Address *'}
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      style={{ width: '100%', padding: '10px 12px', border: '1px solid #D4D4D4', fontFamily: 'inherit', fontSize: 14, boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-topic" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                    {isEn ? 'Topic' : 'Paksa'}
                  </label>
                  <select
                    id="contact-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #D4D4D4', background: '#fff', fontFamily: 'inherit', fontSize: 14, boxSizing: 'border-box' }}
                  >
                    <option value="News Tip">{isEn ? 'News Tip / Story Pitch' : 'Tip sa Balita'}</option>
                    <option value="Directory / CSO">{isEn ? 'Directory / CSO Update' : 'Update sa Direktoryo / CSO'}</option>
                    <option value="Corrections">{isEn ? 'Correction Request' : 'Hiling na Pagwawasto'}</option>
                    <option value="General Inquiry">{isEn ? 'General Inquiry / Partnership' : 'Pangkalahatang Tanong'}</option>
                  </select>
                </div>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <label htmlFor="contact-message" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                    {isEn ? 'Message *' : 'Mensahe *'}
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    rows={6}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={isEn ? 'Share details, links, or questions…' : 'Ilagay ang detalye o katanungan…'}
                    style={{ width: '100%', flex: 1, minHeight: 160, padding: '10px 12px', border: '1px solid #D4D4D4', fontFamily: 'inherit', fontSize: 14, resize: 'vertical', boxSizing: 'border-box' }}
                  />
                </div>

                {error && (
                  <p role="alert" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#991B1B' }}>
                    {error}
                  </p>
                )}

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  <button
                    type="submit"
                    disabled={sending || !turnstileToken}
                    style={{
                      minHeight: 44,
                      padding: '0 28px',
                      border: 'none',
                      background: ACCENT,
                      color: '#fff',
                      fontFamily: 'inherit',
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: sending ? 'wait' : 'pointer',
                      opacity: sending ? 0.7 : 1,
                    }}
                  >
                    {sending
                      ? isEn
                        ? 'Sending…'
                        : 'Ipinapadala…'
                      : isEn
                        ? 'Send message'
                        : 'Ipadala ang mensahe'}
                  </button>
                  <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
                    <Turnstile action="contact" onToken={setTurnstileToken} resetKey={verificationReset} />
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Community & Direct Channels */}
          <aside
            aria-labelledby="contact-channels-heading"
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
              {isEn ? 'Community Channels' : 'Mga Komunidad'}
            </p>
            <h2
              id="contact-channels-heading"
              style={{
                margin: 0,
                fontFamily: 'var(--font-sans)',
                fontSize: 25,
                fontWeight: 600,
                lineHeight: 1.15,
              }}
            >
              {isEn ? 'Join the BetterGov.ph Network' : 'Sumali sa BetterGov.ph Network'}
            </h2>
            <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: '#444' }}>
              {isEn
                ? 'Connect with civic tech builders, researchers, and volunteers across our official channels.'
                : 'Makipag-ugnayan sa mga builder, mananaliksik, at boluntaryo sa aming mga opisyal na channel.'}
            </p>

            <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column' }}>
              {[
                {
                  label: isEn ? 'Facebook Page' : 'Facebook Page',
                  desc: isEn ? 'Official dispatches & announcements' : 'Mga opisyal na balita at anunsyo',
                  href: 'https://web.facebook.com/bettergovph',
                },
                {
                  label: isEn ? 'Facebook Group' : 'Facebook Group',
                  desc: isEn ? 'Community discussions & volunteer calls' : 'Diskusyon ng komunidad at volunteer calls',
                  href: 'https://web.facebook.com/groups/bettergovph',
                },
                {
                  label: 'Discord',
                  desc: isEn ? 'Collaborate with devs, designers & researchers' : 'Makipagtulungan sa mga dev at mananaliksik',
                  href: 'https://discord.gg/bettergovph',
                },
                {
                  label: 'Messenger',
                  desc: isEn ? 'Join our broadcast channel for updates' : 'Sumali sa broadcast channel para sa updates',
                  href: 'https://m.me/ch/T9BIBxaAXbA0z6CT/',
                },
              ].map((item, idx, arr) => (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="story-card"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '14px 0',
                    borderBottom: idx === arr.length - 1 ? 'none' : '1px solid #DDE3EE',
                  }}
                >
                  <div>
                    <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: '#111' }}>
                      {item.label}
                    </span>
                    <span style={{ display: 'block', fontSize: 13, color: '#555', marginTop: 2 }}>
                      {item.desc}
                    </span>
                  </div>
                  <span style={{ flex: 'none', fontSize: 13, fontWeight: 600, color: ACCENT }}>
                    {isEn ? 'Open →' : 'Buksan →'}
                  </span>
                </a>
              ))}
            </div>

            <div style={{ marginTop: 'auto', paddingTop: 18, borderTop: '1px solid #DDE3EE' }}>
              <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: '#555' }}>
                {isEn
                  ? 'All submissions sent via the form are reviewed directly by our volunteer editorial desk.'
                  : 'Ang lahat ng mensaheng ipinadala sa form ay direktang sinusuri ng aming patnugutan.'}
              </p>
            </div>
          </aside>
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
