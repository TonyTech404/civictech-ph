import type { ClerkProvider, SignIn } from '@clerk/react';
import type { ComponentProps } from 'react';
import type { Lang } from '../data/i18n';

type Localization = NonNullable<ComponentProps<typeof ClerkProvider>['localization']>;

export const AUTH_APPEARANCE: ComponentProps<typeof SignIn>['appearance'] = {
  variables: { colorPrimary: '#0A44BD', colorForeground: '#111111', colorBackground: '#FFFFFF', borderRadius: '0px', fontFamily: 'Inter, system-ui, sans-serif', fontSize: '15px' },
  options: { socialButtonsVariant: 'blockButton' },
  elements: {
    rootBox: { width: '100%' },
    cardBox: { width: '100%', boxShadow: 'none', border: 'none' },
    card: { padding: 0, background: 'transparent', boxShadow: 'none', border: 'none' },
    headerTitle: { fontSize: '30px', fontWeight: 600, lineHeight: 1.2 },
    headerSubtitle: { color: '#555555', fontSize: '14px' },
    formFieldInput: { minHeight: '46px', boxShadow: 'none' },
    formButtonPrimary: { minHeight: '46px', fontSize: '15px' },
    socialButtonsBlockButton: { minHeight: '46px' },
    footer: { background: 'transparent' },
    footerAction: { padding: '20px 0' },
  },
};

const english: Localization = {
  locale: 'en-US',
  signIn: { start: { title: 'Login to your account', subtitle: 'Welcome back to CivicTech Journal' } },
  signUp: { start: { title: 'Create your account', subtitle: 'Join CivicTech Journal' } },
};
const filipino: Localization = {
  locale: 'fil-PH',
  formButtonPrimary: 'Magpatuloy',
  formButtonPrimary__verify: 'I-verify',
  formFieldLabel__emailAddress: 'Email',
  formFieldLabel__password: 'Password',
  formFieldLabel__newPassword: 'Bagong password',
  formFieldLabel__confirmPassword: 'Kumpirmahin ang password',
  formFieldLabel__firstName: 'Pangalan',
  formFieldLabel__lastName: 'Apelyido',
  formFieldAction__forgotPassword: 'Nakalimutan ang password?',
  socialButtonsBlockButton: 'Magpatuloy gamit ang {{provider|titleize}}',
  dividerText: 'O',
  signIn: {
    start: { title: 'Mag-login sa iyong account', subtitle: 'Maligayang pagbabalik sa CivicTech Journal', actionText: 'Wala ka pang account?', actionLink: 'Mag-sign up' },
    password: { title: 'Ilagay ang iyong password', actionLink: 'Gumamit ng ibang paraan' },
    emailCode: { title: 'Tingnan ang iyong email', subtitle: 'Ilagay ang verification code upang magpatuloy', formTitle: 'Verification code', resendButton: 'Ipadala muli ang code' },
    forgotPassword: { title: 'I-reset ang iyong password', formTitle: 'Password reset code', resendButton: 'Ipadala muli ang code' },
    resetPassword: { title: 'Magtakda ng bagong password', formButtonPrimary: 'I-save ang password', successMessage: 'Na-update na ang iyong password.' },
    phoneCode: { title: 'Tingnan ang iyong telepono', subtitle: 'Ilagay ang verification code upang magpatuloy', formTitle: 'Verification code', resendButton: 'Ipadala muli ang code' },
    newDeviceVerificationNotice: 'Kumpirmahin ang iyong pagkakakilanlan upang mag-login sa device na ito.',
    emailCodeMfa: { title: 'I-verify ang iyong account', subtitle: 'Ilagay ang code na ipinadala sa iyong email', formTitle: 'Verification code', resendButton: 'Ipadala muli ang code' },
    phoneCodeMfa: { title: 'I-verify ang iyong account', subtitle: 'Ilagay ang code na ipinadala sa iyong telepono', formTitle: 'Verification code', resendButton: 'Ipadala muli ang code' },
    totpMfa: { title: 'I-verify ang iyong account', subtitle: 'Ilagay ang code mula sa iyong authenticator app', formTitle: 'Authentication code' },
    backupCodeMfa: { title: 'Gumamit ng backup code', subtitle: 'Ilagay ang isa sa iyong mga backup code' },
  },
  signUp: {
    start: { title: 'Gumawa ng iyong account', subtitle: 'Sumali sa CivicTech Journal', actionText: 'May account ka na?', actionLink: 'Mag-login' },
    emailCode: { title: 'I-verify ang iyong email', subtitle: 'Ilagay ang code na ipinadala sa iyong email', formTitle: 'Verification code', resendButton: 'Ipadala muli ang code' },
  },
};
export const authLocalization = (lang: Lang): Localization => lang === 'fil' ? filipino : english;
