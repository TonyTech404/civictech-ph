import { SignIn, SignUp } from '@clerk/react';
import { useSignIn } from '@clerk/react/legacy';
import { useEffect } from 'react';
import { Footer } from '../components/Footer';
import { SiteHeader } from '../components/SiteHeader';
import type { CategorySlug } from '../data/articles';
import type { Lang } from '../data/i18n';
import type { InfoPageSlug } from '../data/infoPages';
import { AUTH_APPEARANCE } from '../lib/authUi';

const HAS_CLERK = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
interface AuthPageProps {
  mode: 'login' | 'signup';
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  onBackHome: () => void;
  onOpenCivicTools: () => void;
  onOpenSubmit: (hash?: string) => void;
  onOpenCategory: (slug: CategorySlug) => void;
  onOpenInfo: (slug: InfoPageSlug) => void;
}

function AuthenticationFlow({ mode }: { mode: 'login' | 'signup' }) {
  const { isLoaded, signIn } = useSignIn();
  const status = signIn?.status;
  useEffect(() => {
    if (!isLoaded || mode !== 'login' || window.location.hash) return;
    // A refresh or OAuth callback can arrive without Clerk's current step hash.
    // Resume the required UI step; Clerk still verifies the factor server-side.
    const continuation = status === 'needs_client_trust' ? '/client-trust'
      : status === 'needs_second_factor' ? '/factor-two'
      : status === 'needs_new_password' ? '/reset-password' : null;
    if (continuation) window.location.replace(`${window.location.pathname}${window.location.search}#${continuation}`);
  }, [isLoaded, mode, status]);
  return mode === 'login' ? (
    <SignIn routing="hash" signUpUrl="/signup" forceRedirectUrl="/" signUpForceRedirectUrl="/"
      withSignUp={false} appearance={AUTH_APPEARANCE} />
  ) : (
    <SignUp routing="hash" signInUrl="/login" forceRedirectUrl="/" signInForceRedirectUrl="/"
      appearance={AUTH_APPEARANCE} />
  );
}

export function AuthPage({
  mode,
  lang,
  onLangChange,
  onBackHome,
  onOpenCivicTools,
  onOpenSubmit,
  onOpenCategory,
  onOpenInfo,
}: AuthPageProps) {
  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', color: '#111', background: '#fff' }}>
      <SiteHeader
        lang={lang}
        onLangChange={onLangChange}
        onBackHome={onBackHome}
        onOpenCategory={onOpenCategory}
        onOpenCivicTools={onOpenCivicTools}
      />

      <main id="main-content"
        className="info-main"
        style={{
          maxWidth: 440,
          margin: '0 auto',
          padding: '64px 24px 88px',
        }}
      >
        {HAS_CLERK ? (
          <>
            <h1 className="sr-only">{mode === 'login' ? (lang === 'en' ? 'Log in' : 'Mag-login') : (lang === 'en' ? 'Sign up' : 'Mag-sign up')}</h1>
            <AuthenticationFlow mode={mode} />
          </>
        ) : (
          <>
          <h1 className="sr-only">
            {mode === 'signup'
              ? lang === 'en' ? 'Sign up' : 'Mag-sign up'
              : lang === 'en' ? 'Log in' : 'Mag-login'}
          </h1>
          <p style={{ textAlign: 'center', fontSize: 14, color: '#555' }}>
            {lang === 'en'
              ? 'Authentication is not configured in this environment.'
              : 'Hindi pa naka-configure ang authentication sa environment na ito.'}
          </p>
          </>
        )}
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
