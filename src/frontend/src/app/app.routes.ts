import { Type } from '@angular/core';
import { CanMatchFn, Route, Routes } from '@angular/router';
import { hasFamily, kidSpace, landingPage, needsFamily, pickerAvailable, registerPage, signedIn, signedOut } from './core/auth/guards';
import { withAppTranslations } from './core/i18n/translations';

/**
 * Auth-layout pages whose text is all in the initial catalog (#763), so they skip the feature catalogs' download.
 * The landing page below doesn't load them either. The public-text spec renders these pages without the catalogs.
 */
const publicTextPages = new Set(['sign-in', 'privacy']);

/** A page inside the auth layout, under its own top-level path so nothing competes with the app at "/". */
function authPage(
  path: string,
  title: string,
  page: () => Promise<Type<unknown>>,
  canMatch: CanMatchFn[] = [],
  data: Record<string, unknown> = {},
): Route {
  return {
    path,
    canMatch,
    data,
    loadComponent: () => import('./features/auth/pages/auth-layout/auth-layout.component').then((m) => m.AuthLayout),
    children: [{ path: '', title, loadComponent: publicTextPages.has(path) ? page : withAppTranslations(page) }],
  };
}

// Guards decide what to show; the API independently enforces authentication, membership and tenancy.
export const routes: Routes = [
  authPage('help', 'Help & Support', () => import('./features/help/pages/help-page.component').then((m) => m.HelpPage), [], { wide: true }),
  // The Privacy Notice (#416): public, for anyone signed in or out, a child included.
  authPage('privacy', 'Privacy notice', () => import('./features/privacy/pages/privacy-page/privacy-page.component').then((m) => m.PrivacyPage), [], { wide: true }),
  authPage('terms', 'Terms of Service', () => import('./features/terms/pages/terms-page/terms-page.component').then((m) => m.TermsPage), [], { wide: true, documentLayout: true }),
  // Where Google sends a person back after "Continue with Google" or "Link Google" (#642). Works signed in or out, so it comes before
  // the signed-out-only sign-in page.
  authPage('sign-in/google', 'Signing in with Google', () =>
    import('./features/auth/pages/google-callback-page/google-callback-page.component').then((m) => m.GoogleCallbackPage),
  ),
  // From the "Link Google" email (#642): links only after an explicit "Link Google"; signs nobody in.
  authPage('link-google', 'Link Google to your account', () =>
    import('./features/auth/pages/link-google-page/link-google-page.component').then((m) => m.LinkGooglePage),
  ),
  // No connection (#815): the saved pickups and drop-offs, read-only, or a simple offline screen. Anyone can reach it;
  // it reads only what this device saved for the parent signed in last, and calls the API only to check the connection.
  authPage('offline', 'Offline', () => import('./features/offline/pages/offline-page/offline-page.component').then((m) => m.OfflinePage), [], { wide: true }),
  authPage('sign-in', 'Sign in', () => import('./features/auth/pages/sign-in-page/sign-in-page.component').then((m) => m.SignInPage), [signedOut]),
  authPage('register', 'Create your account', () => import('./features/auth/pages/register-page/register-page.component').then((m) => m.RegisterPage), [registerPage]),
  authPage('check-email', 'Check your email', () => import('./features/auth/pages/check-email-page/check-email-page.component').then((m) => m.CheckEmailPage)),
  authPage('confirm-email', 'Confirm your email', () => import('./features/auth/pages/confirm-email-page/confirm-email-page.component').then((m) => m.ConfirmEmailPage)),
  authPage('forgot-password', 'Reset your password', () => import('./features/auth/pages/forgot-password-page/forgot-password-page.component').then((m) => m.ForgotPasswordPage)),
  authPage('reset-password', 'Choose a new password', () => import('./features/auth/pages/reset-password-page/reset-password-page.component').then((m) => m.ResetPasswordPage)),
  // Opened from the invitation email; works signed in or out (the page asks signed-out visitors to sign in).
  authPage('invitations/accept', 'Join your co-parent’s family', () =>
    import('./features/invitations/pages/accept-invitation-page/accept-invitation-page.component').then((m) => m.AcceptInvitationPage),
  ),
  // After a password sign-in: "Is this a shared family device?" (#153). Nothing is registered without a "Yes".
  authPage('shared-device/setup', 'Is this a shared family device?', () =>
    import('./features/profiles/pages/shared-device-setup-page/shared-device-setup-page.component').then((m) => m.SharedDeviceSetupPage), [signedIn, hasFamily],
  ),
  // "Who's using Parenthesis?" on a registered device (ADR-0006, ADR-0007).
  authPage('profiles', 'Who’s using Parenthesis?', () => import('./features/profiles/pages/profile-picker-page/profile-picker-page.component').then((m) => m.ProfilePickerPage), [
    pickerAvailable,
  ], { bare: true }),
  authPage('profiles/parent/:id', 'Enter your parent PIN', () =>
    import('./features/profiles/pages/parent-pin-page/parent-pin-page.component').then((m) => m.ParentPinPage), [pickerAvailable],
  ),
  authPage('profiles/parent/:id/password', 'Enter your password', () =>
    import('./features/profiles/pages/parent-password-page/parent-password-page.component').then((m) => m.ParentPasswordPage), [pickerAvailable],
  ),
  authPage('profiles/child/:id', 'Enter your PIN', () => import('./features/profiles/pages/child-pin-page/child-pin-page.component').then((m) => m.ChildPinPage), [
    pickerAvailable,
  ]),
  // From the parent PIN reset email (#153). Works signed in or out; the page asks the right parent to sign in.
  authPage('parent-pin/reset', 'Choose a new parent PIN', () =>
    import('./features/profiles/pages/parent-pin-reset-page/parent-pin-reset-page.component').then((m) => m.ParentPinResetPage),
  ),
  // On a child's own tablet: redeem a parent's one-time code (A-11).
  authPage('pair', 'Set up a child’s tablet', () => import('./features/profiles/pages/pair-device-page/pair-device-page.component').then((m) => m.PairDevicePage), [signedOut]),
  authPage('welcome', 'Set up your family', () => import('./features/onboarding/pages/welcome-page/welcome-page.component').then((m) => m.WelcomePage), [
    signedIn,
    needsFamily,
  ]),
  {
    path: 'kid',
    canMatch: [kidSpace],
    loadComponent: withAppTranslations(() => import('./core/layout/kid-shell/kid-shell').then((m) => m.KidShell)),
    loadChildren: () => import('./features/kid/kid.routes').then((m) => m.KID_ROUTES),
  },
  // The public home page (#804): signed-out visitors in a browser. Everyone else falls through to the parent app's
  // guards below, which send them home, to new-family setup, the picker, the kids' space or sign-in as before.
  {
    path: '',
    pathMatch: 'full',
    canMatch: [landingPage],
    title: 'Co-parenting, organized together',
    loadComponent: () => import('./features/landing/pages/landing-page/landing-page.component').then((m) => m.LandingPage),
  },
  {
    path: '',
    canMatch: [signedIn, hasFamily],
    loadComponent: withAppTranslations(() => import('./parent-app.component').then((m) => m.ParentApp)),
    loadChildren: () => import('./features/parent.routes').then((m) => m.PARENT_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
