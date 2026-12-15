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

## Build on GitHub (owner decision, December 14, 2026)

The project's own Mac (Intel, macOS 13) can't run Xcode 27, so the app is built by the **iOS build** workflow
(`.github/workflows/ios-build.yml`) on GitHub's `xcode-27` runner. It runs by hand (Actions, iOS build, Run
workflow; GitHub offers that only once the workflow is on `main`), and as an unsigned compile check on PRs that change
`src/frontend/ios/`, the Capacitor config or the workflow, because macOS minutes cost about ten times Linux minutes from the shared Actions allowance (about $0.062 a
minute; GitHub Free includes $12 a month across all Actions use, **verify** on the billing page).

- **Upload unticked:** an unsigned compile check. Needs no secrets.
- **Upload ticked:** archives with Xcode's automatic signing, through an App Store Connect API key, and uploads the
  build for internal TestFlight testers only. The build number is the workflow's run number.

### One-time owner setup for TestFlight

1. Apple Developer Program membership (owner).
2. Confirm the bundle ID `com.parenthesisfamily.app`, register it under Identifiers, and create the app record in App
   Store Connect with it. The ID can't change after the first upload.
3. App Store Connect, Users and Access, Integrations: create a **Team** API key whose role can manage signing (Admin
   for cloud-managed certificates, **verify**). Download the `.p8` file once.
4. GitHub, Settings, Environments: create `testflight` with **Required reviewers: esaldivar**, then add:
   - variable `APPLE_TEAM_ID` (Membership details),
   - secrets `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID` and `APP_STORE_CONNECT_KEY` (the whole `.p8`
     text).
5. After the first upload, answer export compliance in App Store Connect, and add yourself as an internal tester.

## Build on a Mac (optional)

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
