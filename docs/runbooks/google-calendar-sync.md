# Google Calendar copy: Google Cloud setup (#386)

Each parent can choose, in **Settings → Google Calendar**, to have the family's confirmed events copied to a separate
**"Parenthesis Family"** calendar in their own Google account. It's one way: Parenthesis never reads a Google calendar
and never brings anything from Google into the family calendar. The feature is **off until `GoogleCalendar__ClientId`
and `GoogleCalendar__ClientSecret` are set**; until then Settings says it isn't available yet.

Owner decisions (October 30, 2026): the option lives under Settings, not on the calendar; one way only; the narrowest
scope; refresh tokens encrypted at rest and never logged; Google's free quota.

## How it works
- **Calendar data scope:** `https://www.googleapis.com/auth/calendar.app.created`. Parenthesis can make secondary calendars
  and manage the ones it made. It can't see the parent's other calendars or their events. Since #642 it also
  asks for `openid email`, only so Parenthesis knows which Google account was connected: every Google integration a
  parent turns on must use the same account (see [google-sign-in.md](google-sign-in.md)). This is separate from
  signing in with Google and grants no other access.
- **Connecting:** the OAuth authorization-code flow with PKCE. The `state` is encrypted, expires after 10 minutes and
  only works for the parent who started it, in that family. Google sends the parent back to
  `{App:PublicBaseUrl}/settings/google-calendar`, and the page finishes connecting through the API (same-origin
  cookie and antiforgery, as for everything else). Parenthesis then makes the "Parenthesis Family" calendar in the
  family's time zone.
- **Each parent chooses what's copied** (owner decision, October 30, 2026): in the "Events to copy" list they choose the
  kinds of event they want (parenting time, family events, school, medical, dental, activities, birthdays,
  holidays, other, their own unavailable time, the co-parent's unavailable time). Everything except the co-parent's
  unavailable time is chosen at first. Leaving a kind out removes those events from their Google calendar on the next
  pass. The choice is theirs alone and is kept when they reconnect.
- **What's copied:** confirmed events only, with their confirmed values. A request waiting for approval, or a change
  waiting on a confirmed event, isn't copied until both parents agree. The other parent's unavailable time shows as
  "Unavailable" with no place or notes, as in Parenthesis. Children's names aren't sent.
- **When:** a background worker copies changes every minute (and straight after connecting), only what changed since
  the last copy. Events from 30 days ago to about 13 months ahead are kept up to date; Google keeps older copies as
  they were. A parent's first copy of a busy calendar is spread over a few minutes (200 writes per parent per pass).
  While the app is scaled to zero nothing runs; changes are copied once it's awake, which it is whenever someone is
  using it.
- **Stopping:** if the parent removes Parenthesis's access in their Google account, or deletes the calendar in Google,
  copying stops and Settings asks them to reconnect. **Disconnect** removes the "Parenthesis Family" calendar from
  their Google account and revokes the access. If a parent deletes their Parenthesis account or leaves the family,
  their connection and token are deleted; the calendar stays in their Google account for them to delete.
- **Tokens:** the refresh token is encrypted with ASP.NET Core data protection (purpose
  `CoParent.Calendar.GoogleCalendar.RefreshToken.v1`) and stored in `calendar.google_connections`. Access tokens live
  in memory only. Neither is logged: the Google HttpClient has no request logging, and Google errors are logged with
  their status code only. Until the data-protection key ring is encrypted with a Key Vault key (TODO.md, Platform
  hardening), the token encryption protects against a leak of that table on its own, not of the whole database.

## 1. Google Cloud (owner, in the Google Cloud console)
Use the existing project `parenthesis-dev` for development. Production can use the same project or its own.

1. **APIs & Services → Library**: enable **Google Calendar API**.
2. **APIs & Services → OAuth consent screen** (now called **Google Auth Platform**):
   - **User type: External.** Publishing status stays **Testing** for development.
   - App name **Parenthesis**, support email and developer contact: the owner's address.
   - **Authorized domains:** `parenthesisfamily.com`.
   - **Data access → Add scopes:** add `.../auth/calendar.app.created` ("Make secondary Google calendars, and
     see, create, change, and delete events on them") and the `openid email` identity scopes used for account matching.
   - **Audience → Test users:** add each Google account that will try it (up to 100 while unverified). They'll see an
     "unverified app" warning first; that's expected in Testing.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type **Web application**, name e.g. `parenthesis-dev-calendar`.
   - **Authorized redirect URIs:** `https://dev.parenthesisfamily.com/settings/google-calendar` (and, for local work,
     `https://localhost:4200/settings/google-calendar`). Production adds `https://parenthesisfamily.com/settings/google-calendar`
     or whatever `App__PublicBaseUrl` is there. It must match exactly.
   - No JavaScript origins are needed: the browser never talks to Google's APIs.
   - Copy the **client ID** and **client secret**. Never paste the secret into chat, issues or commits.
4. **Quotas:** nothing to change. The Calendar API is free, and its default quotas (on the API's **Quotas** page) are
   far above what a few families use.

## 2. Development site (owner, Azure CLI or Cloud Shell)
Same variables as [the Azure runbook](azure-environments.md) (`ENV=dev`, `$RG`, `$KV`).

```bash
az keyvault secret set --vault-name $KV -n google-calendar-client-secret --value "<the client secret>"
az containerapp secret set -g $RG -n ca-parenthesis-$ENV \
  --secrets "google-calendar-client-secret=keyvaultref:https://$KV.vault.azure.net/secrets/google-calendar-client-secret,identityref:system"
az containerapp update -g $RG -n ca-parenthesis-$ENV --set-env-vars \
  GoogleCalendar__ClientId="<the client id>" \
  GoogleCalendar__ClientSecret=secretref:google-calendar-client-secret
```

The client ID isn't secret. To switch the feature off without removing the client:
`--set-env-vars GoogleCalendar__Enabled=false`.

Locally: `dotnet user-secrets set GoogleCalendar:ClientId "<id>"` and `GoogleCalendar:ClientSecret "<secret>"` in
`src/backend/CoParent.Api`.

## 3. Check it works
1. Sign in to the development site as a parent whose Google account is a test user.
2. **Settings → Google Calendar → Connect Google Calendar**. Google shows the unverified-app warning, then asks only to
   "Make secondary Google calendars…". Allow it.
3. Back in Settings it says **Connected**. Within a minute or two Google Calendar shows a "Parenthesis Family" calendar
   with the family's confirmed events.
4. Untick **School** in the "Events to copy" list and close it: school events leave Google Calendar within a minute or two.
5. Edit an event, cancel one, and create a parenting-time request: the edit and cancellation follow within a minute or
   two; the request appears only after the other parent approves it.
6. **Disconnect…** → **Disconnect**: the calendar disappears from Google Calendar, and Parenthesis no longer appears
   under [Google Account → Third-party connections](https://myaccount.google.com/connections).

## 4. Before public launch: Google verification
The [November 5 console record](google-photos-export.md) lists `calendar.app.created` as **non-sensitive**.
Before changing the publishing status, confirm the Calendar and identity scope classifications under **Data access**
in the project being released. Record the date and result in [#643](https://github.com/esaldivar/parenthesis/issues/643).
Keep the integration limited to test users until the owner has verified domain ownership, branding, and any scope
review indicated by the console.
- A public **privacy policy** at a page on `parenthesisfamily.com` that says what Parenthesis sends to Google (confirmed
  event titles, times, places and the parent's own notes) and that it reads nothing back. Verify the live `/privacy`
  page against that requirement.
- The home page and privacy policy on the **verified domain** `parenthesisfamily.com` (Search Console verification by
  the owner).
- If scope review is required, prepare a short **demo video** and the scope justification: "Parenthesis
  creates one secondary calendar and writes the family's confirmed events to it. It never reads the user's other
  calendars."
- The owner handles publishing status and submits any required verification in the Google Auth Platform console.

### Evidence record (#643)
What's been checked, and how. Console readings need the owner signed in to Google Cloud; nothing here is inferred.

| Item | Status | Evidence / date |
|---|---|---|
| Calendar scope tier | **Non-sensitive**, so no Calendar scope review | December 2, 2026, owner's Data Access screenshot in `parenthesis-dev`: `calendar.app.created` under the non-sensitive list (also November 5, 2026). Re-read in the production project if it differs |
| Photos scope tier | **Sensitive**, no restricted scopes | December 2, 2026, same screenshot: `photoslibrary.appendonly` is the only sensitive scope; the restricted list is empty |
| Identity scopes (`openid email`) for account matching | Not listed on the Data Access page | December 2, 2026, same screenshot. Google treats them as basic, non-sensitive scopes; #642, PR #792 |
| Scopes the code asks for | Match this runbook | December 4, 2026, `release/0.5.0` (`ea7917f`): Calendar asks for `calendar.app.created openid email`, Photos for `photoslibrary.appendonly openid email`, both with `include_granted_scopes=false`, offline access and PKCE; sign-in asks for `openid email profile` only ([google-sign-in.md](google-sign-in.md)). The sign-in runbook says to list `openid`, `email` and `profile` on the consent screen, and the December 2 Data Access screenshot shows none of them: the owner adds them or confirms Google lists them elsewhere |
| Domain ownership of `parenthesisfamily.com` | **Not verified** | December 2 and again December 4, 2026: the root domain's TXT records hold only SPF and Brevo, no `google-site-verification` record (DNS-over-HTTPS lookup). Tracked in #111 |
| Home page and privacy policy on the verified domain | **Not reachable** | December 2 and again December 4, 2026: `parenthesisfamily.com` has no A record (DNS answers with the zone's SOA only), so `/` and `/privacy` don't load. Production isn't set up yet |
| Public home page in the app | **Built**, on the development site since release PR #829 (December 4, 2026) | Signed-out browsers get a landing page that describes Parenthesis, says what Google data it uses for sign-in, Calendar and Photos, and links the privacy notice (#804, PR #808; disclosure #813, PR #814). Checked in the code and its Vitest specs on `release/0.5.0`; not loaded live from Claude's cloud session, whose network can't reach the site |
| Privacy notice content | Covers Calendar, Photos, sign-in and Limited Use on the development site | December 2, 2026, `dev.parenthesisfamily.com/privacy` (updated November 30, 2026). "Your choices and rights" named only Google Calendar's disconnect. December 4, 2026: the #643 re-check PR adds Google Photos' connect and disconnect there in English and Spanish, with a spec, and dates the notice December 4, 2026 |
| Brand verification | **Not started**: Google says it isn't required while in Testing | December 2, 2026, owner's Branding screenshots in `parenthesis-dev`: app name Parenthesis, logo uploaded, authorized domain `parenthesisfamily.com`; home page, privacy policy and terms of service links empty. Later the same day the owner set the home page to `https://dev.parenthesisfamily.com` and the privacy policy to `https://dev.parenthesisfamily.com/privacy` (fine while in Testing). Can't pass with those: they're on the `dev.` host, and the domain isn't verified yet (on December 2 the dev home page also went straight to sign-in; since December 4 it shows the public landing page). Brand verification needs a public home page that describes Parenthesis and links the privacy policy, on the verified domain |
| Terms of service page | **Draft only**: leave Google's terms link empty | No `/terms` route on December 2, 2026. Since PR #807 (#803) `/terms` exists, but it says "Draft for review. These terms are not in effect." until owner and counsel review. Google's form treats the link as optional, so add it only once the terms are final |
| Publishing status | **Testing**: 3 test users, 0 other users, of the 100-user cap | December 2, 2026, owner's Audience screenshot in `parenthesis-dev` (test accounts not recorded here) |
| Calendar scope review | Not needed | Scope is non-sensitive (above) |
| Revoked access, deleted calendar, declined consent, disconnect | Pass with a fake Google | Integration tests in `GoogleCalendarSyncTests` and `GooglePhotosExportTests`, green on `release/0.5.0` CI (backend job, run 46794757975, December 2, 2026; again run 47261501285 on `ea7917f`, December 4, 2026) |
| Reconnect behavior in the code | Matches section "Stopping" | December 4, 2026 review: a refresh answered 400 `invalid_grant` or 401, a 401 from the API, or an unreadable stored token stops the copy and Settings shows **NeedsReconnect** (`AccessRevoked`); a missing calendar shows `CalendarRemoved`; Photos pauses exports the same way. A 403 is retried each pass as a likely rate limit, so a Calendar API switched off in the console would only log a warning: keep the API enabled in every project that has the client |
| Token expiry and revoked access with real Google | **Not tested** | Needs synthetic Google test accounts on the development site (section 3 here; Photos tracker) |
