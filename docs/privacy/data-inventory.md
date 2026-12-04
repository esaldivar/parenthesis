# Data inventory

The source of truth for what Parenthesis stores and shares (#416). The public
[Privacy Notice](../../src/frontend/src/app/features/privacy/pages/privacy-page/privacy-page.component.ts) (`/privacy`) is written from this
page; change both together. Audited against `release/0.3.0` on October 31, 2026. Findings and open gaps:
[compliance-review-416.md](compliance-review-416.md).

## Cookies

All first-party, `Secure`, `SameSite=Strict`, `Path=/`, except `__Host-parenthesis-google`, which is `SameSite=Lax` so it
survives Google's cross-site redirect back (#642, #768); it holds only a random value checked against the encrypted state.

| Cookie | Purpose | Contents | Lifetime | Set in |
|---|---|---|---|---|
| `__Host-parenthesis` (HttpOnly) | Parent or child sign-in session | Encrypted session ticket | 14 days, sliding | `IdentityModule.cs` |
| `__Host-parenthesis-af` (HttpOnly) | Antiforgery cookie token | Random token | Browser session | `AntiforgeryExtensions.cs` |
| `XSRF-TOKEN` (readable) | Antiforgery request token Angular echoes | Random token | Browser session | `AntiforgeryExtensions.cs` |
| `__Host-parenthesis-google` (HttpOnly) | Binds a "Continue with Google" sign-in to the browser that started it (#642) | Random value; the encrypted OAuth state holds its hash | 10 minutes | `GoogleSignInEndpoints.cs` |
| `__Host-parenthesis-device` (HttpOnly) | Registered shared device or child's paired tablet | Random token; server keeps its hash | Shared device 30 days, child tablet ~400 days; revocable | `DeviceCookie.cs` |

## Browser storage

| Key | Storage | Purpose | Lifetime | Set in |
|---|---|---|---|---|
| `parenthesis.locale` | local | Signed-out language selection | Until cleared | `locale.service.ts` |
| `parenthesis.locale.account.<userId>` | local | Device copy of each parent's language choice (server account preference is authoritative) | Until cleared | `locale.service.ts` |
| `parenthesis.appearance.<userId>` | local | Light/dark/system choice | Until cleared | `appearance.service.ts` |
| `parenthesis.event-themes.<account>` | local | Event themes on/off | Until cleared | `event-themes.service.ts` |
| `parenthesis.calendar-filters.<userId>.<familyId>` | local | Calendar filters | Until reset/cleared | `calendar-filters.ts`, `calendar-page.component.ts` |
| `parenthesis.sharedDevice.declined:<userId>` | local | "Not a shared device" answer | Until cleared or device set up | `auth.store.ts` |
| `parenthesis.pendingInvitation` | local | Invitation token across sign-up | Cleared on use, 7 days max | `pending-invitation.ts` |
| `parenthesis.parentPinReset` | session | PIN reset token during the flow | Cleared on use or tab close | `parent-pin-reset-page.component.ts` |
| `parenthesis.pickerSetAside` | session | Keeps the tab on sign-in after another parent signs out of someone's shared device (#405) | Cleared at the next sign-in or tab close | `auth.store.ts` |
| `parenthesis.offlineSchedule.account`, `parenthesis.offlineSchedule.v1:<userId>` | local | The signed-in parent's confirmed parenting time for the next 28 days (times, locations, parents' and children's first names; no notes) and its last sync time, for the offline screen (#815). Only in a parent's own browser: never on a registered shared device or child tablet | Until sign-out, switch profile, a different account signing in, or a 401; replaced by each successful refresh | `offline-schedule.ts`, `offline-schedule-sync.ts` |

The service worker (#815, `ngsw-worker.js`) keeps the app's own files (scripts, styles, fonts, images) in the browser's
Cache Storage so the app opens offline. It never stores API responses or family data (`ngsw-config.json` has no data
groups).

Every item is strictly necessary or stores a choice the person made, so no consent banner is used.
`src/frontend/src/app/features/privacy/storage-inventory.spec.ts` fails when a new file or key touches browser storage or
cookies; review it for consent and add it here and to the notice before it ships.

## Third parties

| Service | Role | Data | When |
|---|---|---|---|
| Microsoft Azure (Central US) | Hosting, PostgreSQL, Key Vault, Blob storage (`event-photos`), Log Analytics | All app data | Always |
| Brevo | SMTP relay | Recipient email; subject and body (parent names, family name, a child's first name in PIN safety notices, a link) | Account, invitation, deletion and PIN safety emails |
| Google Places (New) | Address suggestions, called from the server | Text typed in an event's location field; the parent's position rounded to about 1 km, only after they press "Use my location" (#414), never stored or shown to the co-parent | Only when `Places` is configured (development only today) |
| Google sign-in (#642) | "Continue with Google" beside email and password | Parenthesis sends only the OAuth request (`openid email profile`); Google returns the account id, email, whether it's verified, and name | Only when a person chooses it; off unless `GoogleSignIn` is configured |
| Google Calendar | One-way copy of confirmed events | Chosen event kinds, into a calendar the app created (`calendar.app.created` scope) | Only after a parent connects; disconnect revokes |
| Google Photos (#404) | One-way export of chosen event photos | The stored photo (WebP, metadata removed), a file name with the event's date and title, and an album titled with the event's title and date (`photoslibrary.appendonly` scope) | Only after a parent connects and exports; off unless `GooglePhotos` is configured; disconnect revokes |
| Google Maps | Map links | The event address in a link | Only when the person clicks |
| Application Insights | Telemetry (#86) | Request method, path (record ids, no query string), status, duration and trace id; database command text without values; warning and error logs and exceptions; aggregate request and dependency metrics. No bodies, headers or cookies; IP addresses aren't stored | Only when `APPLICATIONINSIGHTS_CONNECTION_STRING` is set (no environment yet) |
| UptimeRobot, Discord | Uptime monitoring and alerts | Health endpoint status only | Always |

No analytics, advertising, third-party scripts or third-party fonts are loaded in the browser.

## Personal data and retention

| Data | Who | Kept |
|---|---|---|
| Name, email, password hash, parent PIN hash, profile photo | Parent | Until account deletion |
| Website walkthrough outcome (#817): "Completed" or "Skipped", in `identity.user_tokens` | Parent | Until account deletion |
| Family name, time zone, memberships, invitations | Family | Until the family closes; invitations expire after 7 days |
| Child first name, status, PIN hash, profile photo, settings | Child (set up by a parent) | Until the family closes or a parent asks |
| Events, tasks, reminders, unavailable time, locations | Family | Until deleted or the family closes |
| Change requests and decisions | Parents | Requests expire after 14 days undecided; decisions stay with the family |
| Event photos (re-encoded, metadata dropped) | Family | 28 days after upload |
| Child Essentials: school, allergies and food, routines, clothing, what helps, caregivers, emergency contacts, medical providers. Every save is kept as history | Child (entered by parents) | Until the family closes or a parent asks |
| Medication reference (#127): name, prescribed dose, schedule, instructions, current or discontinued, who updated it and when, with history | Child (entered by parents) | Until a parent deletes the entry (it's removed from history too), the family closes or a parent asks |
| Medication confirmation: the parent, time and notice version of their one-time confirmation | Parent | Until the parent leaves the family or it closes |
| Child Essentials update notices: child, section, changed field or entry ids; never values | Parent | Until the parent leaves the family or it closes |
| Devices (name, kind, token hash, expiry) | Family | Until removed or expired |
| Google sign-in link (#642): Google's account id (`sub`) and the Google email, in `identity.user_logins` | Parent | Until the parent unlinks Google or deletes their account |
| Connected Google account for integrations (#642): Google's account id and email on each Calendar and Photos connection | Parent | Until that service is disconnected or the account deleted |
| Google refresh token (encrypted with data protection) | Parent | Until disconnect or account deletion |
| Google Photos refresh token (encrypted), albums made and export records (photo id, state, Google's item id) | Parent | Until disconnect, reconnect or account deletion; an export record also goes with its photo's row |
| Audit records (ids, action, time; no content) | Security | Indefinitely |
| IP address | Rate limiting, in memory | Minutes; not stored |
| Container logs (Log Analytics) | Operations | Workspace default, 30 days |
| PostgreSQL point-in-time backups | Operations | 7 days |

Allergies, medical providers and medication are health information (decisions in
[medication-preflight-127.md](medication-preflight-127.md)). Only the family's active parents can read them, children
never can, and they aren't sent by email or to any service but Azure. Allergy PDFs and the Medical reference PDF (providers and medication, #659) are made on request
and never stored on the server. A deleted medication entry leaves database backups within 7 days.

Account deletion (A-12) removes the sign-in, name and email at once; with a co-parent, the family's shared history
stays attributed to "Former parent".
