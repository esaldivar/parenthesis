# Security and privacy review: Sign in with Google (#642)

November 30, 2026. A review of the #642 change for the owner to accept before merge. It is a technical review, not
legal advice. Setup and behaviour: [google-sign-in.md](../runbooks/google-sign-in.md). Inventory:
[data-inventory.md](data-inventory.md).

**Status:** written by the implementing session. **Owner acceptance is still needed** before merge (tick below).

## What changed

- `POST /api/auth/google/start` and `/complete`: an OAuth code flow with PKCE that signs a person in with Google.
- `/api/auth/google/link/*`: proves an existing account (password or emailed link) before an explicit "Link Google".
- `GET`/`DELETE /api/auth/google` and `POST /api/auth/password`: Settings → Sign-in methods.
- `GET /api/auth/google/available`: whether the button is shown. Anonymous; it returns a single boolean.
- Google Calendar and Google Photos now also ask for `openid email`, record which Google account they used, and
  refuse a second service connected with a different account.

## Threats considered

| Threat | Mitigation | Evidence |
|---|---|---|
| Forged or replayed ID token | Server-side validation: Google's JWKS signature (RS256 only), issuer, audience = client id, expiry with 2-minute skew, nonce compared in fixed time | `GoogleSignInTests.A_sign_in_started_in_another_browser_or_with_a_forged_or_replayed_token_fails` |
| Login CSRF or a stolen callback link used in another browser | `state` encrypted with data protection, 10-minute lifetime, bound to a `__Host-` HttpOnly SameSite=Lax cookie by hash (Lax because Google's redirect back is cross-site; the value is random, grants nothing alone, and is checked on the same-origin `complete` POST); PKCE verifier kept inside the state | Same test; the cookie flags are asserted in `Asks_only_for_the_sign_in_scopes_…` |
| Account takeover through a Google account with someone else's email | An unverified email never creates or reaches an account. A verified email that matches an existing account is never linked automatically: the account's password (counted toward lockout) or a link sent to the account's own inbox must prove it, then "Link Google" | `An_unverified_Google_email_…`, `A_Google_email_matching_an_existing_account_never_reaches_it_…`, `Linking_can_be_proven_by_an_emailed_link_…` |
| Emailed link reused or forwarded | Identity token tied to the security stamp, wrapped in a 24-hour protected payload; linking rotates the stamp so it works once; it links but doesn't sign anyone in | `Linking_can_be_proven_by_an_emailed_link_that_still_asks_to_confirm_and_works_once` |
| One Google account linked to two parents | `(provider, sub)` is unique; a second link is refused (409) | `A_Google_account_linked_to_one_parent_cant_be_linked_to_another` |
| Lock-out by unlinking the only way in | Unlink is refused while the account has no password; a Google-only parent can add one; password recovery unchanged | `A_Google_only_parent_can_unlink_only_after_adding_a_password_…` |
| Sign-in widening Google access | Sign-in asks only `openid email profile`, `include_granted_scopes=false`, no offline access, and stores no Google token. Integrations keep their own consent | `Signing_in_with_Google_grants_no_integration_and_Calendar_stays_disconnected` |
| Integrations silently using a different account | Later services get `login_hint` for the shared account; a mismatched grant is revoked at once and refused (409) | `GoogleIntegrationAccountTests` |
| Changing the account affecting the co-parent or login | Connections are per parent and per family; disconnect affects only the caller's rows; login lives in Identity, apart from integrations | `GoogleIntegrationAccountTests` (co-parent isolation, login unaffected) |
| Revoked Google access | Sign-in keeps no Google tokens, so revocation only means Google asks again next time. Integrations already move to "needs reconnecting" on `invalid_grant` | Existing Calendar and Photos revocation tests |
| Token or code leaking into logs | The sign-in HttpClient has no request logging; problems carry no token text; the code leaves the address bar before the API call | Code review: `IdentityModule.cs`, `GoogleSignInException` |
| Account existence disclosure | "LinkRequired" reveals that an account exists only to someone who has just proven control of that verified Google email, the same address the account uses. Password sign-in still answers every failure the same way | Design decision, recorded here |
| Session handling | The same `__Host-parenthesis` cookie and antiforgery as a password sign-in (ADR-0004). The shared-device binding is applied as in `LoginAsync` | `A_new_parent_…` (session works on `/api/me`) |
| Tenant isolation | No new family-scoped data. Integration routes still check family membership and the parent role; the account check only adds restrictions | Existing Calendar and Photos authorization tests |

## Residual risks and follow-ups

- Connections made before #642 have no recorded Google account, so the "same account" rule starts only when one of
  them reconnects. This is accepted; the next connect records it.
- An integration's ID token is read without a signature check, because it comes straight from Google's token
  endpoint over TLS in exchange for this server's code and secret (OpenID Connect Core 3.1.3.7). The audience is still
  checked. The sign-in flow validates fully.
- Real-Google verification is listed in the runbook and TODO.md (consent screen, test users).
- Data protection keys are not yet encrypted with Key Vault (existing TODO.md item); the state and link payloads
  depend on them as the Calendar tokens already do.

## Owner acceptance

- [ ] Owner has read this review and accepts the residual risks (record the decision and date here and on #642).
