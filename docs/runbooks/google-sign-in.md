# Sign in with Google and the shared Google integration account (#642)

Parents can choose **Continue with Google** on the sign-in and registration pages, beside email and password. The
feature is **off until `GoogleSignIn__ClientId` and `GoogleSignIn__ClientSecret` are set**. Until then the button
isn't shown and nothing calls Google. `GoogleSignIn__Enabled=false` turns it off again while keeping the client.

Security review: [docs/privacy/google-sign-in-review-642.md](../privacy/google-sign-in-review-642.md).

## How it works

- **Scopes:** only `openid email profile`, with `include_granted_scopes=false` and no offline access. Signing in
  never grants Google Calendar, Google Photos or any other Google access.
- **Flow:** the OAuth authorization-code flow with PKCE (S256), a nonce and an encrypted `state` that expires after
  10 minutes. The state is bound to the browser that started it by the `__Host-parenthesis-google` cookie (HttpOnly,
  Secure, SameSite=Lax because Google's redirect back is a cross-site navigation; it holds only a random value and is
  checked on the same-origin `complete` request), so a callback link can't be used in another browser. Google sends the person back to
  `{App:PublicBaseUrl}/sign-in/google`. The page drops the code from the address bar and finishes through the API.
- **ID token:** validated on the server with Google's published keys (cached for an hour, fetched again for a new key
  id). It checks the RS256 signature, the issuer (`https://accounts.google.com` or `accounts.google.com`), the
  audience (this client id), expiry (2-minute skew) and the nonce (a fixed-time comparison). An unverified Google
  email never creates or reaches an account.
- **Session:** after Google, the person gets the same `__Host-parenthesis` cookie and antiforgery tokens as a
  password sign-in (ADR-0004). Google's tokens are never stored and never used as a session.
- **New parents:** a verified Google email with no Parenthesis account becomes a new account with a confirmed email
  and no password. The `SignUp` allow-list still applies. The new parent then goes through the same family and
  co-parent onboarding as an email sign-up.
- **Existing accounts:** a matching email is **never linked automatically**. The person must enter the account's
  password, or ask for a link emailed to the account's address (24 hours, works once), and then choose **Link
  Google**. The emailed link doesn't sign anyone in. Linking rotates the account's security stamp, which ends other
  sessions and spends the emailed link.
- **Settings → Sign-in methods:** a parent can link Google (through the same proof and confirmation), unlink it
  only while they have a password, and add a password if Google is their only way in. Password recovery ("Forgot
  your password?") is unchanged.

## Shared Google integration account

Each parent's Google integrations (Calendar, Photos) use **one** Google account, chosen separately from how they sign
in. The account is set in **Settings → Integrations**.

- Each service still asks for its own scope when the parent turns it on, plus `openid email` so Parenthesis knows
  which account was used. Signing in with Google never turns an integration on.
- The first service suggests the parent's sign-in Google account (`login_hint`) and lets them pick another
  (`prompt=consent select_account`). Later services require the same account (`login_hint` and `prompt=consent`).
  If Google returns a different account, the new grant is revoked at once and the connection is refused (409).
- **Change account** and **Disconnect account** explain their effects first. Then they stop each connected service
  for the old account and revoke its access. Nothing in Google is deleted: the "Parenthesis Family" calendar and the
  exported photos stay there. After a change, the parent connects each service again and chooses the new account.
- Only the parent's own connections change. Their sign-in and the co-parent's connections are untouched.
- Connections made before #642 have no recorded account, so no account is required until they reconnect.

## Owner setup in Google Cloud

1. Use the existing OAuth web client (the one Google Calendar and Photos use) or create one for sign-in.
2. Under **Authorized redirect URIs**, add `{App__PublicBaseUrl}/sign-in/google` for each environment: the
   development site, production, and the local address you use (for example `https://localhost:4200/sign-in/google`).
   It must match exactly. No JavaScript origins are needed.
3. On the **OAuth consent screen**, check that the `openid`, `email` and `profile` scopes are listed. They're
   non-sensitive, so no extra verification is needed for them.
4. While the app is in **Testing**, add each tester's Google account under **Test users**.
5. Store the secret and set the client id (same variables as [the Azure runbook](azure-environments.md)). If it's
   the same client as Google Calendar, the existing secret can be referenced instead of adding a new one:

```bash
az keyvault secret set --vault-name $KV -n google-sign-in-client-secret --value "<the client secret>"
az containerapp secret set -g $RG -n ca-parenthesis-$ENV \
  --secrets "google-sign-in-client-secret=keyvaultref:https://$KV.vault.azure.net/secrets/google-sign-in-client-secret,identityref:system"
az containerapp update -g $RG -n ca-parenthesis-$ENV --set-env-vars \
  GoogleSignIn__ClientId="<the client id>" \
  GoogleSignIn__ClientSecret=secretref:google-sign-in-client-secret
```

Locally: `dotnet user-secrets set GoogleSignIn:ClientId "<id>"` and `GoogleSignIn:ClientSecret "<secret>"`. Never
paste the secret into chat, issues or commits.

## Verification still to do with real Google accounts

The automated tests use a fake Google that signs real RS256 tokens. These need checking against Google itself, on the
development site, with synthetic test accounts:

- [ ] Google's consent screen for sign-in shows only name, email and profile picture, never Calendar or Photos.
- [ ] A new test account signs up with Google and lands on "Set up your family".
- [ ] An existing email/password test account is offered linking, and links only after the password (and, separately,
      the emailed link) and "Link Google".
- [ ] A Google-only account can't unlink until it adds a password; afterwards both ways in work.
- [ ] Connecting Calendar and then Photos with a different Google account is refused, and the refused grant no
      longer appears under the test account's third-party access.
- [ ] Revoking Parenthesis's access in the Google account doesn't affect signing in to Parenthesis with a password,
      and the integrations ask to reconnect.
