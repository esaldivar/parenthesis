import { Injectable, InjectionToken, inject } from '@angular/core';

/**
 * Where the installed iOS app sends its API calls (ADR-0011). The proof of concept uses the development site, which is
 * invite-only with synthetic data (owner decision, December 14, 2026). The website never uses this: it stays same-origin.
 */
export const NATIVE_API_ORIGIN = new InjectionToken<string>('NATIVE_API_ORIGIN', {
  factory: () => 'https://dev.parenthesisfamily.com',
});

/** True inside the Capacitor app, whose native runtime defines `window.Capacitor` before the app starts. */
export const IS_NATIVE_APP = new InjectionToken<boolean>('IS_NATIVE_APP', { factory: () => isNativeApp() });

export function isNativeApp(): boolean {
  const capacitor = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return capacitor?.isNativePlatform?.() === true;
}

/**
 * The installed app's view of the API (ADR-0011, Option 1). Requests go through Capacitor's native HTTP, so the session
 * and antiforgery cookies live in the native cookie store, out of the web view's reach. The app keeps only the
 * antiforgery request token, which the API also sends as a response header, in memory.
 */
@Injectable({ providedIn: 'root' })
export class NativeApp {
  readonly isNative = inject(IS_NATIVE_APP);
  readonly apiOrigin = inject(NATIVE_API_ORIGIN);
  private requestToken: string | null = null;

  get antiforgeryToken(): string | null {
    return this.requestToken;
  }

  rememberAntiforgeryToken(token: string | null): void {
    if (token) this.requestToken = token;
  }
}
