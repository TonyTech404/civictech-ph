import { ClerkProvider } from '@clerk/react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App, { getInitialLang } from './App';
import { authLocalization } from './lib/authUi';

if (import.meta.env.DEV) {
  void import('./dev/typographyPreview').then(({ mountTypographyPreview }) => mountTypographyPreview());
}

const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

function AuthenticatedApp() {
  const [lang, setLang] = useState(getInitialLang);
  return <ClerkProvider publishableKey={clerkPublishableKey!} afterSignOutUrl="/"
    signInUrl="/login" signUpUrl="/signup" signInFallbackRedirectUrl="/" signUpFallbackRedirectUrl="/"
    localization={authLocalization(lang)}>
    <App onLanguageChange={setLang} />
  </ClerkProvider>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {clerkPublishableKey ? (
      <AuthenticatedApp />
    ) : (
      <App />
    )}
  </StrictMode>
);
