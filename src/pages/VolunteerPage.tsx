import { useState, type FormEvent } from 'react';
import { Footer } from '../components/Footer';
import { FormHoneypot, useFormGuard } from '../components/FormHoneypot';
import { SiteHeader } from '../components/SiteHeader';
import type { CategorySlug } from '../data/articles';
import type { Lang } from '../data/i18n';
import type { InfoPageSlug } from '../data/infoPages';

const ACCENT = '#0A44BD';

const VOLUNTEER_ROLES = [
  { id: 'Reporter / Field Writer', en: 'Reporter / Field Writer', fil: 'Reporter / Field Writer' },
  { id: 'Data & Budget Analyst', en: 'Data & Budget Analyst', fil: 'Data & Budget Analyst' },
  { id: 'Explainer Writer', en: 'Explainer Writer', fil: 'Manunulat ng Explainer' },
  { id: 'Copyeditor / Reviewer', en: 'Copyeditor / Reviewer', fil: 'Copyeditor / Reviewer' },
  { id: 'Photo / Video Contributor', en: 'Photo / Video Contributor', fil: 'Photo / Video Contributor' },
];

interface VolunteerPageProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  onBackHome: () => void;
  onOpenCivicTools: () => void;
  onOpenSubmit: (hash?: string) => void;
  onOpenCategory: (slug: CategorySlug) => void;
  onOpenInfo: (slug: InfoPageSlug) => void;
}

export function VolunteerPage({
  lang,
  onLangChange,
  onBackHome,
  onOpenCivicTools,
  onOpenSubmit,
  onOpenCategory,
  onOpenInfo,
}: VolunteerPageProps) {
  const isEn = lang === 'en';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(VOLUNTEER_ROLES[0].id);
  const [location, setLocation] = useState('');
  const [availability, setAvailability] = useState('1–2 Articles per Month');
  const [background, setBackground] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { website, setWebsite, guardFields } = useFormGuard();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!role) {
      setError(
        isEn
          ? 'Please select a role you are interested in.'
          : 'Pumili ng role na interesado ka.'
      );
      return;
    }

    setSending(true);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          roles: role,
          location,
          availability,
          background,
          ...guardFields(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(
          data.error ||
            (isEn ? 'Could not submit application.' : 'Hindi naipadala ang aplikasyon.')
        );
        return;
      }
      setSent(true);
      setName('');
      setEmail('');
      setLocation('');
      setBackground('');
      setRole(VOLUNTEER_ROLES[0].id);
    } catch {
      setError(
        isEn ? 'Network error submitting application.' : 'May error sa pagpapadala.'
      );
    } finally {
      setSending(false);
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
              fontWeight: 600,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: ACCENT,
            }}
          >
            {isEn ? 'Join the Newsroom' : 'Sumali sa Newsroom'}
          </p>
          <h1
            style={{
              margin: '0 0 12px',
              fontFamily: 'var(--font-sans)',
              fontSize: 'clamp(30px, 4vw, 44px)',
              lineHeight: 1.08,
              fontWeight: 600,
            }}
          >
            {isEn ? 'Volunteer as a Writer or Reporter' : 'Magboluntaryo Bilang Manunulat o Reporter'}
          </h1>
          <p
            style={{
              margin: '0 auto',
              maxWidth: 660,
              fontSize: 16,
              lineHeight: 1.55,
              color: '#555',
            }}
          >
            {isEn
              ? 'Help report on Philippine civic tech, open budgets, local governance, and public data with the BetterGov.ph volunteer newsroom.'
              : 'Tumulong mag-ulat tungkol sa civic tech, pambansang badyet, lokal na pamamahala, at bukas na datos kasama ang BetterGov.ph.'}
          </p>
        </div>

        <div
          className="contact-layout-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: 40,
            marginTop: 32,
            alignItems: sent ? 'stretch' : 'start',
          }}
        >
          <section
            aria-labelledby="volunteer-form-heading"
            style={sent ? { display: 'flex', flexDirection: 'column' } : undefined}
          >
            <h2
              id="volunteer-form-heading"
              style={{
                position: 'absolute',
                width: 1,
                height: 1,
                overflow: 'hidden',
                clip: 'rect(0, 0, 0, 0)',
              }}
            >
              {isEn ? 'Volunteer signup form' : 'Form ng pagboluntaryo'}
            </h2>

            {sent ? (
              <div
                style={{
                  flex: 1,
                  padding: '28px 26px',
                  border: '1px solid #C8D9F8',
                  borderTop: `2px solid ${ACCENT}`,
                  background: '#F4F7FC',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxSizing: 'border-box',
                }}
              >
                <div>
                  <p
                    style={{
                      margin: '0 0 8px',
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: ACCENT,
                    }}
                  >
                    {isEn ? 'Confirmation' : 'Kumpirmasyon'}
                  </p>
                  <p
                    style={{
                      margin: '0 0 12px',
                      fontFamily: 'var(--font-sans)',
                      fontSize: 22,
                      fontWeight: 600,
                      color: '#111',
                    }}
                  >
                    {isEn ? 'Application received' : 'Natanggap ang aplikasyon'}
                  </p>
                  <p style={{ margin: '0 0 24px', fontSize: 15, lineHeight: 1.6, color: '#444' }}>
                    {isEn
                      ? 'Thank you for volunteering with CivicTech Journal. Our editorial admins review signups regularly and will reach out via email.'
                      : 'Salamat sa pagboluntaryo sa CivicTech Journal. Susuriin ng aming editorial team ang iyong detalye at makikipag-ugnayan sa email.'}
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={onBackHome}
                    className="btn-press"
                    style={{
                      padding: '10px 18px',
                      border: 'none',
                      background: ACCENT,
                      color: '#fff',
                      fontFamily: 'inherit',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {isEn ? 'Back to Home' : 'Bumalik sa Home'}
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
              >
                <FormHoneypot id="volunteer-website" value={website} onChange={setWebsite} />
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 16,
                  }}
                >
                  <div>
                    <label
                      htmlFor="volunteer-name"
                      style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}
                    >
                      {isEn ? 'Full Name *' : 'Buong Pangalan *'}
                    </label>
                    <input
                      id="volunteer-name"
                      type="text"
                      required
                      maxLength={120}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isEn ? 'Juan Dela Cruz' : 'Juan Dela Cruz'}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        minHeight: 42,
                        padding: '0 12px',
                        border: '1px solid #DADADA',
                        fontFamily: 'inherit',
                        fontSize: 15,
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="volunteer-email"
                      style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}
                    >
                      {isEn ? 'Email Address *' : 'Email Address *'}
                    </label>
                    <input
                      id="volunteer-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        minHeight: 42,
                        padding: '0 12px',
                        border: '1px solid #DADADA',
                        fontFamily: 'inherit',
                        fontSize: 15,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="volunteer-role"
                    style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}
                  >
                    {isEn ? 'Role Interested In *' : 'Papel na Interesado Ka *'}
                  </label>
                  <select
                    id="volunteer-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      minHeight: 42,
                      padding: '0 12px',
                      border: '1px solid #DADADA',
                      background: '#fff',
                      fontFamily: 'inherit',
                      fontSize: 15,
                    }}
                  >
                    {VOLUNTEER_ROLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {isEn ? r.en : r.fil}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 16,
                  }}
                >
                  <div>
                    <label
                      htmlFor="volunteer-location"
                      style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}
                    >
                      {isEn ? 'City / Province' : 'Lungsod / Lalawigan'}
                    </label>
                    <input
                      id="volunteer-location"
                      type="text"
                      maxLength={120}
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder={isEn ? 'e.g., Quezon City, Baguio, Cebu' : 'hal. Quezon City, Baguio, Cebu'}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        minHeight: 42,
                        padding: '0 12px',
                        border: '1px solid #DADADA',
                        fontFamily: 'inherit',
                        fontSize: 15,
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="volunteer-availability"
                      style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}
                    >
                      {isEn ? 'Availability' : 'Oras na Maaaring Ilan'}
                    </label>
                    <select
                      id="volunteer-availability"
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value)}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        minHeight: 42,
                        padding: '0 12px',
                        border: '1px solid #DADADA',
                        background: '#fff',
                        fontFamily: 'inherit',
                        fontSize: 15,
                      }}
                    >
                      <option value="1–2 Articles per Month">
                        {isEn ? '1–2 Articles per Month' : '1–2 Artikulo Bawat Buwan'}
                      </option>
                      <option value="Weekly Contributor">
                        {isEn ? 'Weekly Contributor' : 'Lingguhang Kontribyutor'}
                      </option>
                      <option value="Event / Breaking Coverage">
                        {isEn ? 'Event / Breaking Coverage' : 'Kaganapan / Breaking Coverage'}
                      </option>
                      <option value="Flexible / Occasional">
                        {isEn ? 'Flexible / Occasional' : 'Flexible / Paminsan-minsan'}
                      </option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="volunteer-background"
                    style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}
                  >
                    {isEn
                      ? 'Background & Topics You Want to Cover *'
                      : 'Karanasan at Mga Paksang Nais Isulat *'}
                  </label>
                  <textarea
                    id="volunteer-background"
                    required
                    rows={6}
                    maxLength={4000}
                    value={background}
                    onChange={(e) => setBackground(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Tell us briefly about your writing, research, journalism, or civic-tech background, and the beats or local issues you care about…'
                        : 'Ibahagi nang maikli ang iyong karanasan sa pagsulat, pananaliksik, o civic tech, at ang mga paksang nais mong tutukan…'
                    }
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '10px 12px',
                      border: '1px solid #DADADA',
                      fontFamily: 'inherit',
                      fontSize: 15,
                      lineHeight: 1.55,
                      resize: 'vertical',
                    }}
                  />
                </div>

                {error && (
                  <p role="alert" style={{ margin: 0, fontSize: 13, color: '#B42318', fontWeight: 600 }}>
                    {error}
                  </p>
                )}

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 14,
                    marginTop: 4,
                  }}
                >
                  <button
                    type="submit"
                    disabled={sending}
                    className="btn-press"
                    style={{
                      minHeight: 44,
                      padding: '0 24px',
                      border: 'none',
                      background: sending ? '#6B8FD6' : ACCENT,
                      color: '#fff',
                      fontFamily: 'inherit',
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: sending ? 'wait' : 'pointer',
                    }}
                  >
                    {sending
                      ? isEn
                        ? 'Submitting…'
                        : 'Ipinapadala…'
                      : isEn
                        ? 'Submit application'
                        : 'Isumite ang aplikasyon'}
                  </button>
                </div>
              </form>
            )}
          </section>

          <aside
            className={sent ? 'volunteer-desk-card volunteer-desk-card--sent' : 'volunteer-desk-card'}
            aria-label={isEn ? 'How volunteering works' : 'Paano gumagana ang pagboluntaryo'}
            style={{
              padding: '24px 26px',
              background: '#FAFAFA',
              border: '1px solid #E5E5E5',
              borderTop: `2px solid ${ACCENT}`,
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
            <p
              style={{
                margin: '0 0 8px',
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: ACCENT,
              }}
            >
              {isEn ? 'Volunteer Desk' : 'Volunteer Desk'}
            </p>
            <h2
              style={{
                margin: '0 0 10px',
                fontFamily: 'var(--font-sans)',
                fontSize: 22,
                fontWeight: 600,
              }}
            >
              {isEn ? 'What You Will Work On' : 'Ano ang Iyong Gagawin'}
            </h2>
            <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.6, color: '#555' }}>
              {isEn
                ? 'CivicTech Journal is an independent, volunteer-driven publication of BetterGov.ph. Contributors collaborate with editors, researchers, and data volunteers across the Philippines.'
                : 'Ang CivicTech Journal ay isang malayang publikasyon na pinapatakbo ng mga boluntaryo ng BetterGov.ph.'}
            </p>

            <ul
              style={{
                margin: 0,
                padding: '0 0 0 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                fontSize: 14,
                lineHeight: 1.55,
                color: '#222',
              }}
            >
              <li>
                {isEn
                  ? 'Turn public datasets, budget bills, and LGU portals into clear, verifiable explainers.'
                  : 'Gawing malinaw na explainer ang mga pampublikong datos, budget bill, at LGU portal.'}
              </li>
              <li>
                {isEn
                  ? 'Cover civic-tech builders, open-data coalitions, and public-sector digital reforms.'
                  : 'Iulat ang mga civic-tech builder, open-data coalition, at reporma sa serbisyong pampubliko.'}
              </li>
              <li>
                {isEn
                  ? 'Work under strict non-partisan, source-backed editorial standards with full byline credit.'
                  : 'Sumunod sa mahigpit at walang kinikilingang pamantayang editoryal na may buong byline.'}
              </li>
            </ul>
            </div>

            <p style={{ margin: '20px 0 0', fontSize: 13, lineHeight: 1.5, color: '#666' }}>
              {isEn
                ? 'All signups are reviewed by CivicTech Journal admins before onboarding.'
                : 'Lahat ng aplikasyon ay sinusuri ng mga admin ng CivicTech Journal bago ang onboarding.'}
            </p>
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
