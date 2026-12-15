import { bypassServiceWorkerForWrites } from './core/api/bypass-service-worker';
import { provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';
import { ApplicationConfig, inject, isDevMode, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { TitleStrategy, provideRouter, withComponentInputBinding, withNavigationErrorHandler } from '@angular/router';
import { routes } from './app.routes';
import { isNativeApp } from './core/native/native-app';
import { nativeApi } from './core/native/native-api';
import { AuthStore } from './core/auth/auth.store';
import { clearCalendarCacheOnWrite } from './core/cache/calendar-cache';
import { OfflineScheduleSync, refreshOfflineScheduleOnWrite } from './core/offline/offline-schedule-sync';
import { PageTitleStrategy } from './core/routing/page-title.strategy';
import { NavigationRecovery } from './core/routing/navigation-recovery';
import { installBottomNavClearance } from './shared/directives/overlay/bottom-nav-clearance';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // The API issues a readable XSRF-TOKEN cookie; Angular echoes it as X-XSRF-TOKEN on same-origin unsafe requests.
    // Any change sent to the server also clears the calendar's in-memory cache (#415) and refreshes the offline
    // schedule once it finishes (#815). Writes skip the service worker, which empties uploads on iPhone Safari (#847).
    // In the installed app only, `nativeApi` points API calls at the API origin and adds the antiforgery header (ADR-0011).
    provideHttpClient(
      withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' }),
      withInterceptors([nativeApi, bypassServiceWorkerForWrites, clearCalendarCacheOnWrite, refreshOfflineScheduleOnWrite]),
    ),
    provideRouter(routes, withComponentInputBinding(), withNavigationErrorHandler((error) => inject(NavigationRecovery).handle(error))),
    { provide: TitleStrategy, useClass: PageTitleStrategy },
    // Know who is signed in before the first route's guards run.
    provideAppInitializer(() => inject(AuthStore).initialize()),
    // Keeps the signed-in parent's upcoming pickups and drop-offs for offline use (#815).
    provideAppInitializer(() => inject(OfflineScheduleSync).start()),
    // The app shell (scripts, styles, fonts, icons) works without a connection, in a tab and as an installed app
    // (#815). API responses are never cached by the worker (ngsw-config.json has no data groups): the offline schedule
    // is the only data kept, and calendar changes always need the server. The installed app ships its shell with it, so
    // it doesn't register the worker (ADR-0011).
    provideServiceWorker('ngsw-worker.js', { enabled: !isDevMode() && !isNativeApp(), registrationStrategy: 'registerWhenStable:30000' }),
    // Nonmodal popups open above the phone layout's bottom navigation, never over it (#327).
    provideAppInitializer(() => installBottomNavClearance()),
  ],
};
