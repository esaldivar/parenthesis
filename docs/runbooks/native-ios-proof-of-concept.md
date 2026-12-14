# iOS proof of concept (ADR-0011)

How to build the Capacitor iOS shell and run the [ADR-0011](../adr/0011-native-app-authentication.md) checks on a
real iPhone. Synthetic data only: use test parents in invite-only test families, never real family details.

## What's in the shell

- `src/frontend/capacitor.config.json`: app ID `com.parenthesisfamily.app` (owner to confirm), web build in
  `dist/parenthesis/browser`, **CapacitorHttp on**. Angular's requests go out through native HTTP, so the session and
  antiforgery cookies live in the iOS cookie store.
- `src/frontend/ios/`: the Xcode project (Capacitor 9.2, Swift Package Manager, iOS 16+).
- `src/frontend/src/app/core/native/`: in the app only, `/api` and `/hubs` calls go to
  `https://dev.parenthesisfamily.com` with the `X-XSRF-TOKEN` header taken from `GET /api/antiforgery`. The website is
  unchanged.
- In the app, Sign out goes to sign-in, the service worker isn't registered, and Continue with Google is hidden until
  the proof of concept's second step.

## Build

Needs a Mac with Xcode 27 or later, Node 24, and an Apple Developer team for signing.

```bash
cd src/frontend
npm ci
npx ng build
npx cap sync ios
npx cap open ios   # Xcode: choose the team under Signing & Capabilities, pick the iPhone, Run
```

The tester's email must be on the development site's sign-up allowlist (`Identity__SignUp__AllowedEmails`).

## Known gaps in this shell

- Photos and attachment links load through the web view, which doesn't have the native session cookie, so they
  don't show yet (TODO.md). Check 8 tests upload and download through the API calls themselves.
- Chat's live updates (SignalR) aren't part of the proof of concept.
- Icon and splash are Capacitor's placeholders.

## Checks

Run checks 1–8 in the ADR's proof-of-concept table, then Google (check 9) once the app-return redirect exists. Record
each result (pass or fail, iOS version, date) on #644.
