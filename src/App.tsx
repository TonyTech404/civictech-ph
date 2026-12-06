import { AuthenticateWithRedirectCallback } from '@clerk/react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  ARTICLES,
  CATEGORIES,
  getCategoryBySlug,
  type CategorySlug,
} from './data/articles';
import { readCachedD1Articles } from './data/articlesCache';
import type { Lang } from './data/i18n';
import { INFO_PAGES, type InfoPageSlug } from './data/infoPages';
import { applyDocumentSeo, ROUTE_SEO } from './data/seo';
import { Footer } from './components/Footer';
import { SiteHeader } from './components/SiteHeader';
import { ArticlePage } from './pages/ArticlePage';
import { AuthPage } from './pages/AuthPage';
import { AuthorPage } from './pages/AuthorPage';
import { CategoryPage } from './pages/CategoryPage';
import { ContactPage } from './pages/ContactPage';
import { DirectoryPage } from './pages/DirectoryPage';
import { HomePage } from './pages/HomePage';
import { InfoPage } from './pages/InfoPage';
import { NewsletterPage } from './pages/NewsletterPage';
import type { ProfileSection } from './pages/ProfilePage';
import { SubmitPage } from './pages/SubmitPage';

// Staff-only studios are split into their own chunks so readers never download them.
const WritePage = lazy(() => import('./pages/WritePage').then((m) => ({ default: m.WritePage })));
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);

function RouteFallback({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={<div aria-busy="true" style={{ minHeight: '100vh', background: '#fff' }} />}
    >
      {children}
    </Suspense>
  );
}

type RouteState =
  | { kind: 'home' }
  | { kind: 'civictools' }
  | { kind: 'submit' }
  | { kind: 'auth'; mode: 'login' | 'signup' }
  | { kind: 'profile'; section?: ProfileSection }
  | { kind: 'write' }
  | { kind: 'sso-callback' }
  | { kind: 'category'; slug: CategorySlug | 'all' }
  | { kind: 'article'; slug: string }
  | { kind: 'author'; slug: string }
  | { kind: 'contact' }
  | { kind: 'newsletter' }
  | { kind: 'info'; slug: InfoPageSlug }
  | { kind: 'not-found' };

function getRouteFromPath(): RouteState {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { kind: 'home' };
  if (path === '/sso-callback') return { kind: 'sso-callback' };
  if (path === '/profile') {
    const panel = new URLSearchParams(window.location.search).get('panel');
    if (panel === 'api') return { kind: 'profile', section: 'api' };
    if (panel === 'team' || panel === 'roles') return { kind: 'profile', section: 'roles' };
    if (panel === 'banners') return { kind: 'profile', section: 'banners' };
    if (panel === 'newsletter') return { kind: 'profile', section: 'newsletter' };
    return { kind: 'profile' };
  }
  if (path === '/profile/api') return { kind: 'profile', section: 'api' };
  if (path === '/profile/roles') return { kind: 'profile', section: 'roles' };
  if (path === '/profile/banners') return { kind: 'profile', section: 'banners' };
  if (path === '/profile/newsletter') return { kind: 'profile', section: 'newsletter' };
  if (path === '/write') return { kind: 'write' };
  if (path === '/contact') return { kind: 'contact' };
  if (path === '/newsletter') return { kind: 'newsletter' };
  if (path === '/login') return { kind: 'auth', mode: 'login' };
  if (path === '/signup') return { kind: 'auth', mode: 'signup' };
  if (path === '/civictools/submit') return { kind: 'submit' };
  if (path === '/civictools') return { kind: 'civictools' };
  if (
    path === '/mission' ||
    path === '/editorial-standards' ||
    path === '/corrections' ||
    path === '/volunteer' ||
    path === '/privacy' ||
    path === '/terms'
  ) {
    return { kind: 'info', slug: path.slice(1) as InfoPageSlug };
  }
  if (path.startsWith('/article/')) {
    return { kind: 'article', slug: path.slice('/article/'.length) };
  }
  if (path.startsWith('/author/')) {
    return { kind: 'author', slug: path.slice('/author/'.length) };
  }
  if (path === '/category') return { kind: 'category', slug: 'all' };
  if (path.startsWith('/category/')) {
    const slug = path.slice('/category/'.length);
    const cat = getCategoryBySlug(slug);
    if (cat) return { kind: 'category', slug: cat.slug };
  }
  return { kind: 'not-found' };
}

export function getInitialLang(): Lang {
  try {
    const saved = window.localStorage.getItem('civictech-lang');
    if (saved === 'fil' || saved === 'en') return saved;
  } catch {
    // ignore storage access errors
  }
  return 'en';
}

export function App({ onLanguageChange }: { onLanguageChange?: (lang: Lang) => void } = {}) {
  const [route, setRoute] = useState<RouteState>(getRouteFromPath);
  const [lang, setLang] = useState<Lang>(getInitialLang);

  useEffect(() => {
    if (route.kind === 'sso-callback') return;
    if (route.kind === 'newsletter') {
      applyDocumentSeo(
        {
          path: '/newsletter',
          title: {
            en: 'Newsletter & About — Civic Tech by BetterGov.ph',
            fil: 'Newsletter at Tungkol — Civic Tech ng BetterGov.ph',
          },
          description: {
            en: 'Subscribe to The Civic Tech Weekly and learn about the mission and vision of Civic Tech PH by BetterGov.ph.',
            fil: 'Mag-subscribe sa The Civic Tech Weekly at alamin ang misyon at bisyon ng Civic Tech PH ng BetterGov.ph.',
          },
          type: 'website',
        },
        lang
      );
      return;
    }
    if (route.kind === 'not-found') {
      applyDocumentSeo(
        {
          path: window.location.pathname,
          title: {
            en: 'Page not found — Civic Tech',
            fil: 'Hindi nahanap ang pahina — Civic Tech',
          },
          description: ROUTE_SEO.home.description,
          type: 'website',
          noindex: true,
        },
        lang
      );
      return;
    }
    if (route.kind === 'info') {
      const info = INFO_PAGES[route.slug];
      applyDocumentSeo(
        {
          path: `/${info.slug}`,
          title: {
            en: `${info.title.en} — Civic Tech by BetterGov.ph`,
            fil: `${info.title.fil} — Civic Tech ng BetterGov.ph`,
          },
          description: info.deck,
          type: 'website',
        },
        lang
      );
      return;
    }
    if (route.kind === 'category') {
      if (route.slug === 'all') {
        applyDocumentSeo(
          {
            path: '/category',
            title: {
              en: 'All Articles — Civic Tech by BetterGov.ph',
              fil: 'Lahat ng Artikulo — Civic Tech ng BetterGov.ph',
            },
            description: {
              en: 'All published reporting, explainers, and analysis across every Civic Tech PH section.',
              fil: 'Lahat ng nailathalang ulat, paliwanag, at pagsusuri sa bawat seksyon ng Civic Tech PH.',
            },
            type: 'website',
          },
          lang
        );
        return;
      }
      const cat = getCategoryBySlug(route.slug) ?? CATEGORIES[0];
      applyDocumentSeo(
        {
          path: `/category/${cat.slug}`,
          title: {
            en: `${cat.label.en} — Civic Tech by BetterGov.ph`,
            fil: `${cat.label.fil} — Civic Tech ng BetterGov.ph`,
          },
          description: cat.description,
          type: 'website',
        },
        lang
      );
      return;
    }
    if (route.kind === 'contact') {
      applyDocumentSeo(
        {
          path: '/contact',
          title: {
            en: 'Contact & News Tips — Civic Tech by BetterGov.ph',
            fil: 'Makipag-ugnayan — Civic Tech ng BetterGov.ph',
          },
          description: {
            en: 'Send a story tip, correction, or inquiry to the Civic Tech PH editorial team.',
            fil: 'Magpadala ng tip sa balita, pagwawasto, o tanong sa patnugutan ng Civic Tech PH.',
          },
          type: 'website',
        },
        lang
      );
      return;
    }
    if (route.kind === 'author') {
      applyDocumentSeo(
        {
          path: `/author/${route.slug}`,
          title: {
            en: 'Author Archive — Civic Tech by BetterGov.ph',
            fil: 'Arkibo ng May-akda — Civic Tech ng BetterGov.ph',
          },
          description: {
            en: 'Stories and reporting from Civic Tech PH contributors.',
            fil: 'Mga artikulo at ulat mula sa mga tagapag-ambag ng Civic Tech PH.',
          },
          type: 'website',
        },
        lang
      );
      return;
    }
    if (route.kind === 'article') {
      const cached = readCachedD1Articles()?.find((a) => a.slug === route.slug);
      const art = cached ?? ARTICLES.find((a) => a.slug === route.slug);
      applyDocumentSeo(
        art
          ? {
              path: `/article/${art.slug}`,
              title: {
                en: `${art.title.en} — Civic Tech`,
                fil: `${art.title.fil} — Civic Tech`,
              },
              description: art.deck,
              type: 'article',
            }
          : {
              path: `/article/${route.slug}`,
              title: {
                en: 'Civic Tech — By BetterGov.ph',
                fil: 'Civic Tech — Ng BetterGov.ph',
              },
              description: ROUTE_SEO.home.description,
              type: 'article',
            },
        lang
      );
      return;
    }
    if (route.kind === 'write') {
      applyDocumentSeo(
        {
          path: '/write',
          title: {
            en: 'Newsroom Studio — Civic Tech by BetterGov.ph',
            fil: 'Newsroom Studio — Civic Tech ng BetterGov.ph',
          },
          description: {
            en: 'Publish and manage Civic Tech by BetterGov.ph articles.',
            fil: 'Mag-publish at pamahalaan ang mga artikulo sa Civic Tech.',
          },
          type: 'website',
          noindex: true,
        },
        lang
      );
      return;
    }
    if (route.kind === 'profile') {
      const sectionMeta: Record<ProfileSection, { en: string; fil: string }> = {
        api: { en: 'API Keys & MCP', fil: 'Mga API Key at MCP' },
        roles: { en: 'Team Roles', fil: 'Mga Role ng Team' },
        banners: { en: 'Homepage Banners', fil: 'Mga Banner sa Homepage' },
        newsletter: { en: 'Newsletter Studio', fil: 'Studio ng Newsletter' },
      };
      const sub = route.section ? sectionMeta[route.section] : null;
      applyDocumentSeo(
        {
          path: route.section ? `/profile/${route.section}` : '/profile',
          title: {
            en: sub ? `${sub.en} — Civic Tech by BetterGov.ph` : 'Account Profile — Civic Tech by BetterGov.ph',
            fil: sub ? `${sub.fil} — Civic Tech ng BetterGov.ph` : 'Profile ng Account — Civic Tech ng BetterGov.ph',
          },
          description: {
            en: 'Manage your Civic Tech by BetterGov.ph reader account and preferences.',
            fil: 'Pamahalaan ang iyong Civic Tech ng BetterGov.ph account.',
          },
          type: 'website',
          noindex: true,
        },
        lang
      );
      return;
    }
    if (route.kind === 'auth') {
      applyDocumentSeo(
        {
          path: route.mode === 'login' ? '/login' : '/signup',
          title: {
            en:
              route.mode === 'login'
                ? 'Login — Civic Tech by BetterGov.ph'
                : 'Sign up — Civic Tech by BetterGov.ph',
            fil:
              route.mode === 'login'
                ? 'Mag-login — Civic Tech ng BetterGov.ph'
                : 'Mag-sign up — Civic Tech ng BetterGov.ph',
          },
          description: {
            en: 'Sign in or create a Civic Tech by BetterGov.ph reader account.',
            fil: 'Mag-sign in o gumawa ng Civic Tech ng BetterGov.ph account.',
          },
          type: 'website',
          noindex: true,
        },
        lang
      );
      return;
    }
    applyDocumentSeo(ROUTE_SEO[route.kind], lang);
  }, [route, lang]);

  useEffect(() => {
    const onPopState = () => setRoute(getRouteFromPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleLangChange = (nextLang: Lang) => {
    setLang(nextLang);
    onLanguageChange?.(nextLang);
    try {
      window.localStorage.setItem('civictech-lang', nextLang);
    } catch {
      // ignore storage access errors
    }
  };

  const navigate = (next: RouteState, hash?: string) => {
    let targetPath = '/';
    if (next.kind === 'civictools') targetPath = '/civictools';
    else if (next.kind === 'submit') targetPath = '/civictools/submit';
    else if (next.kind === 'sso-callback') targetPath = '/sso-callback';
    else if (next.kind === 'profile') {
      targetPath = next.section ? `/profile/${next.section}` : '/profile';
    }
    else if (next.kind === 'write') targetPath = '/write';
    else if (next.kind === 'auth') targetPath = next.mode === 'login' ? '/login' : '/signup';
    else if (next.kind === 'info') targetPath = `/${next.slug}`;
    else if (next.kind === 'category') {
      targetPath = next.slug === 'all' ? '/category' : `/category/${next.slug}`;
    }
    else if (next.kind === 'article') {
      targetPath = `/article/${next.slug}`;
    }

    const fullUrl = hash ? `${targetPath}${hash}` : targetPath;
    if (window.location.pathname + window.location.hash !== fullUrl) {
      window.history.pushState(null, '', fullUrl);
    }
    setRoute(next);
    if (hash) {
      requestAnimationFrame(() => {
        document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
      });
    } else {
      window.scrollTo({ top: 0 });
    }
  };

  if (route.kind === 'sso-callback') {
    return (
      <div
        style={{
          minHeight: '60vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: 14,
          color: '#555',
        }}
      >
        <AuthenticateWithRedirectCallback signInUrl="/login" signUpUrl="/signup" secondFactorUrl="/login" resetPasswordUrl="/login" signInForceRedirectUrl="/" signUpForceRedirectUrl="/" />
      </div>
    );
  }

  if (route.kind === 'write') {
    return (
      <RouteFallback>
        <WritePage
          lang={lang}
          onLangChange={handleLangChange}
          onBackHome={() => navigate({ kind: 'home' })}
          onOpenCivicTools={() => navigate({ kind: 'civictools' })}
          onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
          onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
          onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
          onOpenArticle={(slug) => navigate({ kind: 'article', slug })}
          onOpenLogin={() => navigate({ kind: 'auth', mode: 'login' })}
        />
      </RouteFallback>
    );
  }

  if (route.kind === 'profile') {
    return (
      <RouteFallback>
        <ProfilePage
          section={route.section}
          lang={lang}
          onLangChange={handleLangChange}
          onBackHome={() => navigate({ kind: 'home' })}
          onOpenCivicTools={() => navigate({ kind: 'civictools' })}
          onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
          onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
          onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
          onOpenLogin={() => navigate({ kind: 'auth', mode: 'login' })}
          onOpenWrite={() => navigate({ kind: 'write' })}
          onOpenSection={(section) => navigate({ kind: 'profile', section })}
        />
      </RouteFallback>
    );
  }

  if (route.kind === 'auth') {
    return (
      <AuthPage
        mode={route.mode}
        lang={lang}
        onLangChange={handleLangChange}
        onBackHome={() => navigate({ kind: 'home' })}
        onOpenCivicTools={() => navigate({ kind: 'civictools' })}
        onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
        onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
        onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
      />
    );
  }

  if (route.kind === 'info') {
    return (
      <InfoPage
        slug={route.slug}
        lang={lang}
        onLangChange={handleLangChange}
        onBackHome={() => navigate({ kind: 'home' })}
        onOpenCivicTools={() => navigate({ kind: 'civictools' })}
        onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
        onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
        onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
      />
    );
  }

  if (route.kind === 'contact') {
    return (
      <ContactPage
        lang={lang}
        onLangChange={handleLangChange}
        onBackHome={() => navigate({ kind: 'home' })}
        onOpenCivicTools={() => navigate({ kind: 'civictools' })}
        onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
        onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
        onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
      />
    );
  }

  if (route.kind === 'author') {
    return (
      <AuthorPage
        authorSlug={route.slug}
        lang={lang}
        onLangChange={handleLangChange}
        onBackHome={() => navigate({ kind: 'home' })}
        onOpenCivicTools={() => navigate({ kind: 'civictools' })}
        onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
        onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
        onOpenArticle={(slug) => navigate({ kind: 'article', slug })}
        onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
      />
    );
  }

  if (route.kind === 'article') {
    return (
      <ArticlePage
        articleSlug={route.slug}
        lang={lang}
        onLangChange={handleLangChange}
        onBackHome={() => navigate({ kind: 'home' })}
        onOpenCivicTools={() => navigate({ kind: 'civictools' })}
        onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
        onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
        onOpenArticle={(slug) => navigate({ kind: 'article', slug })}
        onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
      />
    );
  }

  if (route.kind === 'category') {
    return (
      <CategoryPage
        categorySlug={route.slug}
        lang={lang}
        onLangChange={handleLangChange}
        onBackHome={() => navigate({ kind: 'home' })}
        onOpenCivicTools={() => navigate({ kind: 'civictools' })}
        onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
        onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
        onOpenArticle={(slug) => navigate({ kind: 'article', slug })}
        onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
      />
    );
  }

  if (route.kind === 'submit') {
    return (
      <SubmitPage
        lang={lang}
        onLangChange={handleLangChange}
        onBackHome={() => navigate({ kind: 'home' })}
        onBackDirectory={() => navigate({ kind: 'civictools' })}
        onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
        onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
        onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
      />
    );
  }

  if (route.kind === 'civictools') {
    return (
      <DirectoryPage
        lang={lang}
        onLangChange={handleLangChange}
        onBackHome={() => navigate({ kind: 'home' })}
        onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
        onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
        onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
      />
    );
  }

  if (route.kind === 'newsletter') {
    return (
      <NewsletterPage
        lang={lang}
        onLangChange={handleLangChange}
        onBackHome={() => navigate({ kind: 'home' })}
        onOpenCivicTools={() => navigate({ kind: 'civictools' })}
        onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
        onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
        onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
      />
    );
  }

  if (route.kind === 'not-found') {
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
          onLangChange={handleLangChange}
          onBackHome={() => navigate({ kind: 'home' })}
          onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
          onOpenCivicTools={() => navigate({ kind: 'civictools' })}
        />
        <main
          id="main-content"
          style={{
            flex: '1 0 auto',
            maxWidth: 680,
            margin: '0 auto',
            padding: '72px 24px 96px',
            textAlign: 'center',
          }}
        >
          <p
            style={{
              margin: '0 0 10px',
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: '#0A44BD',
            }}
          >
            404
          </p>
          <h1
            style={{
              margin: '0 0 14px',
              fontFamily: 'var(--font-sans)',
              fontSize: 38,
              fontWeight: 600,
              lineHeight: 1.15,
            }}
          >
            {lang === 'en' ? 'Page not found' : 'Hindi nahanap ang pahina'}
          </h1>
          <p style={{ margin: '0 0 28px', fontSize: 16, lineHeight: 1.55, color: '#555' }}>
            {lang === 'en'
              ? 'The link you followed may be broken or the page may have moved.'
              : 'Maaaring sira ang link o nailipat na ang pahinang ito.'}
          </p>
          <button
            type="button"
            onClick={() => navigate({ kind: 'home' })}
            style={{
              background: '#0A44BD',
              color: '#fff',
              border: 'none',
              padding: '11px 22px',
              fontFamily: 'inherit',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {lang === 'en' ? 'Back to homepage' : 'Bumalik sa homepage'}
          </button>
        </main>
        <Footer
          lang={lang}
          onBackHome={() => navigate({ kind: 'home' })}
          onOpenCivicTools={() => navigate({ kind: 'civictools' })}
          onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
          onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
        />
      </div>
    );
  }

  return (
    <HomePage
      lang={lang}
      onLangChange={handleLangChange}
      onOpenArticle={(slug) => navigate({ kind: 'article', slug })}
      onOpenCategory={(slug) => navigate({ kind: 'category', slug })}
      onOpenAllArticles={() => navigate({ kind: 'category', slug: 'all' })}
      onOpenCivicTools={() => navigate({ kind: 'civictools' })}
      onOpenSubmit={(hash) => navigate({ kind: 'submit' }, hash)}
      onOpenInfo={(slug) => navigate({ kind: 'info', slug })}
    />
  );
}

export default App;
