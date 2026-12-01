# Sign in with Google: review screenshots (#642)

Captured November 30, 2026 from a local Release build with a synthetic family (Dad and Mom with Kai), in Chromium at
desktop (1280 × 800) and phone (390 × 844) sizes, light and dark. No Google client was configured, so the Google-facing
API answers were supplied by the browser (as in `tests/e2e/specs/m5-design-refresh/google-sign-in.spec.ts`) to show:

- `sign-in-*`: "Continue with Google" beside email and password, with what Google shares.
- `link-required-*`: back from Google with an email that already has an account: password or emailed link first.
- `settings-sign-in-methods-*`: a Google-only parent: Unlink is unavailable until a password is added.
- `settings-integrations-change-*`: the shared Google account and the "Change account" confirmation. On the phone the
  element screenshot is stitched under the fixed bottom navigation, which isn't how the page scrolls.

All emails are synthetic `example.test` addresses. The Google "G" mark on the button follows Google's sign-in button
guidance; the Parenthesis brand is unchanged.
