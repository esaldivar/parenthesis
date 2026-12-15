import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { NativeApp } from './native-app';

export const ANTIFORGERY_HEADER = 'X-XSRF-TOKEN';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'TRACE']);

/**
 * In the installed app only (ADR-0011): sends `/api` and `/hubs` calls to the API's origin instead of the app's own
 * `capacitor://localhost`, and adds the antiforgery header that Angular can't read from a cookie there. The website is
 * untouched: its requests stay relative and Angular's own XSRF support handles them.
 */
export const nativeApi: HttpInterceptorFn = (request, next) => {
  const native = inject(NativeApp);
  if (!native.isNative || !isApiPath(request.url)) return next(request);

  const token = native.antiforgeryToken;
  const outgoing = request.clone({
    url: native.apiOrigin + request.url,
    setHeaders: token && !SAFE_METHODS.has(request.method) ? { [ANTIFORGERY_HEADER]: token } : {},
  });
  const issuesToken = request.url === '/api/antiforgery';
  return next(outgoing).pipe(
    tap((event) => {
      if (issuesToken && event instanceof HttpResponse) native.rememberAntiforgeryToken(event.headers.get(ANTIFORGERY_HEADER));
    }),
  );
};

function isApiPath(url: string): boolean {
  return url.startsWith('/api/') || url === '/api' || url.startsWith('/hubs/');
}
