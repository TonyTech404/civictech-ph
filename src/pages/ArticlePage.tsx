import { useUser } from '@clerk/react';
import { useEffect, useState, type MouseEvent } from 'react';
import { Footer } from '../components/Footer';
import { NewsletterBand } from '../components/NewsletterBand';
import { extractHeadings, RichBody } from '../components/RichBody';
import { SiteHeader } from '../components/SiteHeader';
import { slugifyAuthor } from './AuthorPage';
import {
  ARTICLES,
  type CategorySlug,
} from '../data/articles';
import { handleVideoThumbError, parseVideoEmbed, resolveArticleImage } from '../data/videoEmbed';
import {
  mapD1RowToArticle,
  readCachedD1Articles,
  writeCachedD1Articles,
  type CachedArticleItem,
  type D1ApiArticle,
} from '../data/articlesCache';
import { TRANSLATIONS, type Lang } from '../data/i18n';
import type { InfoPageSlug } from '../data/infoPages';

const ACCENT = '#0A44BD';
const HAS_CLERK = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

function AdminArticleEditButton({ slug, lang }: { slug: string; lang: Lang }) {
  const { user } = useUser();
  const role = String(
    (user?.publicMetadata as { role?: string } | undefined)?.role || ''
  ).toLowerCase();
  if (role !== 'admin') return null;

  const target = `/write?edit=${encodeURIComponent(slug)}`;
  return (
    <a
      href={target}
      className="btn-press"
      onClick={(e) => {
        e.preventDefault();
        window.history.pushState(null, '', target);
        window.dispatchEvent(new PopStateEvent('popstate'));
        window.scrollTo({ top: 0 });
      }}
      style={{
        height: 34,
        padding: '0 12px',
        border: `1px solid ${ACCENT}`,
        background: '#F4F6FA',
        color: ACCENT,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        fontSize: 12,
        fontWeight: 600,
        whiteSpace: 'nowrap',
      }}
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
      <span>{lang === 'en' ? 'Edit article' : 'I-edit'}</span>
    </a>
  );
}

interface ArticlePageProps {
  articleSlug: string;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  onBackHome: () => void;
  onOpenCivicTools: () => void;
  onOpenSubmit: (hash?: string) => void;
  onOpenCategory: (slug: CategorySlug) => void;
  onOpenArticle: (slug: string) => void;
  onOpenInfo: (slug: InfoPageSlug) => void;
}

export function ArticlePage({
  articleSlug,
  lang,
  onLangChange,
  onBackHome,
  onOpenCivicTools,
  onOpenSubmit,
  onOpenCategory,
  onOpenArticle,
  onOpenInfo,
}: ArticlePageProps) {
  const t = TRANSLATIONS[lang];
  const staticArticle = ARTICLES.find((a) => a.slug === articleSlug) ?? null;
  const [d1Article, setD1Article] = useState<CachedArticleItem | null>(
    () => readCachedD1Articles()?.find((a) => a.slug === articleSlug) ?? null
  );
  const [d1List, setD1List] = useState<CachedArticleItem[]>(() => readCachedD1Articles() ?? []);
  const [loading, setLoading] = useState<boolean>(() => !staticArticle && !d1Article);
  const [readProgress, setReadProgress] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let ignore = false;
    fetch('/api/articles')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; articles?: D1ApiArticle[] } | null) => {
        if (ignore || !Array.isArray(data?.articles)) return;
        const mapped = data.articles.map(mapD1RowToArticle);
        setD1List(mapped);
        writeCachedD1Articles(mapped);
      })
      .catch(() => {
        // ignore in local Vite dev
      });
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    const cached = readCachedD1Articles()?.find((a) => a.slug === articleSlug) ?? null;
    setD1Article(cached);
    setLoading(!staticArticle && !cached);

    fetch(`/api/articles?slug=${encodeURIComponent(articleSlug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; article?: D1ApiArticle | null } | null) => {
        if (ignore) return;
        const a = data?.article;
        if (a) {
          setD1Article(mapD1RowToArticle(a));
        }
      })
      .catch(() => {
        // ignore in local Vite dev
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [articleSlug, staticArticle]);

  const matchedD1 = d1Article?.slug === articleSlug ? d1Article : null;
  const article: CachedArticleItem | null = matchedD1 ?? staticArticle;

  useEffect(() => {
    if (d1Article) {
      document.title = `${d1Article.title[lang]} — Civic Tech`;
    }
  }, [d1Article, lang]);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop;
      const total = doc.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setReadProgress(0);
        return;
      }
      setReadProgress(Math.min(100, Math.max(0, (scrollTop / total) * 100)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [articleSlug]);

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleShareFb = () => {
    const url = encodeURIComponent(window.location.href);
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${url}`, '_blank', 'noopener,noreferrer');
  };

  const handleShareX = () => {
    const url = encodeURIComponent(window.location.href);
    const text = encodeURIComponent(article?.title[lang] ?? '');
    window.open(`https://twitter.com/intent/tweet?url=${url}&text=${text}`, '_blank', 'noopener,noreferrer');
  };

  if (!article) {
    return (
      <div style={{ fontFamily: 'Inter, system-ui, sans-serif', color: '#111', background: '#fff' }}>
        <SiteHeader
          lang={lang}
          onLangChange={onLangChange}
          onBackHome={onBackHome}
          onOpenCategory={onOpenCategory}
          onOpenCivicTools={onOpenCivicTools}
        />
        <main id="main-content" style={{ maxWidth: 740, margin: '48px auto 72px', padding: '0 20px', minHeight: '50vh' }}>
          {loading ? (
            <div aria-busy="true" aria-label="Loading article">
              <div style={{ height: 14, width: 120, background: '#F4F6FA', marginBottom: 16 }} />
              <div style={{ height: 38, width: '90%', background: '#F4F6FA', marginBottom: 12 }} />
              <div style={{ height: 38, width: '65%', background: '#F4F6FA', marginBottom: 20 }} />
              <div style={{ height: 20, width: '80%', background: '#F4F6FA', marginBottom: 28 }} />
              <div style={{ width: '100%', aspectRatio: '16 / 9', background: '#F4F6FA', marginBottom: 28 }} />
              <div style={{ height: 16, width: '100%', background: '#F4F6FA', marginBottom: 10 }} />
              <div style={{ height: 16, width: '94%', background: '#F4F6FA', marginBottom: 10 }} />
              <div style={{ height: 16, width: '82%', background: '#F4F6FA' }} />
            </div>
          ) : (
            <div style={{ padding: '40px 0', textAlign: 'center' }}>
              <h1
                style={{
                  fontFamily: 'var(--font-sans)',
                  fontSize: 32,
                  fontWeight: 600,
                  margin: '0 0 12px',
                }}
              >
                {lang === 'en' ? 'Article not found' : 'Hindi nahanap ang artikulo'}
              </h1>
              <p style={{ color: '#555', fontSize: 16, margin: '0 0 24px' }}>
                {lang === 'en'
                  ? 'This story may have been moved or removed.'
                  : 'Maaaring nailipat o nabura na ang artikulong ito.'}
              </p>
              <button
                type="button"
                onClick={onBackHome}
                style={{
                  background: ACCENT,
                  color: '#fff',
                  border: 'none',
                  padding: '10px 20px',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {lang === 'en' ? 'Back to home' : 'Bumalik sa homepage'}
              </button>
            </div>
          )}
        </main>
        <NewsletterBand lang={lang} fullBleed />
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

  const isLead = false;
  const d1Slugs = new Set(d1List.map((a) => a.slug));
  const allPool: CachedArticleItem[] = [
    ...d1List,
    ...ARTICLES.filter((a) => !d1Slugs.has(a.slug)),
  ];
  const otherArticles = allPool.filter((a) => a.slug !== article.slug);
  const sameCategory = otherArticles.filter((a) => a.category === article.category);
  const diffCategory = otherArticles.filter((a) => a.category !== article.category);
  const relatedStories = [...sameCategory, ...diffCategory].slice(0, 3);
  const authorInitials = article.author[lang]
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const authorSlug = slugifyAuthor(article.author[lang]);
  const handleAuthorClick = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    window.history.pushState(null, '', `/author/${authorSlug}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0 });
  };

  const handleOpenCivicTools = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    onOpenCivicTools();
  };

  const handleArticleClick = (slug: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    onOpenArticle(slug);
  };

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', color: '#111', background: '#fff' }}>
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: `${readProgress}%`,
          height: 3,
          background: ACCENT,
          zIndex: 1050,
          transition: 'width 80ms linear',
          pointerEvents: 'none',
        }}
      />
      <SiteHeader
        lang={lang}
        onLangChange={onLangChange}
        onBackHome={onBackHome}
        onOpenCategory={onOpenCategory}
        onOpenCivicTools={onOpenCivicTools}
        activeCategory={article.category}
      />

      <main id="main-content">
      <article>
        {/* Centered header: text on a readable measure, 16:9 hero media full column width */}
        <header style={{ maxWidth: 1020, margin: '0 auto', padding: '36px 24px 0' }}>
          <p
            className="article-measure"
            style={{
              margin: '0 0 14px',
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: ACCENT,
            }}
          >
            {article.kicker[lang]}
          </p>
          <h1
            className="article-title article-measure"
            style={{
              margin: 0,
              fontFamily: 'var(--font-sans)',
              fontWeight: 650,
              fontSize: 46,
              lineHeight: 1.1,
              color: '#111',
            }}
          >
            {article.title[lang]}
          </h1>

          {/* Byline + Date + Share */}
          <div
            className="article-measure"
            style={{
              margin: '22px 0 0',
              padding: '14px 0',
              borderTop: '1px solid #E5E5E5',
              borderBottom: '1px solid #E5E5E5',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px 20px',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px 12px',
                alignItems: 'center',
                fontSize: 14,
                color: '#555',
              }}
            >
              <span>
                {t.home.byWord}{' '}
                <a
                  href={`/author/${authorSlug}`}
                  onClick={handleAuthorClick}
                  style={{ color: ACCENT, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '3px' }}
                >
                  {article.author[lang]}
                </a>
              </span>
              <span aria-hidden="true">·</span>
              <span>{article.date[lang]}</span>
              <span aria-hidden="true">·</span>
              <span>{article.readTime[lang]}</span>
            </div>

            <div aria-label="Share" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {HAS_CLERK && <AdminArticleEditButton slug={article.slug} lang={lang} />}
              <button
                type="button"
                aria-label={t.article.shareFb}
                onClick={handleShareFb}
                style={{
                  width: 34,
                  height: 34,
                  border: '1px solid #DADADA',
                  background: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#111',
                }}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H15z" />
                </svg>
              </button>
              <button
                type="button"
                aria-label={t.article.shareX}
                onClick={handleShareX}
                style={{
                  width: 34,
                  height: 34,
                  border: '1px solid #DADADA',
                  background: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#111',
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M4 4l16 16M20 4L4 20" />
                </svg>
              </button>
              <button
                type="button"
                aria-label={t.article.shareCopy}
                onClick={handleCopyLink}
                title={copied ? (lang === 'en' ? 'Link copied' : 'Nakopya ang link') : t.article.shareCopy}
                style={{
                  width: 34,
                  height: 34,
                  border: `1px solid ${copied ? ACCENT : '#DADADA'}`,
                  background: copied ? '#F4F6FA' : '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: copied ? ACCENT : '#111',
                }}
              >
                {copied ? (
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    aria-hidden="true"
                  >
                    <path d="M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1" />
                    <path d="M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1" />
                  </svg>
                )}
              </button>
              {copied && (
                <span role="status" style={{ fontSize: 12, fontWeight: 600, color: ACCENT }}>
                  {lang === 'en' ? 'Copied' : 'Nakopya'}
                </span>
              )}
            </div>
          </div>

          {/* Bold sans-serif deck above hero */}
          <p
            className="article-deck article-measure"
            style={{
              margin: '22px 0 0',
              fontFamily: 'Inter, system-ui, sans-serif',
              fontSize: 18,
              fontWeight: 600,
              lineHeight: 1.5,
              color: '#111',
            }}
          >
            {article.deck[lang]}
          </p>

          {/* 16:9 Hero media (video embed or photo) */}
          <figure style={{ margin: '28px 0 0' }}>
            <div className="ph ph--photo" style={{ aspectRatio: '16 / 9', width: '100%' }}>
              {(() => {
                const video = parseVideoEmbed(article.photoUrl);
                if (video?.provider === 'direct') {
                  return (
                    <video
                      controls
                      playsInline
                      preload="metadata"
                      src={video.embedUrl}
                      style={{ width: '100%', height: '100%', display: 'block', background: '#000' }}
                    />
                  );
                }
                if (video) {
                  return (
                    <iframe
                      src={video.embedUrl}
                      title={article.title[lang]}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      style={{ width: '100%', height: '100%', border: 0, display: 'block' }}
                    />
                  );
                }
                return (
                  <img
                    src={resolveArticleImage(article.photoUrl, article.slug)}
                    alt={article.photoLabel[lang]}
                  />
                );
              })()}
            </div>
            {(isLead || article.photoLabel[lang]) && (
              <figcaption
                style={{
                  marginTop: 12,
                  paddingLeft: 12,
                  borderLeft: `2px solid ${ACCENT}`,
                  fontSize: 13,
                  fontStyle: 'italic',
                  lineHeight: 1.5,
                  color: '#555',
                }}
              >
                {isLead ? t.article.heroCaption : article.photoLabel[lang]}
              </figcaption>
            )}
          </figure>
        </header>

        {/* Reading column: ~72 characters per line for comfortable long-form reading */}
        <section style={{ maxWidth: 1020, margin: '0 auto', padding: '36px 24px 0' }}>
          <div
            className="body article-measure"
            style={{
              fontFamily: 'var(--font-sans)',
              fontSize: 19,
              lineHeight: 1.72,
              color: '#1A1A1A',
            }}
          >
            {(article.eventDate || article.eventLocation || article.eventUrl) && (
              <div
                style={{
                  margin: '0 0 28px',
                  padding: '18px 20px',
                  background: '#F4F6FA',
                  border: '1px solid #D9E2F2',
                  borderLeft: `4px solid ${ACCENT}`,
                  fontFamily: 'Inter, system-ui, sans-serif',
                }}
              >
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
                  {lang === 'en' ? 'Event Details' : 'Detalye ng Kaganapan'}
                </p>
                {article.eventDate && (
                  <p style={{ margin: '0 0 4px', fontSize: 14, color: '#111' }}>
                    <strong>{lang === 'en' ? 'When:' : 'Kailan:'}</strong> {article.eventDate}
                  </p>
                )}
                {article.eventLocation && (
                  <p style={{ margin: '0 0 10px', fontSize: 14, color: '#111' }}>
                    <strong>{lang === 'en' ? 'Where:' : 'Saan:'}</strong> {article.eventLocation}
                  </p>
                )}
                {article.eventUrl && /^https?:\/\//i.test(article.eventUrl.trim()) && (
                  <a
                    href={article.eventUrl.trim()}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'inline-block',
                      padding: '8px 16px',
                      background: ACCENT,
                      color: '#fff',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {lang === 'en' ? 'Register / RSVP →' : 'Magparehistro →'}
                  </a>
                )}
              </div>
            )}

            {(() => {
              const toc = extractHeadings(article.body[lang]);
              if (toc.length < 2) return null;
              return (
                <nav
                  aria-label={lang === 'en' ? 'In this story' : 'Sa artikulong ito'}
                  style={{
                    margin: '0 0 28px',
                    padding: '16px 20px',
                    background: '#FAFAFA',
                    border: '1px solid #E5E5E5',
                    fontFamily: 'Inter, system-ui, sans-serif',
                  }}
                >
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
                    {lang === 'en' ? 'In this story' : 'Sa artikulong ito'}
                  </p>
                  <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {toc.map((h) => (
                      <li key={h.id} style={{ fontSize: 14, lineHeight: 1.4 }}>
                        <a href={`#${h.id}`} style={{ color: '#111', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
                          {h.text}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              );
            })()}

            <RichBody blocks={article.body[lang]} dropCap />

            {article.quote && (
              <blockquote
                style={{
                  margin: '40px 0',
                  padding: '28px 0',
                  borderTop: '2px solid #111',
                  borderBottom: '1px solid #E5E5E5',
                }}
              >
                <p
                  className="article-quote"
                  style={{
                    margin: 0,
                    fontSize: 30,
                    lineHeight: 1.3,
                    fontStyle: 'italic',
                    fontWeight: 500,
                  }}
                >
                  {article.quote.text[lang]}
                </p>
                <footer
                  style={{
                    marginTop: 14,
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 14,
                    color: '#555',
                    fontStyle: 'normal',
                  }}
                >
                  {article.quote.source[lang]}
                </footer>
              </blockquote>
            )}

            {isLead && (
              <>
                <h2 style={{ margin: '0 0 16px', fontSize: 30, lineHeight: 1.2, fontWeight: 600 }}>
                  {t.article.subhead}
                </h2>
                <p>{t.article.p4}</p>

                <figure style={{ margin: '36px 0' }}>
                  <div className="ph ph--photo" style={{ aspectRatio: '3 / 2' }}>
                    <img src="/images/election-observers.jpg" alt={t.article.inlinePhoto} loading="lazy" />
                  </div>
                  <figcaption
                    style={{
                      marginTop: 10,
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 13,
                      lineHeight: 1.5,
                      color: '#555',
                    }}
                  >
                    {t.article.inlineCaption}{' '}
                    <span style={{ color: '#666' }}>
                      {t.article.heroCreditPrefix} {t.home.photographerPlaceholder}
                    </span>
                  </figcaption>
                </figure>

                <p>{t.article.p5}</p>
              </>
            )}

            <div
              style={{
                margin: '40px 0 0',
                padding: 24,
                background: '#F4F6FA',
                borderLeft: `3px solid ${ACCENT}`,
                fontFamily: 'Inter, sans-serif',
              }}
            >
              <p
                style={{
                  margin: '0 0 6px',
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: ACCENT,
                }}
              >
                {isLead || article.category === 'budget'
                  ? t.article.exploreEyebrow
                  : lang === 'en'
                    ? 'Civic Tech & CSO Directory'
                    : 'Direktoryo ng Civic Tech at CSO'}
              </p>
              <p style={{ margin: '0 0 16px', fontSize: 16, lineHeight: 1.5, color: '#222' }}>
                {isLead || article.category === 'budget'
                  ? t.article.exploreDesc
                  : lang === 'en'
                    ? 'Explore 217 civic technology projects and civil society organizations across the Philippines.'
                    : 'Tuklasin ang 217 proyekto ng civic technology at mga CSO sa buong Pilipinas.'}
              </p>
              <a
                href="/civictools"
                onClick={handleOpenCivicTools}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: 44,
                  padding: '0 18px',
                  background: '#111',
                  color: '#fff',
                  fontSize: 14,
                  fontWeight: 600,
                }}
              >
                {isLead || article.category === 'budget'
                  ? t.article.exploreCta
                  : lang === 'en'
                    ? 'Browse the directory →'
                    : 'Tingnan ang direktoryo →'}
              </a>
            </div>
          </div>
        </section>

        {/* Author box */}
        <footer style={{ maxWidth: 1020, margin: '0 auto', padding: '0 24px', boxSizing: 'border-box' }}>
          <div
            className="article-measure"
            style={{
              margin: '40px 0 0',
              padding: '24px 0 0',
              borderTop: '1px solid #E5E5E5',
              display: 'flex',
              gap: 16,
              alignItems: 'center',
              fontFamily: 'Inter, sans-serif',
            }}
          >
            <div
              aria-hidden="true"
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: '#F4F6FA',
                border: '1px solid #D9E2F2',
                color: ACCENT,
                fontSize: 15,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flex: 'none',
              }}
            >
              {authorInitials || 'CT'}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <p style={{ margin: 0, fontWeight: 600, fontSize: 15 }}>
                <a
                  href={`/author/${authorSlug}`}
                  onClick={handleAuthorClick}
                  style={{ color: '#111', textDecoration: 'underline', textUnderlineOffset: '3px' }}
                >
                  {article.author[lang]}
                </a>
              </p>
              <p style={{ margin: '4px 0 0', fontSize: 14, lineHeight: 1.5, color: '#555' }}>
                {article.authorBio ||
                  (lang === 'en'
                    ? 'Independent reporting on open data, digital government, and civic technology in the Philippines.'
                    : 'Malayang pag-uulat tungkol sa open data, digital na gobyerno, at civic technology sa Pilipinas.')}
              </p>
            </div>
          </div>
        </footer>
      </article>

      {/* Related stories grid (3 articles) */}
      <section
        aria-labelledby="related"
        style={{
          maxWidth: 1020,
          margin: '48px auto 0',
          padding: '40px 24px 0',
          borderTop: '1px solid #E5E5E5',
        }}
      >
        <h2
          id="related"
          style={{
            margin: '0 0 24px',
            fontFamily: 'var(--font-sans)',
            fontSize: 26,
            fontWeight: 600,
            paddingBottom: 10,
            borderBottom: `2px solid ${ACCENT}`,
            display: 'inline-block',
          }}
        >
          {t.article.related}
        </h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
            gap: 28,
          }}
        >
          {relatedStories.map((story) => (
            <a
              key={story.slug}
              href={`/article/${story.slug}`}
              onClick={handleArticleClick(story.slug)}
              className="story-card"
              style={{ display: 'block' }}
            >
              <div className="ph ph--photo" style={{ aspectRatio: '16 / 9' }}>
                <img
                  src={resolveArticleImage((story as CachedArticleItem).photoUrl, story.slug)}
                  alt={story.photoLabel[lang]}
                  loading="lazy"
                  onError={handleVideoThumbError}
                />
              </div>
              <p
                style={{
                  margin: '12px 0 6px',
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: ACCENT,
                }}
              >
                {story.kicker[lang]}
              </p>
              <p
                className="story-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-sans)',
                  fontSize: 20,
                  lineHeight: 1.25,
                  fontWeight: 600,
                }}
              >
                {story.title[lang]}
              </p>
              <p style={{ margin: '8px 0 0', fontSize: 12, color: '#666' }}>{story.date[lang]}</p>
            </a>
          ))}
        </div>
      </section>
      </main>

      <NewsletterBand lang={lang} fullBleed />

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
