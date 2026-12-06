import { HttpInterceptorFn } from '@angular/common/http';

/**
 * Sends every request that carries a body straight to the server, past the service worker (#847).
 *
 * iPhone Safari loses a file body when a service worker passes the request on: the server receives an empty upload
 * (seen on Shared Records, December 6, 2026). The worker only serves the app shell and never caches API responses
 * (ngsw-config.json has no data groups), so it has nothing to add to these requests. `ngsw-bypass` tells Angular's
 * worker not to handle them at all.
 */
export const bypassServiceWorkerForWrites: HttpInterceptorFn = (request, next) =>
  next(request.method === 'GET' || request.method === 'HEAD' ? request : request.clone({ setHeaders: { 'ngsw-bypass': 'true' } }));
