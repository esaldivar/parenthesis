import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { CanMatchFn, Router, UrlSegment, UrlTree } from '@angular/router';
import { PendingInvitation } from '../invitations/pending-invitation';
import { AuthStore } from './auth.store';

/**
 * Where a signed-out visitor goes: the profile picker on a registered device, otherwise sign-in (coming back to where
 * they were heading afterwards).
 */
function signedOutRedirect(auth: AuthStore, router: Router, segments: UrlSegment[]): UrlTree {
  if (auth.unreachable()) {
    return router.createUrlTree(['/offline']); // No connection when the app started (#815).
  }
  if (auth.pickerOffered()) {
    return router.createUrlTree(['/profiles']);
  }
  const returnUrl = '/' + segments.map((s) => s.path).join('/');
  return router.createUrlTree(['/sign-in'], { queryParams: returnUrl === '/' ? {} : { returnUrl } });
}

/** The parent app: parents only. A child goes to their own space; signed-out visitors to the picker or sign-in. */
export const signedIn: CanMatchFn = (_route, segments) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  switch (auth.status()) {
    case 'signed-in':
      return true;
    case 'child':
      return router.createUrlTree(['/kid']);
    default:
      return signedOutRedirect(auth, router, segments);
  }
};

/**
 * Whether the web app was opened as an installed app (added to the home screen or installed from the browser), not in
 * a browser tab. The installed app keeps its own entry flow, so "/" goes straight to sign-in or the picker there.
 */
export function runningAsInstalledApp(view: (Window & { navigator: Navigator & { standalone?: boolean } }) | null): boolean {
  if (!view) return false;
  return view.navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some((mode) => view.matchMedia?.(`(display-mode: ${mode})`).matches);
}

/**
 * The public landing page at "/" (#804): for signed-out visitors in a browser. A signed-in parent or child, a
 * registered shared device or child tablet (its picker, or sign-in after #405), and the installed app don't match it
 * and fall through to their usual start. Not a security boundary: the page calls no API, and the API enforces authentication.
 */
export const landingPage: CanMatchFn = () => {
  const auth = inject(AuthStore);
  // Offline, "/" goes to the offline screen and its saved schedule (#815), in a tab as in the installed app.
  if (auth.unreachable()) {
    return false;
  }
  // Signed-out visitors see the home page, also on a shared family device, whose picker the page links to (#854). A
  // child's own paired tablet keeps going straight to that child's PIN.
  if (auth.status() === 'signed-in' || auth.status() === 'child' || auth.device()?.deviceKind === 'ChildPaired') {
    return false;
  }
  return !runningAsInstalledApp(inject(DOCUMENT).defaultView);
};

/** The children's space: a signed-in child, or a parent previewing it. */
export const kidSpace: CanMatchFn = (_route, segments) => {
  const auth = inject(AuthStore);
  const status = auth.status();
  return status === 'child' || status === 'signed-in' || signedOutRedirect(auth, inject(Router), segments);
};

/** Sign-in and registration pages are for signed-out visitors (a child may use sign-in to switch to a parent). */
export const signedOut: CanMatchFn = () => {
  const auth = inject(AuthStore);
  // Signing in needs the server: with no connection when the app started, the offline screen explains instead (#815).
  if (auth.unreachable()) {
    return inject(Router).createUrlTree(['/offline']);
  }
  return auth.status() !== 'signed-in' || inject(Router).createUrlTree(['/']);
};

/**
 * Registration is for signed-out visitors. An invitation's "Sign up to join" link opened while someone else is signed
 * in on this browser (the inviter, say) keeps its invitation and goes to it, where a wrong account is told so and can
 * switch (#211). Before, the redirect home dropped the invitation, and the new account later landed in new-family
 * setup.
 */
export const registerPage: CanMatchFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (auth.status() !== 'signed-in') {
    return true;
  }
  const token = router.currentNavigation()?.extractedUrl.queryParamMap.get('token');
  if (token) {
    inject(PendingInvitation).save(token);
    return router.createUrlTree(['/invitations/accept']);
  }
  return router.createUrlTree(['/']);
};

/**
 * "Who's using Parenthesis?" needs a registered device and nobody signed in (switching profiles signs out first). After
 * another parent signs out of someone else's shared device, this tab goes to sign-in instead (#405).
 */
export const pickerAvailable: CanMatchFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  switch (auth.status()) {
    case 'signed-in':
      return router.createUrlTree(['/']);
    case 'child':
      return router.createUrlTree(['/kid']);
    default:
      return auth.pickerOffered() || router.createUrlTree(['/sign-in']);
  }
};

/**
 * A signed-in parent without a family sets one up first, unless an invitation is waiting on this device: then they
 * answer it, so an invited co-parent joins the existing family instead of creating a second one (#211). The
 * invitation page never sends them back here in a loop: its "Not now" defers the invitation until a reload.
 */
export const hasFamily: CanMatchFn = async () => {
  // Inject before awaiting: the injection context ends at the first await.
  const auth = inject(AuthStore);
  const router = inject(Router);
  const pending = inject(PendingInvitation);

  // canMatch guards run in parallel; when no parent is signed in, `signedIn` redirects and this one stays out of it.
  if (auth.status() !== 'signed-in') {
    return true;
  }
  const families = auth.families() ?? (await auth.loadFamilies().catch(() => []));
  if (families.length > 0) {
    return true;
  }
  return router.createUrlTree([pending.waiting() ? '/invitations/accept' : '/welcome']);
};

/**
 * New-family setup is only for a signed-in parent with no family and no waiting invitation, however they get there
 * (a link, a return URL): a parent with a family goes home, and an invited one to their invitation first (#211).
 */
export const needsFamily: CanMatchFn = async () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  const pending = inject(PendingInvitation);

  if (auth.status() !== 'signed-in') {
    return true; // `signedIn` handles everyone else.
  }
  const families = auth.families() ?? (await auth.loadFamilies().catch(() => []));
  if (families.length > 0) {
    return router.createUrlTree(['/']);
  }
  return pending.waiting() ? router.createUrlTree(['/invitations/accept']) : true;
};
