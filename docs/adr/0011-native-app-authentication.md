# ADR-0011: Authentication in the Capacitor iOS and Android apps

- **Status:** Proposed. The owner chose Option 1 on December 14, 2026; this becomes Accepted once the iPhone proof of
  concept below passes. ADR-0004 stays in force for the website.
- **Date:** 2026-12-14
- **Tracking:** #644 (M6 Epic B). Related: #642 (Sign in with Google), #878 (Terms acceptance), #879 (TestFlight readiness), #838 (private production).
- **Builds on:** [ADR-0002](0002-tenant-isolation.md) (tenant isolation), [ADR-0004](0004-cookie-authentication.md) (cookie auth),
  [ADR-0006](0006-profiles-pins-and-child-devices.md) and [ADR-0007](0007-shared-devices-and-parent-pins.md) (shared devices, PINs).
- **Code traced:** `develop` at `bc29f8a` (includes #880 and #885). Line numbers are as of that commit.

## Context

The Angular app (Angular 22) and the API run on one origin. Auth depends on that in several places:

| Area | What the code does | Where |
|---|---|---|
| Session cookie | `__Host-parenthesis`: HttpOnly, Secure, `SameSite=Strict`, 14-day sliding expiry, answers 401/403 instead of redirecting | `src/backend/Modules/CoParent.Modules.Identity/IdentityModule.cs:23,74-87` |
| Per-request session checks | Parent sessions get Identity's security-stamp check. A session tied to a shared device is checked against that device on every request. Child sessions are re-validated on every request. | `IdentityModule.cs:93-116,144-153`; `Modules/CoParent.Modules.Families/Infrastructure/SharedDevices.cs:62-68` |
| Shared-device binding | The `parenthesis:shared_device` claim is kept when the security stamp refreshes | `IdentityModule.cs:63-72` |
| Email and password | `POST /api/auth/login`: one 401 for every failure, lockout after 5 tries, then `SignInWithClaimsAsync(isPersistent: true)` plus the device claim | `Endpoints/AuthEndpoints.cs:153-182` |
| Register | Requires the current `TermsVersion` (#878). Duplicate emails get 202, like success. Invite-only allowlist. | `AuthEndpoints.cs:61-147`; `IdentityModule.cs:176-192` |
| Sign-out | `POST /api/auth/logout` calls `SignOutAsync` (deletes the cookie) and is allowed for child sessions | `AuthEndpoints.cs:51,188-192` |
| CSRF | Every unsafe `/api` request needs an antiforgery token. `GET /api/antiforgery` sets a readable `XSRF-TOKEN` cookie (`__Host-parenthesis-af`, Strict). Angular echoes it as `X-XSRF-TOKEN`. | `src/backend/CoParent.Api/Hosting/AntiforgeryExtensions.cs:16-22,29-44,50-70`; `Program.cs:100-102`; `src/frontend/src/app/app.config.ts:20-23` |
| Re-fetching the token | The SPA fetches a fresh token at startup and after every sign-in or sign-out | `src/frontend/src/app/core/auth/auth.store.ts:94-114,117-122,128-132,248-260` |
| API URLs | All relative (`/api/...`) | `src/frontend/src/app/core/api/api.ts:1087-1140` |
| Tenant isolation | Family routes resolve an active membership, or return 404. Child sessions are held to their own family. Every authorized endpoint is closed to children unless opted in. | `Program.cs:88,100-102`; `Hosting/TenantGate.cs:32-69,76-93` |
| Device cookie | `__Host-parenthesis-device`: HttpOnly, Strict, server-checked expiry and revocation | `Modules/CoParent.Modules.Families/Infrastructure/DeviceCookie.cs:11,25-33` |
| Google sign-in (#642) | Server-side code flow with PKCE, a nonce and encrypted state, bound to the browser by `__Host-parenthesis-google` (`SameSite=Lax`, 10 minutes). Redirect is `{PublicBaseUrl}/sign-in/google`. The ID token audience is the web client only. A new account goes through `TermsRequired` and `POST /api/auth/google/accept-terms`. | `Endpoints/GoogleSignInEndpoints.cs:92-131,161-182,206-211,229-235,287-293,309-350,698`; `Infrastructure/GoogleSignIn.cs:29-40,138-146` |
| Google in the SPA | The app sends the browser to Google with `document.location.assign`. The callback page clears `code` and `state` from the URL, then POSTs them to `/complete`. | `src/frontend/src/app/core/navigation/open-external.ts:5-10`; `features/auth/pages/google-callback-page/google-callback-page.component.ts:167-176,254-290` |
| Realtime | SignalR at relative `/hubs/chat`. The hub refuses any `Origin` whose host differs from the API's. | `src/frontend/src/app/core/chat/chat.store.ts:25-26`; `Modules/CoParent.Modules.Messaging/Infrastructure/Realtime/HubOriginCheck.cs:12-34`; `Program.cs:85` |
| Offline shell | Angular service worker (`ngsw`) | `app.config.ts:33` |

A Capacitor app runs its bundled build from `capacitor://localhost` (iOS) or `https://localhost` (Android). Every `/api` and `/hubs` call then becomes cross-origin. Relative URLs would point at the app itself. Angular adds the XSRF header only to same-origin requests. Strict cookies set by the API are third-party cookies to the WebView. The hub refuses the app's `Origin`. Google refuses OAuth inside embedded web views.

### Gaps between the docs and the code

1. **The M6 plan says Sign in with Google is "Not built"** (`docs/planning/m6-google-and-native-mobile.md:17`). It is built and gated behind configuration (`GoogleSignInEndpoints.cs`, `GoogleSignIn.cs:40`), although issue #642 is still open.
2. **ADR-0004 says a bearer scheme "can be added as a second scheme without changing the SPA"** (`docs/adr/0004-cookie-authentication.md:16`). In practice, the antiforgery filter covers all of `/api` (`Program.cs:100-102`). The shared-device and child checks live in the cookie's `OnValidatePrincipal` (`IdentityModule.cs:93-116`). A bearer scheme would have to rebuild both.
3. **ADR-0004 says the cookie is "re-validated on security-stamp change."** That is true, but the check runs at Identity's default interval: no `ValidationInterval` is set anywhere in `src/backend`, and the default is 30 minutes (**verify** for .NET 10). Sign-out deletes the cookie without revoking it on the server (`AuthEndpoints.cs:188-192`). A copied cookie stays valid until it expires or the security stamp changes. This is true on the web today.
4. **The logout endpoint's comment says sign-out "goes back to 'Who's using Parenthesis?'"** (`AuthEndpoints.cs:184-187`). ADR-0007 (#854) says sign-out goes to the home page. The comment is stale.
5. **The M6 plan says separate web, iOS and Android OAuth clients** (`m6…md:36`). The server accepts only the web client as an ID-token audience (`GoogleSignIn.cs:31,144`). Native Google SDK clients would need server changes. The recommended option avoids that.
6. **No Content-Security-Policy was found** in the repository: no header and no meta tag. ADR-0004's XSS argument is weaker without one. A response could still be set outside the repo (**verify** on the deployed site). This matters more for Options 2 and 3.
7. **The Google binding cookie is `SameSite=Lax`** (`GoogleSignInEndpoints.cs:171-181`). The comment justifies it, but ADR-0004 doesn't mention it.

## Options

### Option 1: Native HTTP with a native cookie store (cookie sessions and antiforgery kept)

The bundled app turns on `CapacitorHttp`. That patches `fetch` and `XHR`, so Angular's `HttpClient` requests go out through the platform's native HTTP stack. Cookies live in the native cookie store, which JavaScript can't read. A small interceptor that runs only in the native build adds the API base URL and the antiforgery header.

| Concern | How it works |
|---|---|
| Login | Unchanged `POST /api/auth/login`. The `Set-Cookie` lands in the native store. Terms on register are unchanged. |
| Renewal and expiry | Same 14-day sliding cookie. A 401 sends the user to sign-in, as on the web. |
| Logout and revocation | Unchanged endpoint. The native store applies the delete. Device revoke, expiry, an archived child and security-stamp changes behave as on the web, because the same `OnValidatePrincipal` runs. |
| Google | The app calls `/start` through native HTTP, so the binding cookie is in the native store. It opens Google in `ASWebAuthenticationSession` (iOS) or Custom Tabs (Android). Google redirects to an app-return URL on the API (new, see below), which sends a 302 to `parenthesis-auth://google?code&state`. The app POSTs `code` and `state` to `/complete` through native HTTP, with the binding cookie. The existing PKCE, nonce, state, verified-email, linking and `TermsRequired`/`accept-terms` logic runs unchanged. The web client stays the token audience. |
| Shared device | The device cookie sits in the native store, so a phone or iPad behaves like a shared browser. The picker, PINs, Switch profile, #405 behavior and Stop sharing are all unchanged. |
| CSRF and cross-origin | Native requests carry no browser `Origin` and no ambient cookies from other sites, so classic CSRF doesn't apply. The antiforgery check still runs, which keeps the server unchanged. The API needs no CORS, because the WebView never makes cross-origin XHR itself. |

**Changes**

- **Backend (small, no authorization changes):**
  - `GET /api/antiforgery` also returns the request token in a response header or body, because the WebView can't read the native cookie.
  - A Google app-return path: the state remembers which redirect URI was used, the token exchange uses that one, and a 302 forwards to the app scheme. Register the new redirect URI on the web client.
  - SignalR: allow the native origins in `HubOriginCheck`, or use the long-polling transport through native HTTP. Decide in the build phase. Not part of the proof of concept.
- **Web app:**
  - A native-only interceptor for the base URL and XSRF header.
  - Swap `OPEN_EXTERNAL` for the native auth session in the Google button.
  - Turn the service worker off in native builds.
  - In the app, sign-out goes to sign-in, not to the public home page.
- **Native shell:**
  - Capacitor iOS and Android projects with `CapacitorHttp` enabled.
  - A small plugin for `ASWebAuthenticationSession` with a custom-scheme callback (**verify** whether an existing maintained plugin fits).
  - Store "Is this a shared device?" in Capacitor Preferences, because iOS can evict WebView storage.

**Tenant isolation:** unchanged. It is the same principal, the same `TenantGate`, child gate, EF filters and interceptor.

### Option 2: Mobile-only token flow (access token plus refresh token in Keychain or Keystore)

| Concern | How it works |
|---|---|
| Login | A new `POST /api/mobile/token` (password or Google) returns a short-lived access token (for example 10 minutes) and a rotating refresh token. The refresh token goes in Keychain or Keystore; the access token stays in JavaScript memory. |
| Renewal and expiry | Refresh on 401 or before expiry. Refresh tokens are rotated and reuse is detected. A server-side refresh-token table is needed. |
| Logout and revocation | Revoke the refresh-token family on the server. This is better than cookies today, because the session really ends. Device revoke, stamp change and lost membership must revoke the tokens and also be checked on every access-token use. |
| Google | Either the same app-return hop returns tokens instead of a cookie, or the native Google SDK is used with iOS and Android clients. The SDK route means the server accepts several ID-token audiences (`GoogleSignIn.cs:144`). |
| Shared device | The device token moves from a cookie into Keychain and is sent as a header. Child sessions, the `shared_device` claim and PIN sign-in all need token versions. |
| CSRF and cross-origin | Bearer tokens aren't sent automatically, so antiforgery would be skipped for bearer requests. The global filter (`Program.cs:100-102`) needs a scheme-aware exception. SignalR needs `access_token` in the query string, which then must be kept out of logs. CORS is needed if the WebView calls the API directly. |

**Changes:**

- **Backend (large and security-sensitive):** a second auth scheme, a token store, rotation, and revocation hooks in device, membership, child and password paths. `OnValidatePrincipal` would be duplicated for bearer, along with the antiforgery exception, hub auth and log scrubbing.
- **Web app:** a token interceptor and a refresh queue.
- **Native shell:** secure storage.

**Tenant isolation:** the gate and filters are unchanged, but every protection that lives in cookie validation today must be rebuilt and tested a second time. That is the main risk.

### Option 3: Load the hosted site in the Capacitor shell (`server.url`)

| Concern | How it works |
|---|---|
| Login, renewal, logout, CSRF | Unchanged. The WebView is same-origin with the API, and WKWebView or Android WebView keeps the cookies. |
| Google | Still can't run inside the WebView. It needs the same system-browser plus app-return hop, after which the WebView loads `/sign-in/google?code&state`, so the binding cookie in the WebView's store matches. |
| Shared device | Unchanged: it behaves like a browser. |
| Offline and native features | The shell comes from the network. The service worker in WKWebView needs App-Bound Domains (**verify**). The #815 offline schedule at a cold start with no signal is at risk. Native plugins are exposed to a remote origin, which needs tight `allowNavigation` settings. |

**Changes:** almost none in the backend or web app beyond the Google hop.

**Risks:**
- Capacitor's documentation says `server.url` and `allowNavigation` are "not intended for use in production".
- App Store guideline 4.2 risks rejection as a thin website wrapper (**verify** the current wording).
- Every web deploy changes the app without review.

## Comparison

| | Option 1: native HTTP and cookies | Option 2: tokens | Option 3: hosted site |
|---|---|---|---|
| Server authorization unchanged (M6 acceptance) | Yes | No, re-implemented for bearer | Yes |
| Backend change | Small (3 items) | Large | Google hop only |
| XSS exposure of session | HttpOnly in the native store | Access token in JavaScript memory | HttpOnly in the WebView |
| Real server-side logout | Same as web (gap 3) | Yes | Same as web |
| Offline and native fit | Good | Good | Poor |
| Store review risk | Normal | Normal | High (4.2) |
| Unknowns | Native cookie persistence and SameSite handling on iOS and Android; uploads and blobs through `CapacitorHttp` | Token design effort | Review and offline |

## Decision (recommended)

**Adopt Option 1.** Keep Parenthesis's own cookie session and antiforgery for the native apps, sent through Capacitor's native HTTP and native cookie store. Add the three small backend changes listed under Option 1. No server authorization, tenant, shared-device or PIN logic changes.

**Fallback:** if the proof of concept fails on cookie persistence, `SameSite=Strict` delivery, or uploads, move to Option 2 with a separate ADR. Do not use Option 3 for store builds.

```mermaid
sequenceDiagram
    participant App as Capacitor app (WebView + native HTTP)
    participant Jar as Native cookie store
    participant API as Parenthesis API
    participant G as Google (system browser session)
    App->>API: POST /api/auth/google/start (native HTTP)
    API-->>Jar: Set-Cookie __Host-parenthesis-google (binding)
    API-->>App: Google authorize URL (app-return redirect URI)
    App->>G: Open ASWebAuthenticationSession / Custom Tab
    G->>API: GET app-return URL ?code&state
    API-->>G: 302 parenthesis-auth://google?code&state
    G-->>App: Session completes with code + state
    App->>API: POST /api/auth/google/complete (binding cookie from Jar)
    API-->>Jar: Set-Cookie __Host-parenthesis (session)
    App->>API: GET /api/antiforgery -> token in body/header
    App->>API: Unsafe calls with X-XSRF-TOKEN + session cookie
```

### Tradeoffs we accept

- Sign-out stays client-side cookie deletion with security-stamp revocation, as on the web today (gap 3). Server-side session revocation for web and app together is a separate decision.
- The app depends on `CapacitorHttp` behavior, including multipart uploads and file downloads. The proof of concept must test those before the build phase relies on them.
- SignalR needs one of two small changes (the origin allowlist or long polling).

### Assumptions to validate (proof of concept)

- **A1:** iOS `HTTPCookieStorage` and Android `CookieManager`, as used by Capacitor, keep a persistent `__Host-`, `SameSite=Strict` cookie across an app kill and relaunch, and send it on native requests to the API host.
- **A2:** Native requests don't send an `Origin` that the server rejects, and Strict cookies are sent even though the request starts from the `capacitor://` page.
- **A3:** Google allows its web OAuth client in `ASWebAuthenticationSession` and Custom Tabs, with an https redirect that 302s to a custom scheme (**verify** Google's native-app policy).
- **A4:** Internal TestFlight builds need no App Review, so guideline 4.8 (Sign in with Apple) does not block the first private build (**verify**).
- **A5:** Antiforgery tokens stay valid when sent as a header next to native-store cookies.

## Consequences

- (+) M6 acceptance holds: "server-side authorization is unchanged."
- (+) One session model for web and app; the shared-device and PIN rules carry over as they are.
- (−) Behavior depends on Capacitor's native HTTP layer, so it is pinned and tested on real devices.
- (−) The Google redirect URIs gain an app-return path that must be kept in sync per environment.

## Owner decisions (December 14, 2026)

1. **Approach:** Option 1, native HTTP with the native cookie store.
2. **Proof-of-concept backend:** the development site (invite-only, synthetic data). Private production stays with #838 and #879.
3. **Google sign-in:** the second step of the proof of concept, after the email sign-in criteria pass.
4. **Sign out in the native apps** goes to the sign-in page. The website keeps going to the home page (#854). Shared-device rules are unchanged.
5. **Server-side sign-out revocation** (gap 3) is deferred for web and app together. It is tracked in [TODO.md](../../TODO.md).

## Proof of concept (decides Accepted or the Option 2 fallback)

On Eric's iPhone against the development site, with synthetic parents in two synthetic families:

| # | Check | Pass |
|---|---|---|
| 1 | Email sign-in | `/api/me` answers; a write succeeds with antiforgery; no session cookie readable from JavaScript |
| 2 | Wrong password | Same generic 401 and lockout as the web |
| 3 | Relaunch (force-quit, and after a phone restart) | Still signed in; the first write after launch succeeds |
| 4 | Session expiry or device revoke | Next request is 401; the app shows sign-in and no family data |
| 5 | Logout | Relaunch is signed out; the session cookie is gone from the native store; offline schedule cleared |
| 6 | Account switch on a shared device | The second parent sees only their family; the other family's routes are 404; no picker tile for the other parent (#405) |
| 7 | Child PIN | Child session; parent-only endpoints 403 |
| 8 | Event photo upload, PDF download | Both work through native HTTP |
| 9 | Google (second step) | System auth sheet, back to the app, `TermsRequired` → accept-terms for a new account, cancel is clean |
| 10 | Cellular and Wi-Fi | The backend is reachable on both |

Checks 1–7 pass: accept this ADR. Check 3 or 6 fails: write the Option 2 ADR. Check 8 fails: a build-phase item.

## Dependencies for the first private iPhone build (#879)

- An approved path from the iPhone to the backend (#838). The development site covers the proof of concept only.
- Universal Links and https auth callbacks need Apple's CDN to fetch `apple-app-site-association` from a public host,
  so the app-return hop uses a custom scheme instead.
- App Transport Security needs a publicly trusted TLS certificate on the backend.
- Google: the app-return redirect URI on the web client and the tester as a test user (Testing mode).
- Apple Developer Program, bundle ID, signing, App Store Connect record and export-compliance answer (owner).
- A Mac with an Xcode version that the chosen Capacitor release supports (**verify** against the build Mac).
- Sign in with Apple (guideline 4.8) applies at App Review, not internal TestFlight (**verify**); it blocks external
  testing if Google sign-in ships on iOS.
