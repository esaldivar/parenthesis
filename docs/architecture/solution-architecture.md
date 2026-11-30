# Solution Architecture — Co-Parenting Family Platform

> Status: **Approved** (2026-10-16).
> Product name: **Parenthesis**. Code namespaces and projects use `CoParent.*`.

## 1. Architectural drivers

| Driver | Consequence for the design |
|---|---|
| Strict tenant isolation (family = tenant) | `FamilyId` on every family-owned row; membership check on every request; EF global query filters; cross-tenant integration tests. |
| Equal parental authority | No "owner" role. Sensitive changes go through a **ChangeRequest** that needs the other parent(s) to approve. |
| Mutual approval for agreements & deletions | One generic approval engine (PR-style) reused by Calendar, Memories and child-access changes. |
| Protective actions can't be blocked | A separate, immediate, audited **Restrict** path that hides content without deleting it (see ADR-0005). |
| Child privacy | Child diary is private by default; explicit, per-entry sharing; EXIF/GPS stripped from uploads; short-lived SAS URLs. |
| Admins can't read family content | Platform admin is not a family member, so tenant filters exclude all content by construction. |
| Small team, portfolio scope | Modular monolith, one deployable, one database. No microservices, no message broker. |

## 2. High-level view

For what is wired up today, and how changes reach production, see
[Architecture at a glance](../architecture.md).

```mermaid
flowchart LR
  subgraph Client
    SPA[Angular SPA<br/>parent + child UIs]
  end

  subgraph Azure["Azure Container Apps (single container)"]
    API[ASP.NET Core .NET 10 host<br/>Minimal API endpoints + SignalR hubs<br/>serves SPA static files]
    BG[Background workers<br/>outbox, purge, Google sync]
  end

  PG[(Azure Database for<br/>PostgreSQL Flexible Server)]
  BLOB[(Azure Blob Storage<br/>private containers)]
  KV[Key Vault]
  AI[Application Insights]
  GCal[Google Calendar API]
  Places[Google Places Autocomplete<br/>address suggestions, off without a key]
  GSI[Google sign-in<br/>OpenID Connect, off without a client]
  Mail[Email provider<br/>ACS Email / Mailpit locally]

  SPA -- "HTTPS, cookie auth,<br/>same origin" --> API
  SPA <-- "SignalR (WebSockets)" --> API
  SPA -- "GET via short-lived<br/>read SAS URL" --> BLOB
  API --> PG
  API --> BLOB
  API -- "typed location text only,<br/>capped daily (#354)" --> Places
  API -- "code exchange and ID token<br/>validation (#642)" --> GSI
  BG --> PG
  BG --> BLOB
  BG --> GCal
  BG --> Mail
  API -. secrets .-> KV
  API -. telemetry .-> AI
```

**Address suggestions (#354):** while a parent types an event's location, the API (never the browser) asks Google
Places Autocomplete (New) with a server-side key. Only the typed text and a session token are sent; neither is logged
or stored. A daily cap keeps it inside Google's free allowance, and without `Places:ApiKey` it is off. Setup:
[the runbook](../runbooks/google-places-suggestions.md).

**Google Calendar copy (#386):** a parent can connect their own Google account under Settings, and the family's
confirmed events are copied one way into a "Parenthesis Family" calendar there (scope `calendar.app.created` only;
nothing is read back). It lives in the **Calendar** module (`calendar.google_connections`,
`calendar.google_synced_events`) rather than a separate Integrations module, and a background worker compares each
parent's calendar with what was last written instead of draining an outbox, which doesn't exist yet (F-09). That
covers every way an event changes without hooks in each one. Refresh tokens are encrypted with Data Protection. Off
without `GoogleCalendar:ClientId` and `ClientSecret`. Setup: [the runbook](../runbooks/google-calendar-sync.md).

**Google Photos export (#404):** a parent can connect their own Google Photos under Settings and export Family
Memories photos they may download into one album per event (scope `photoslibrary.appendonly` only; nothing is read
back). It lives in the **Memories** module, which owns the photos and the download rule (`memories.google_photos_*`,
`memories.photo_exports`), with its own OAuth client so it never shares a grant with Calendar. A queue table and a
background worker send each photo, checking access before the upload and again before adding it to the album; only
Google's per-item answer marks a photo exported. Off without `GooglePhotos:ClientId` and `ClientSecret`. Setup:
[the runbook](../runbooks/google-photos-export.md).

**Sign in with Google (#642):** the **Identity** module offers "Continue with Google" beside email and password
(scopes `openid email profile` only). The API exchanges the code (PKCE, nonce, a browser-bound encrypted state) and
validates Google's ID token itself, then issues the usual Parenthesis cookie (ADR-0004); Google's tokens are never
kept. A Google login is an ASP.NET Identity external login keyed on Google's `sub`; an existing account is linked only
after its password or an emailed link proves it and the person confirms. Separately, each parent's Google
integrations share one Google account: Calendar and Photos add `openid email` to their own consent, record the
account, and refuse a second service on a different one (SharedKernel `GoogleAccountChoice`). Off without
`GoogleSignIn:ClientId` and `ClientSecret`. Setup and review: [the runbook](../runbooks/google-sign-in.md).

**Why one container serving both API and SPA:** same origin means HttpOnly, `SameSite=Strict` cookies work without CORS, and hosting stays cheap. The SPA can be split out to Static Web Apps + Front Door later without code changes.

## 3. Modular monolith

Each module is **one .NET project** with internal folders (`Domain`, `Application`, `Infrastructure`, `Endpoints`). Everything is `internal` except a `Contracts` namespace that other modules may use. Architecture tests (`tests/CoParent.ArchitectureTests`, plain reflection) enforce this.

| Module | Owns | DB schema |
|---|---|---|
| **Identity** | ASP.NET Core Identity users, login, lockout, email confirmation, child logins | `identity` |
| **Families** | Family, FamilyMembership, Invitation, ChildProfile, ParentChildRelationship, category approval policy | `families` |
| **Approvals** | ChangeRequest, ApprovalDecision, the PR-style workflow engine | `approvals` |
| **Calendar** | CalendarEvent, attendees (children), reminders, each parent's one-way Google Calendar copy (#386) | `calendar` |
| **Memories** | M3 event photos: PhotoBatch, EventPhoto, MemorySettings, 28-day expiry (#403). Later: Memory, MemoryAttachment, MemoryShare, soft delete & purge | `memories` |
| **Messaging** | M4 parent-to-parent chat (#125, [ADR-0008](../adr/0008-parent-messaging.md)): one conversation per family, immutable messages, read positions; live updates on the `/hubs/chat` SignalR hub | `messaging` |
| **Shared Records** | Parent-only Shared Fund proposals (#477). Each proposal is tied to one approval request and opens only after both named parents agree. | `shared_records` |
| **Notifications** | Notification inbox, SignalR push, email digests | `notifications` |
| **Integrations** (post-MVP) | Other external calendars, if ever needed (Google's one-way copy is in Calendar, #386) | `integrations` |

Cross-cutting building blocks (`CoParent.SharedKernel`, `CoParent.Infrastructure`): base entity types, `ITenantContext`, `TimeProvider`, domain events, transactional outbox, audit interceptor, blob storage abstraction, EXIF stripping.

### Persistence: one database, one DbContext per module

- Each module has its own `DbContext`, schema and migrations history table. Modules never query another module's tables.
- All contexts share **one scoped `NpgsqlConnection`** per request, so a unit of work can span modules inside one transaction. This matters for approvals: when the final approval comes in, the ChangeRequest status and the calendar change it applies are committed **atomically**.
- Optimistic concurrency uses PostgreSQL `xmin`, so two parents clicking "approve" at the same moment can't apply a change twice.
- IDs are UUID v7 (`Guid.CreateVersion7()`): they sort by time and don't leak counts.

### How modules talk to each other

1. **Synchronous contracts** for queries and for in-transaction steps, e.g. `IFamilyMembershipReader`, `IApprovalTargetHandler`.
2. **Domain events → transactional outbox** for side effects that can be eventually consistent: notifications, emails, Google sync, audit fan-out. A `BackgroundService` drains the outbox. No broker is needed at this scale; Azure Service Bus can replace the dispatcher later.

## 4. Approval engine (the PR model)

```mermaid
sequenceDiagram
  participant A as Parent A
  participant API
  participant AP as Approvals
  participant CAL as Calendar
  participant B as Parent B

  A->>API: POST /families/{id}/calendar/events/{eventId}/change-requests
  API->>AP: Create ChangeRequest(type=CalendarModify, baseVersion=v3, payload=diff)
  AP-->>B: Notification (outbox → SignalR + email)
  Note over CAL: Original event v3 stays Confirmed
  B->>API: POST /families/{id}/change-requests/{crId}/approve
  API->>AP: Record decision (xmin concurrency check)
  AP->>CAL: IApprovalTargetHandler.Apply(payload) in same transaction
  CAL-->>CAL: Event still at v3? apply → v4 : mark request Stale
  AP-->>A: Notification "approved"
  AP-->>B: Notification "confirmed"
```

Rules:
- The proposer's approval is implied. A request needs an **Approve** from every other *active* parent. One **Reject** resolves it as Rejected.
- Statuses: `Pending → Approved | Rejected | Withdrawn | Expired | Stale`.
- **Stale** works like a merge conflict: if the target changed after the request was created (`baseVersion` mismatch), the request can't be applied and has to be re-proposed.
- Handlers implement `IApprovalTargetHandler` for each `ChangeRequestType`: `CalendarCreate`, `CalendarModify`, `CalendarCancel`, `MemoryDelete`, `ChildAccessGrant`.
- Whether a calendar category needs approval is set per family in `CategoryApprovalPolicy`. Defaults: Parenting time and Holidays need approval; Medical, Dental, School, Activity and Birthday don't.
- Every create and every decision writes an `AuditLog` row.

**Calendar status mapping.** The spec's enum mixes two lifecycles: the event's and the request's. I split them:
- `CalendarEvent.Status`: `PendingApproval | Confirmed | Rejected | Cancelled`.
- `ChangeRequest.Status`: as listed above.
- The UI combines them. For example, it shows *"Confirmed · change pending"* when a confirmed event has an open modify request. The spec's `Proposed` state becomes a client-side draft. (Approved, see §9.)

## 5. Security model

### Authentication
- ASP.NET Core Identity with **cookie authentication**: HttpOnly, Secure, `SameSite=Strict`, plus antiforgery tokens on unsafe methods. No tokens are stored in `localStorage` (ADR-0004).
- Email confirmation, lockout, and password rules following NIST 800-63B (length over complexity, breached-password check later). TOTP 2FA is on the backlog.
- **Children sign in with a profile picker and a PIN** ([ADR-0006](../adr/0006-profiles-pins-and-child-devices.md), accepted 2026-10-17). This replaces the earlier design of child accounts with a username and password.
  - **Where a PIN works:** only on a device registered to the family: a shared family device a parent explicitly set up (for a fixed 30 days), or a child's tablet paired with a one-time code. Signing in never registers a device ([ADR-0007](../adr/0007-shared-devices-and-parent-pins.md), #153).
  - **Lockout (#153):** three wrong PINs pause that PIN for ten minutes; three more lock it until a parent resets it. Either parent resets a child's PIN at once and the other parent is told, without the PIN. No one-tap unlock.
  - **Switching to a parent profile** on their own shared device takes the parent's six-digit PIN (or their password); the other parent always uses their own password. Parent sessions there are bound to the device, so revocation, expiry or lost access end them at once.

### Authorization (three layers, all server-side)
1. **Tenant gate.** An endpoint filter on every `/api/families/{familyId}/…` route resolves the caller's active membership and fills `ITenantContext`. If the caller isn't a member, the API returns **404**, not 403, so it doesn't leak whether the family exists.
2. **Role policies.** `ParentOnly`, `ChildOrParent`, `PlatformAdmin`.
3. **Resource-based handlers.** `IAuthorizationHandler` for each resource, e.g. `CanDecideChangeRequest` (a parent who isn't the proposer and hasn't decided yet) and `CanViewMemory` (applies diary sharing and Restricted state).

### Defence in depth for tenant isolation
- EF global query filter `e.FamilyId == tenant.FamilyId` on every family-scoped entity.
- A `SaveChanges` interceptor rejects any insert or update whose `FamilyId` doesn't match the current tenant.
- A cross-tenant integration test suite: for every endpoint, family B's member calls it with family A's IDs and must get 404.
- Later: PostgreSQL Row-Level Security keyed on `SET app.family_id` (ADR-0002).

### Media
- Private Blob containers only. The API returns **read SAS URLs valid for 5 minutes**, created with user-delegation keys (Managed Identity, no account keys).
- Event photos (#403, owner decision October 31, 2026) are served **through the API** instead, rechecking access, download permission and expiry on every request with `Cache-Control: private, max-age=300`, so revocation applies within 5 minutes. No SAS URLs for them in M3. Images are processed with SkiaSharp (already used for profile photos), not ImageSharp. See [EVENT_PHOTOS_403.md](../design/handoffs/EVENT_PHOTOS_403.md).
- MVP uploads go **through the API** so it can validate the content type by magic bytes, enforce size limits, strip EXIF/GPS (ImageSharp) and create thumbnails. Direct-to-blob upload is an optimization for later.
- Blob paths: `families/{familyId}/memories/{memoryId}/{attachmentId}`.

### Data protection
- TLS everywhere. Azure Storage and PostgreSQL encrypt at rest by default.
- **Diary text** and **Google refresh tokens** get application-level encryption too (ASP.NET Core Data Protection, key ring in Blob and protected by Key Vault).
- Store as little child PII as possible: display name or nickname, and an optional birth month/year instead of a full birth date.

### Platform administrator
- A separate role with no `FamilyMembership`, so tenant filters return no family content. Admin endpoints under `/api/admin` show only aggregates and metadata (family count, storage, health).
- Legal or safeguarding removals follow a documented break-glass procedure: audited, with a reason code. Two-person approval comes post-MVP.

## 6. Frontend architecture (Angular)

- A current Angular major with standalone components, **signals**, the new control flow and lazy-loaded feature routes.
- State: services that expose signals, plus `@ngrx/signals` (SignalStore) for the busier features (calendar, approvals). No global NgRx Store; it's overkill here.
- UI: **Angular Material + CDK** with a custom, warm theme. Accessible primitives keep WCAG 2.2 AA achievable. A separate, simplified **Kid** layout and theme (bigger targets, icon-led navigation).
- HTTP: an OpenAPI-generated typed client, an interceptor for antiforgery and `ProblemDetails` → user-friendly errors, and a `familyId` context service.
- Real-time: one `@microsoft/signalr` connection per session that feeds the notification and approval signals.

The source layout and Dashboard move map are recorded in [ADR-0009](../adr/0009-frontend-source-layout.md).
The arrows below show the target dependency direction for production code. Existing exceptions and migration
order are recorded in that ADR.

```mermaid
flowchart LR
  App["App composition"]
  Features["Lazy feature slices"]
  Shared["Shared UI"]
  Core["Core contracts and services"]
  App --> Features
  App --> Core
  Features --> Shared
  Features --> Core
  Shared --> Core
```

## 7. API conventions

- REST, resource-oriented, everything under `/api/families/{familyId}/…`. `/api/me` covers the current user and their families.
- Approval actions are explicit sub-resources: `POST …/change-requests/{id}/approve | reject | withdraw`.
- Errors use RFC 9457 `ProblemDetails`. Validation uses FluentValidation and returns 400 with field errors.
- The OpenAPI document comes from `Microsoft.AspNetCore.OpenApi`, with Swagger UI in Development. The same document generates the Angular client.
- Cursor pagination for lists that grow without bound (memories, messages, audit).
- Rate limiting (`Microsoft.AspNetCore.RateLimiting`) on auth, invitations and uploads.

## 8. Repository structure

```
coparent/
├─ .github/
│  ├─ workflows/ci.yml            build, lint, unit + integration tests, docker build
│  ├─ workflows/deploy.yml        (later) bicep what-if/deploy, push image, migrate
│  └─ dependabot.yml
├─ docs/
│  ├─ architecture/               this doc, ERD, diagrams
│  ├─ adr/                        architecture decision records
│  ├─ planning/                   backlog, milestone plans
│  └─ runbooks/                   setup, deployment, break-glass
├─ infra/                         Bicep modules (container app, postgres, storage, kv, insights)
├─ docker/
│  └─ api.Dockerfile              multi-stage: node build SPA → dotnet publish → chiseled runtime
├─ src/
│  ├─ backend/
│  │  ├─ (solution + Directory.*.props live at the repo root)
│  │  ├─ CoParent.Api/            host: Program.cs, auth, middleware, OpenAPI, hub mapping, SPA hosting
│  │  ├─ CoParent.SharedKernel/   Entity, IFamilyScoped, Result, DomainEvent (time via .NET TimeProvider)
│  │  ├─ CoParent.Infrastructure/ connection/UoW, outbox, audit interceptor, blob, email, data protection
│  │  └─ Modules/
│  │     ├─ CoParent.Modules.Identity/
│  │     ├─ CoParent.Modules.Families/
│  │     ├─ CoParent.Modules.Approvals/
│  │     ├─ CoParent.Modules.Calendar/
│  │     ├─ CoParent.Modules.Memories/
│  │     ├─ CoParent.Modules.Notifications/
│  │     ├─ CoParent.Modules.Messaging/       (M4 chat, #125)
│  │     └─ CoParent.Modules.Integrations/    (post-MVP)
│  └─ frontend/                   Angular workspace (see §6)
├─ tests/
│  ├─ CoParent.UnitTests/         domain + application logic, per-module folders
│  ├─ CoParent.IntegrationTests/  WebApplicationFactory + Testcontainers (PostgreSQL, Azurite)
│  ├─ CoParent.ArchitectureTests/ module boundary + tenant-filter coverage rules
│  └─ e2e/                        Playwright (post-MVP-1)
├─ tools/seed/                    synthetic demo data generator (no real data, ever)
├─ compose.yaml  .env.example   local infra: postgres, azurite, mailpit
├─ CoParent.slnx  global.json  Directory.Build.props  Directory.Packages.props
├─ .editorconfig  .gitignore  .gitattributes
├─ README.md  CONTRIBUTING.md  SECURITY.md  LICENSE
```

Inside each module:
```
CoParent.Modules.Calendar/
├─ Contracts/        public: DTOs + interfaces other modules may use
├─ Domain/           CalendarEvent aggregate, value objects, domain events
├─ Application/      command/query handlers (plain classes, no MediatR), validators
├─ Infrastructure/   CalendarDbContext, EF configurations, migrations
├─ Endpoints/        Minimal API route groups
└─ CalendarModule.cs AddCalendarModule(services) / MapCalendarEndpoints(app)
```

**No MediatR.** Handlers are plain injected classes, which keeps the code explicit and avoids the licensing change in recent MediatR versions. Cross-cutting concerns (validation, transactions) go into endpoint filters.

## 9. Decisions (all approved 2026-10-16, as recommended)

1. **Unified approval engine.** The spec's `CalendarProposal`/`CalendarApproval` and `DeletionRequest`/`DeletionApproval` become one `ChangeRequest` + `ApprovalDecision` model (ADR-0003). The `DeletionRequest` interface in the spec stays available as a projection.
2. **Split event status from request status** (§4). `Proposed` becomes a client-side draft.
3. **Cookie auth with the SPA served same-origin**, not JWT bearer tokens (ADR-0004).
4. **One DbContext per module on a shared connection** (§3), not one global DbContext.
5. **Frontend test runner.** Use **Vitest** (the default in current Angular CLI; Karma is deprecated) rather than Jasmine/Karma or Jest.
6. **Hosting.** Azure Container Apps (scales to zero, cheap) over App Service.
7. **Single-parent families.** Until the co-parent accepts the invitation, approval-required actions are **auto-confirmed and labelled "Confirmed before co-parent joined"**. The new parent sees them in a review list when they join. Alternative: block them until a second parent joins. **Exception (ADR-0006, 2026-10-17):** adding a child is never auto-confirmed. The child stays pending until both parents approve.
8. **Child login.** Enabling it needs the other parent's approval (`ChildAccessGrant`). Disabling it is immediate, protective and audited. Sign-in itself is now by profile picker and PIN on registered devices (ADR-0006).
9. **Diary sharing.** Private by default. A child can share an entry with *both parents* or *nobody*. Sharing with only one parent is deliberately left out for MVP so the app doesn't become a source of conflict between parents.
