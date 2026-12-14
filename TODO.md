Warning: truncated output (original token count: 30564)
Total output lines: 1215

# Parenthesis TODO

The single list of work the owner has called a to-do, and of work left unfinished. **Rule:** whenever the owner says
something is a to-do, or work is left incomplete or deferred, it's added here, in the same change. Tick items off
(`[x]`) in the PR that finishes them, and add the date. In code, mark the exact spot with a `TODO(<area>):` comment
that points back here.

## Big projects
- [ ] **Help & Support (#816).** Verify inbox delivery before launch and add Website Walkthrough replay after #817 lands. Check the Help page on a phone in both themes and languages with keyboard and screen reader.
  - [x] Development delivery to `support@parenthesisfamily.com` (December 5, 2026). Brevo had `support@` on its
    blocklist, so earlier support emails were logged "Blocked: due to blacklist user" and never arrived. The owner
    unblocked it in Brevo; the next test request arrived through Cloudflare Email Routing.
  - [x] Support emails set Reply-To to the requester's address instead of defaulting to the no-reply sender, so a reply
    from the support inbox reaches them.
  - [ ] After deploy, send a Development support request, reply to it from the support inbox and confirm the reply goes
    to the requester's address. Check production's Brevo blocklist for `support@` before launch.

- [ ] **Terms of Service (#803).** Owner and counsel to review both languages, confirm the operator,
  support contact, effective date, applicable consumer terms, and affirmative acceptance process.
  Surface the draft in the public landing-page footer. Before inviting external beta families, link the
  approved terms beside signup acceptance and from Settings, and decide how existing accounts receive updates.
  Automated checks (keyboard, accessibility tree, axe, 320/390/768/1280px, both themes and languages, 200% text) pass
  as of the #803 verification PR, which also fixed the skip link leaving the page. Still to do: a real NVDA or
  VoiceOver pass on a phone or desktop, and Eric's call on the two Figma differences (the Privacy Notice link is
  underlined in code, and the language picker is the native select rather than Figma's chevron control).
- [ ] **Terms acceptance at sign-up (#878).** Built (Figma page 17, section "#878 · Terms of Service agreement at
  sign-up", approved December 13, 2026): both sign-up paths need the current version, saved with the account in one
  transaction. Still to do: Eric's dev-site check of email sign-up and a real Google sign-up (from Sign up with the box
  ticked, and from Sign in, which asks on the way back); a real NVDA or VoiceOver pass of the checkbox and error.
  Before production: publish the final #803 wording and set `TermsOfService.CurrentVersion` to its date in the same PR
  (until then new accounts record agreement to the 2026-12-02 draft). Asking existing accounts to agree to updated
  terms is separate work.
- [ ] **Parent page layout (#635).** Roll the shared container out beyond Notifications, starting with
  Child Essentials (#636). Review before/after at 320, 768, 1280 and 1920px in both themes, and check
  that 200% text zoom keeps actions reachable.
- [ ] **Child Essentials shared layout (#636).** Shared list row and Updated cue built (see
  [the review](docs/design/reviews/issue-636/README.md)). Still open: run the Child Essentials Playwright specs and the
  owner's check on Development at 320, 768, 1280 and 1920px in both themes and languages, with keyboard, screen reader
  and 200% text. Figma gaps for the owner: an Updated frame for Medical providers and Clothing & Shoes, Caregivers'
  720px frame against the 640px form width, and Emergency Contacts' 40px desktop controls on touch tablets. Spanish
  "Remove" shows as "Quitar a" on Emergency Contacts (translation issue, out of scope here).
- [ ] **From Your Kids banner (#801).** After promotion to Development, compare Photos and Artwork
  with Diary on a phone and desktop in both themes. Verify the lettering is clean and the banner
  appears at the same size in all three sections.

- [ ] **Public search launch (#110, #111).** Verify metadata and share previews, approve the public URL list,
  and enable indexing on the production app when ready. See [the launch runbook](docs/runbooks/google-search-console.md),
  which has the exact owner steps and status.
  - [ ] Owner: verify `parenthesisfamily.com` as a Domain property (TXT record; not verified on December 2, 2026).
    Can be done before launch.
  - [ ] Run the Development checks in the runbook from a network that reaches the site (not possible from the
    cloud sandbox on December 4, 2026).
  - [ ] Owner: approve the public URL list (`/`, `/privacy`) and set `PublicSearch__Enabled=true` on production
    after launch approval; then check `robots.txt`, `sitemap.xml` and `noindex` there.
  - [ ] Owner authorizes submission; submit `https://parenthesisfamily.com/sitemap.xml`, inspect each URL and record
    the outcome in #111.

- [ ] **Lighthouse audits (#109).** Configure the dedicated synthetic Development parent, run Calendar and the
  isolated release candidate on GitHub Actions, confirm Discord delivery with a synthetic report, and collect
  a comparable Ubuntu baseline before proposing score or metric budgets. Track mobile initial JavaScript in #763.

- [ ] **Mobile startup JavaScript (#763).** Copy the Sign in and Privacy medians from the Ubuntu candidate runs
  47345475041 (before) and 47345685163 (after) into the Lighthouse runbook. After the change reaches Development, check
  that Calendar, Settings, Child Essentials, the kids' space and Google sign-in show their text at once in English
  and Spanish. Decide whether to also defer authenticated keys in the shared catalog.

- [ ] **Maybe with a decision deadline (#757).** Owner decisions needed: the milestone; whether Maybe applies to
  proposed parenting time and swaps (implemented) or only to family events and holidays; one Maybe per request
  (implemented) or allow changing the deadline; whether reminders and expiry notices should also be emailed (in-app
  only now). On Development, check the Maybe form, tentative and expired states at 320px and 390px and on desktop in
  both themes, with keyboard and a screen reader. The 24-hour reminder and expiry run on the server every 5 minutes.
- [ ] **Mobile Month agenda visibility (#736).** As the Month opens on a phone, a compact agenda pinned above the bottom
  navigation shows the chosen day and its first events; past the grid it's the agenda as before, and the grid and
  agenda fit the screen together (owner request, November 30, 2026). On Development, verify this at 320px and 390px in both themes: date taps once scrolled, the selected-day
  heading above the bottom navigation, and keyboard access to the last row and agenda actions.
- [ ] **Release 0.5.0 follow-up (#741).** Verify the combined release head clears Sonar's new-code gate after the corrective PR lands. On Development, verify both feedback entry points, email delivery and focus, and retest the desktop diary full-entry reader with keyboard and NVDA.

- [ ] **Calendar item detail refinements (#730).** Review the Confirmed stamp, photo states, and required-checklist clipboard playback at phone and desktop sizes in both themes after the change reaches Development. Verify reduced motion, keyboard focus, and screen-reader announcements in the browser.

- [ ] **Approved parent Diary redesign (#712).** Implementation includes newest-first desktop spreads, brass page controls, reduced-motion-aware page turns, alternating mobile sheets and a return-to-newest arrow. After deployment, review the approved Figma layouts in both themes with keyboard and a real screen reader. Live shared-entry API integration remains outside this presentation change; sample entries stay opt-in and development-only. Photos is tracked by #710 and Artwork by #714.
  - [ ] Retest the phone sheets after the December 1 fix: a long entry ("A little garden") stays inside the 470px sheet, fades out and opens whole from "Read the whole entry" at 390px and 320px in both themes; the date clears the top edge. NVDA check of the reader on Development is still required.
- [ ] **Stationary desktop sidebar and leaf footer (#676).** Restore the full-height sidebar and visible leaf/tagline,
  with only the main desktop pane scrolling. Verify owner acceptance after the fix reaches the development site.
- [ ] **Backend module layout (#570).** Move map and conventions in
  [ADR-0010](docs/adr/0010-backend-module-layout.md).
  - [x] Approvals DbContext pilot (#572).
  - [x] Calendar, Families, Memories and Messaging DbContexts in `Infrastructure/Persistence/`; no model changes
    (`chore/570-persistence`, November 12, 2026).
  - [x] Identity DbContext in `Infrastructure/Persistence/`, in its own PR (auth code); no model changes
    (`chore/570-identity-persistence`, November 12, 2026).
  - [x] Shared Records into `Domain/`, `Endpoints/` and `Infrastructure/`; no model changes
    (`chore/570-shared-records`, November 12, 2026). Its migrations stay in `Migrations/` until the migrations step.
  - [x] Messaging `Realtime/` and `Transcripts/`; Families PDF renderers; Calendar's `CalendarToday`
    (`chore/570-module-folders`, November 12, 2026).
  - [x] Migrations into `Infrastructure/Persistence/Migrations/` for all seven modules, after an existing-database
    upgrade check on disposable PostgreSQL 17.11: 0 pending migrations in all nine schemas, identical history and
    schema, and a fresh database with the same schema (`chore/570-migrations`, November 13, 2026).
  - [ ] Close #570 after the migrations slice merges and the release Compose start and integration suite pass in CI.
  - [ ] Test portability: `SharedRecordReportTests.Transaction_export_requires_a_valid_range_and_an_authorized_parent`
    fails on Windows (`TimeZoneNotFoundException` for `America/Chicago`); it passes on Linux CI. Use the app's own
    time-zone lookup in the test (found running the suite locally on November 13, 2026).
- [ ] **Angular source layout (#567).** Review the Dashboard pilot and [source move map](docs/adr/0009-frontend-source-layout.md).
  Continue in feature slices, starting with the shared date and Calendar boundaries. Move app-wide layout, core
  and shared code, and separate the global Sass layers. Verify lazy routes, assets and release Playwright coverage
  before closing the migration.
  - [x] Dashboard pilot (#569).
  - [x] Shells and navigation moved to `app/core/layout`; the Messages dock is wired in by `app/parent-app.component.ts`, so
    core imports no feature (`chore/567-core-layout`, November 12, 2026).
  - [x] Separate the global Sass into `styles/abstracts`, `base` and `themes`; compiled CSS byte-identical in
    production and development builds (`chore/567-sass-layers`, November 12, 2026).
  - [x] Shared date types and helpers moved out of Dashboard to `app/core/dates` (`chore/567-shared-dates`,
    November 12, 2026).
  - [x] Calendar: pages and components moved (`chore/567-calendar`, November 12, 2026).
  - [x] Fourteen more features moved, one commit each (`chore/567-features`, November 12, 2026).
  - [x] Child Essentials and Privacy (`chore/567-child-essentials-privacy`, November 13, 2026).
  - [x] `shared/` into `components/` and `directives/`; no pipes live in `shared/` (`chore/567-shared-groups`,
    November 13, 2026).
  - [x] `core` by responsibility: routing services in `core/routing/`, and the storage inventory spec moved to Privacy
    (`chore/567-core-routing`, November 13, 2026).
  - [x] Code-check follow-up: root component renamed to `app.component.ts`; the calendar↔memories,
    memories↔settings and auth↔profiles two-way imports removed by moving their helpers to `core` and `shared`;
    ADR-0009 marked Accepted (`feat/567-structure-follow-up`, December 1, 2026).
  - [ ] Release Playwright run and a Development smoke test (sign-in, parent and kid shells, Home, Calendar,
    Settings, Messages dock) after each slice deploys.
- [ ] **English and Spanish localization (#534).** Review remaining runtime copy, including API validation and
  stored approval summaries, Family Memories export and quota messages, Child Essentials update announcements,
  and the privacy notice storage table. Use structured codes or fields where an API response mixes app copy and
  family-entered text. Walk the parent routes on Development in both languages at phone and desktop widths,
  including both themes, shared-device sign-in, and recipient-language email delivery.
- [ ] **From Your Kids (#531).** Verify the integrated release candidate in both themes and with a real screen reader.
  The owner approved the rendered artwork and photos preview on November 8, 2026. Connect parent-authorized
  content and actions once the M5 service is available.
- [ ] **From Your Kids Photos redesign (#710, M5).** Corkboard, newest-first gallery and photo detail from the
  approved Figma Photos frames (desktop/mobile, light/dark).
  - [ ] Owner check on Development: the empty board in a production build; the populated board, hover and keyboard
    glow, gallery and detail with **Development preview with sample content** in a local development build, both
    themes, phone and desktop, English and Spanish.
  - [ ] Save hearts and the single parent comment through the From Your Kids API (`KidsContentReader.heart` and
    `.comment`) once it exists. Until then they only change the development sample, and the page says nothing was
    sent. Real photos, `heartPending`, `commentState` and failure states are already wired in `KidsPhotos`.
  - [ ] Replace the Artwork and Photos category icons (`artwork-icon.webp`, `photos-icon.webp`) with Figma's clean
    originals (1672:295, 1232×1277; 1672:299, 1407×1118), as was done for the Diary icon. The current files have a light
    matte and cropped edges in dark mode (December 1 acceptance). The originals could not be downloaded from the cloud
    session; export them from Figma into `public/art/from-your-kids/`.
  - [ ] Retest the clean "From Your Kids" banner on Photos and Artwork in dark mode (December 1 fix).
  - [x] Diary (#712) and Artwork (#714) design handoffs.
- [ ] **From Your Kids Artwork redesign (#714, M5).** The new sage fridge (also when empty) with up to three newest
  drawings on magnets and a "View all artwork" Post-it, then the newest-first gallery on cream mats and the artwork
  detail, from the approved Figma Artwork frames (desktop/mobile, light/dark). It shares `KidsPhotos` with Photos.
  - [ ] Owner check on Development: the empty fridge in a production build; the fridge with drawings, hover and
    keyboard glow, gallery and detail with **Development preview with sample content** in a local development
    build, both themes, phone and desktop, English and Spanish.
  - [ ] Save Artwork hearts and the single parent comment through the From Your Kids API once it exists (same as
    Photos above). Until then they only change the development sample, and the page says nothing was sent.
  - [ ] Bookmark (keep past 60 days), download and Google Photos export from the M4 handoff aren't in the approved
    design; decide whether Artwork needs them before the API lands.
- [ ] **Shared Records redesign (#721, M5).** Overview cards (a "needs your response" summary, dashed amber proposals
  that say nothing is owed, progress against the target) and a ledger-style record page, with the paper-and-ribbon
  art as a faint background. Every action, the PDF report and the attention dot are unchanged.
  - [ ] Owner check on Development: overview, an agreed fund, a proposal from the co-parent, a Child Support record
    and the empty state, on phone and desktop, in both themes and in English and Spanish.
  - [ ] Retest the phone record page after the December 1 fix: it starts at "All shared records" with no overview
    hero, New request or transaction report above it (Figma 2060:1761, 2060:1507).
  - [ ] Owner: the agreed record's vertical thermometer vs Figma's horizontal progress bar (deviation in PR #722).
- [ ] **Desktop shell fills the laptop window (#727, M5).** Owner check on Development: on a laptop window in both
  themes, Home, Records and Calendar keep the sidebar and content to the window's bottom with no empty strip.
- [x] **Short desktop window with Messages open (#727 follow-up).** At 1024×600 the open Messages panel covers all but
  about 28px of the content height, so a far-right late event in the Calendar week is reachable only through a 24px
  strip above the panel. Done in #729: while Messages is open the calendar gives up the panel's width, so nothing sits
  under it (Week shows the day agenda when that leaves too little room for seven columns).
- [ ] **Quiet Planner calendar (#729, M5).** Month, Week and List redesign with the desktop children-playing artwork,
  the pinned Week and List key, same-time groups, the phone day strip and agenda, and date-grouped tinted List cards.
  Owner check on Development: desktop and phone, light and dark, with Messages open and closed, at a short desktop
  window, and with reduced motion. Review the Figma deviations listed in the PR.
- [ ] **Messages background leaves (#724, M5).** Faint theme leaves behind the Messages conversation and the phone
  Transcripts screen (the compact chat stays plain). Owner check on Development in both themes on phone and desktop.
  - [ ] Retest phone Transcripts after the December 1 fix: the leaves now sit as in Figma 2123:406 / 2123:430 (top right
    by the heading, mirrored left behind Saved transcripts), measured from the top instead of the screen bottom.
- [ ] Verify the Family Memories artwork and cards on Development at phone and desktop widths in both themes (#520).
- [ ] **Family Memories timeline redesign (#717, M5).** Month headings on a thin rail, album-style covers, and a coral
  time-left bar with "Open to save photos" in each memory's final week; an album-sheet empty state; the memory
  detail header with the cover and time-left panel. The event photos section is unchanged.
  - [ ] Owner check on Development: the empty state in both themes, then a memory with photos (phone and desktop,
    English and Spanish). The final-week state needs photos added more than 21 days earlier, or the PR's screenshots.
- [ ] Verify the Home greeting icons on the development site on phone and desktop in both themes (#523). Morning
  sunrise verified November 11, 2026; afternoon sun and evening moon still need a live check.
- [x] Verify the desktop sidebar fits without an inner scrollbar on Development at laptop sizes, and all links remain reachable in short windows (#514). Verified November 11, 2026.
- [x] Verify viewer-authorized Home Upcoming avatars and initials fallback on the development site at phone and desktop widths (#529). Verified November 11, 2026.
- [ ] Verify Home Upcoming row destinations and keyboard focus on the development site (#517). Event, parenting-time,
  task and reminder rows verified November 11, 2026; a pending proposal row is still unchecked.
- [ ] **Unified Notifications (#178, M4).** First slice: parent inbox, real unseen dot, seen-item expiry and notices
  for directly confirmed calendar event changes. Finish approval-gated and series changes, authorized Family Memories
  and Shared Records producers, live arrival updates, and responsive visual/accessibility acceptance.
  Child diary/artwork producers depend on M5 (#131).
- [ ] **Shared Records transaction PDF (#497, design #566).** Decide how verified full names are captured and
  retained at submission without retroactively substituting a current display name. Existing entries and original
  requests have membership IDs only and report their historical names as unavailable. Review retention, export wording,
  and privacy, then run Development acceptance for parent-only downloads, empty and invalid ranges, paging and print.
- [ ] **Shared records (#477, M4).** Shared Fund proposals and agreement, contribution reports with required
  attachments, acknowledgment and mismatch history, the progress thermometer, one-time Child Support records, and the
  navigation link with a waiting-on-you dot are built (November 7, 2026; decisions in
  `docs/design/shared-records-issue-477.md`).
  - [ ] Create the `shared-records` storage container, its role and `SharedRecords__BlobServiceUri` on development and
    production (`docs/runbooks/azure-environments.md`); until then reports answer "Attachments can't be saved yet."
  - [ ] Verify the approved paper-and-ribbon header on Development in both themes and with enlarged text.
  - [x] JPEG attachments labelled `image/pjpeg`, `image/jpg` or with no type are accepted by extension and sent as
    `image/jpeg` (#847, December 6, 2026).
  - [ ] After deploy, attach a JPEG photo from an iPhone, an Android phone and Windows and macOS desktops to a
    contribution and a support payment (#847).
  - [x] iPhone HEIC photos become JPEGs in the browser where it can read them (iPhone Safari), and photos over 10 MB
    are made smaller (longest side 4,096 px, then smaller) before upload; other browsers explain HEIC (#847).
  - [ ] Owner, physical iPhone: attach a HEIC photo from Files and a photo from the library; both arrive as JPEGs (#847).
  - [x] iPhone library photos still refused after #856 (server saw a non-JPEG or empty body): the form now reads the
    whole photo when it's chosen, clears the picker only afterwards and uploads that in-memory copy; an empty upload
    gets its own message, and a refused upload logs its length and a fixed kind name such as heic, never its bytes (#847, December 6, 2026).
  - [x] After that deploy the iPhone showed "The file arrived empty": the photo was read, but iPhone Safari empties a
    file body that Angular's service worker passes on. Writes now bypass the service worker (`ngsw-bypass`) (#847).
  - [x] With the service worker bypassed, the iPhone's send never finished ("Reporting contribution…" forever). The
    report now sends the photo's bytes rather than the file, and stops after two minutes with the connection
    message instead of spinning (#847).
  - [x] Photos over 500 KB are shrunk to 2,048 px on the longest side before upload (a 3.9 MB photo becomes about
    0.34 MB), so uploads finish several times faster on cellular; PDFs and small images are unchanged (#847).
  - [ ] Owner, physical iPhone on Dev: a library photo attaches and the contribution is recorded (#847).
  - [ ] Proposal revisions before agreement (today the other parent requests changes and a new proposal is sent).
  - [ ] In-app notices on submission and when acknowledged entries reach a target, once the notifications feed (#178)
    exists; the navigation dot stands in until then.
  - [ ] Verify pending indicators on a phone and desktop in both themes with a slow submission and
    attachment error, including reduced motion (#496).
  - [ ] Owner review of the Child Support wording for the U.S., Canada and Mexico, and of attachment retention.
  - [ ] Verify on the development site in both themes on a phone and a desktop, including screen reader use and a
    shared-device switch from a parent to a child.
- [ ] **Child Essentials (#126, M4).** Complete section editing and protected history, concurrent edit handling,
  and in-page update indicators.
  - [ ] Verify shared and household Routines in both themes, including protected history, revision acceptance, and stop sharing. Coordinate household update indicators with #128.
  - [x] Verify the allergy PDF renderer with one child, multiple children, empty allergy states and long notes.
    Correct fractional-height pagination; keep API scope and page-count regression checks in CI.
  - [x] Routines draft-preservation and allergy PDF regression checks passed in CI (#465).
  - [ ] Verify adding an emergency contact to all children on desktop and mobile, including partial saves,
    retry and preserving each child’s Call first selection (#499).
  - [x] #128 in-page update flow for School, Allergies & Food, Clothing & Shoes and What Helps: navigation dot,
    first-visit banners, child and section dots, row highlights (November 7, 2026).
  - [x] #128 update notices for Routines (shared rows, and a dot on the co-parent's tab until opened), Emergency
    Contacts and Shared Caregivers (November 7, 2026). Ratings, accepting a routine and stopping sharing make none.
  - [ ] Extend #128 update notices to Medication (values stay in the protected record) when it ships.
  - [x] Put update dots on the section tiles and clear them on open. Keep row highlights tied to visibility and household routine notices tied to the co-parent tab.
  - [x] Match the approved mockups (November 7, 2026): illustrated section tiles with what each holds, two columns on
    wide screens, one section at a time on phones with a way back, value rows in a card, Edit and History pills,
    segmented Routines tabs, caregiver and contact cards with Call buttons, banner icons.
  - [ ] Replace the section illustrations cut from the mockup (`src/frontend/public/art/child-essentials/`) with the
    original illustration exports (about 400px wide, transparent) when the owner has them.
  - [ ] Verify the Clothing & Shoes, What Helps, School, Allergies & Food, Routines, Caregivers and Emergency Contacts
    screens on the development site in both themes, on a phone and a desktop. Include the illustrated section
    headers, return focus, and caregiver card actions at 320px and with enlarged text (#510).
  - [ ] On dev, verify each section replaces the overview in the desktop main area while the sidebar stays visible,
    and that Back restores focus to the same child’s tile on mobile and desktop (#527).
  - [ ] Still missing from the mockups: the Medication tile (#127), the Download PDF bottom sheet with the child
    picker.
  - [ ] Verify caregiver phone formatting and stars beside names on desktop and mobile in both themes,
    including screen-reader rating announcements (#502, #503).
- [ ] **Shared Caregivers (#130, M4).** Verify caregiver details, duplicate-number confirmation, and independent ratings on mobile and desktop in both themes.
  - [ ] Verify adding to all children (#500), including partial saves, retries and separate ratings.
- [ ] **Privacy audit and Privacy Notice (#416, M3, October 31, 2026).** Inventory and findings in
  `docs/privacy/`; public notice at `/privacy`, linked from the sign-in-area footer, parent Settings and kids'
  Settings. Owner decisions: operator Eric Saldivar (individual), US families only, contact
  `privacy@parenthesisfamily.com`. No consent banner: all storage is essential or a user's own choice, and
  `storage-inventory.spec.ts` flags new storage.
  - [x] Inventory, findings, notice, links and tests (PR into `release/0.3.0`, October 31, 2026).
  - [ ] **Owner:** create `privacy@parenthesisfamily.com` (or a forward to you) before production.
  - [ ] Owner to check the notice on the development site, signed out and signed in, on a phone and desktop.
  - [ ] Decide a retention period for audit records (kept indefinitely today).
  - [ ] Before a significant notice change: a way to tell parents first (the notice promises this).
  - [ ] Before v0.5.0 child diary/artwork: revisit COPPA notice and consent, since children will add content.
  - [ ] Before families outside the US: GDPR/UK GDPR wording, lawful bases and regulator contact.
  - [ ] Later, if wanted: self-service data export (today a copy is sent on request within 30 days).
  - [ ] Before public launch: a lawyer's review of the notice.
  - [x] **Owner:** decided D1 to D11 in `docs/privacy/medication-preflight-127.md` (November 12, 2026); the approved
    flow is in the data inventory and the notice's new Health information section.
  - [x] Allergies, medical providers and Child Essentials are in the data inventory and notice (preflight D11).
  - [ ] **Before medication reaches production (#127, D2):** a lawyer reviews the preflight, the Health information
    section and the breach runbook (`docs/runbooks/breach-response.md`), including whether Washington's or
    Nevada's consumer health data laws require a separate consumer health data policy.
- [ ] **Switch Profiles showed the other parent after account switching (#405, M3, November 5, 2026).** Cause:
  the phone was still Parent A's shared device, and Parent B's sign-out went to that device's picker. Owner decision:
  B goes to sign-in and the device stays A's; the tab keeps showing sign-in until someone signs in again. Server
  rules unchanged (only A's PIN opens A's tile).
  - [x] Sign-out/Switch profile routing, regression tests for sequential parent sign-ins (PR into `release/0.3.0`,
    November 5, 2026).
  - [ ] Owner retest on the development site after the release promotion: A sets up a phone, signs out, B signs in
    with a password and signs out (lands on sign-in, no A tile, also after reload and Back), then A's PIN still works;
    repeat B to A.
  - [ ] Owner: which message showed when the PIN on the wrong tile was rejected (wrong PIN, try later, or "can't sign
    in on this device"), to close out the PIN observation.
- [ ] **Slow first calendar load (#415, M3, November 4, 2026).** Cause: cold starts after scaling to zero, not the
  calendar queries. Owner decisions: keep scaling to zero; cache calendar periods in memory only. Timings and how to
  measure: `docs/runbooks/calendar-load-timing.md`.
  - [x] ReadyToRun, single-platform image (867 MB to 290 MB), compressed app files, warm-up after listening,
    `Server-Timing`, parallel start-up calls, waking-up message, one quiet retry, in-memory cache (PR into
    `release/0.3.0`, November 4, 2026).
  - [ ] Owner to time the development site before and after the release promotion with
    `scripts/measure-cold-start.sh` and the browser steps in the runbook (the sandbox can't reach it), and record the
    numbers in the runbook.
  - [ ] Owner acceptance on development: the waking-up message after a quiet spell, moving between weeks, and that an
    edit or a co-parent's change shows after returning to the calendar.
- [ ] **Branded loading indicator (#413, M3, October 31, 2026).** Reusable approved icon animation is wired to
  calendar event/task/reminder saves and event/profile photo uploads; reduced motion and measured/unknown upload
  progress are supported. Retryable profile upload failures retain the explicitly unsaved preview.
  - [x] Follow-up fixes (November 4, 2026): event upload loading/results use one persistent status region;
    profile uploads retain the unsaved photo after rate limiting and clear old preview/success announcements
    before another operation. Regression tests cover connection, rate-limit and server failures.
  - [x] Browser emulation (November 4, 2026): 20 desktop/phone-width scenario combinations passed across runs,
    covering both themes and motion preferences, save/upload recovery and axe scans. One synthetic-family setup
    timeout passed on focused rerun. Evidence/limits: `docs/design/reviews/issue-413/README.md`.
  - [ ] Verify physical phone/desktop layout and spoken loading/completion/error announcements with
    NVDA/VoiceOver, including measured/unknown event upload progress. Browser emulation, axe and DOM assertions
    do not certify real devices or spoken screen-reader acceptance.
  - [ ] Complete owner acceptance on development after release promotion, including real upload persistence.
- [ ] **Event photos and Family Memories (#403, M3, October 31, 2026).** Owner approved the rules and the delivery
  plan (decisions comment on #403). Design: `docs/design/handoffs/EVENT_PHOTOS_403.md`, boards in
  `docs/design/reviews/issue-403/`. Google Photos export is #404, separate.
  - [x] Owner design review of the #403 boards: approved October 31, 2026, in the Claude app. The `design approved`
    label is the owner's to apply.
  - [x] Backend PR: Memories module, migrations, private blob storage, upload/read/delete endpoints, sharing and
    download settings, per-parent quota and event spots, expiry worker, uploads behind a feature flag. PR opened
    October 31, 2026 (branch `feat/403-event-photos-backend`); merged as #407 on October 31, 2026.
  - [ ] Owner to verify on the development site once release 0.3.0 is promoted to `develop`: upload, share, unshare,
    delete, download permission and Download all.
  - [ ] Owner Azure step: private `event-photos` container in each environment's storage account, Container App
    identity granted Storage Blob Data Contributor on it. Development done by the owner October 31, 2026 (uploads
    on); production still to do, with uploads off until the iPhone HEIC check. Owner to confirm in Cost analysis
    (Service name = Storage) that dev storage stays at $0 or cents.
  - [x] Frontend PR: event Photos section, upload, sharing, Family Memories page, Settings, dashboard card. Merged as
    #408 on October 31, 2026.
  - [x] ZIP download PR (streamed, nothing stored, each photo re-checked before it's written). Merged as #409 on
    October 31, 2026.
  - [ ] Release PR #410 SonarCloud gate (C reliability on new code). Fixed the `reduce()` without an initial value
    (#411, merged October 31, 2026). Two more reliability findings had been marked Accepted in SonarCloud: the
    hidden photo file input with no label (Web:InputWithoutLabelCheck) and a synchronous `Write` in the upload
    reader (S6966); fixed on branch `feat/sonar-410-reliability-2`. Tick when merged, the two Accepted findings
    show as Fixed and #410's Release security gate is green.
  - [ ] Physical iPhone check that Safari converts HEIC to JPEG in the picker before uploads are enabled on
    production (physical device checks are deferred to #112).
  - [ ] Owner to reconsider 14-day retention later; existing uploads keep their period.
- [ ] **Google Photos export (#404, M3, epic #61, November 4, 2026).** Owner chose one album per event and export of a
  whole memory or a single photo. Design: `docs/design/handoffs/GOOGLE_PHOTOS_EXPORT_404.md`, boards in
  `docs/design/reviews/issue-404/`, Google setup and verification tracker in `docs/runbooks/google-photos-export.md`.
  - [x] Owner design review of the #404 boards: approved November 4, 2026, in the Claude app, with both open
    questions as proposed (no re-export in M3; `appendonly` only). The `design approved` label is the owner's to
    apply.
  - [x] Owner Google Cloud steps (runbook section 1): Photos Library API enabled, `photoslibrary.appendonly` added
    (console shows it as sensitive), separate OAuth client `parenthesis-dev-photos` created, development site
    settings set (November 5, 2026).
  - [ ] Record the actual domain ownership, brand verification and publishing status in the runbook tracker.
  - [x] Backend PR: connection and OAuth, encrypted token, export queue and worker, status endpoints, feature flag,
    tests with a fake Google client; Privacy Notice and data inventory name Google Photos. Merged into
    `release/0.3.0` in #425 (November 5, 2026).
  - [ ] Confirm with real Google test accounts what the backend assumes from Google's docs and couldn't check against
    the fake: a full Google storage reports item status code 8 (RESOURCE_EXHAUSTED) in `batchCreate`, and a deleted
    album makes `batchCreate` answer 400/403/404 (the worker then makes a new album). Adjust the mapping if not.
  - [x] Running more than one copy of the app (development allows 2 replicas): one export pass at a time through a
    Postgres advisory lock, and the daily request count kept in the database (Copilot on release PR #428, fixed
    November 5, 2026).
  - [x] Owner decision (Copilot on release PR #428): if Google creates an album but the answer times out, the next try
    makes a second, empty album for that event. Accepted and documented in the design (November 5, 2026); revisit
    with a read scope for app-made albums only if the end-to-end test shows it happening.
  - [x] Frontend PR: Settings card, memory and photo export, status and error states. Merged into
    `release/0.3.0` in #426 (November 5, 2026).
  - [ ] End-to-end with two test Google accounts in Testing mode; then the demo video and Google submission.
  - [ ] Production only after Google approves the scope; keep the tracker's two readiness columns separate.
- [ ] **Faster PR checks (owner request, November 5, 2026).** Playwright is split across three machines in the
  `chore/faster-pr-checks` PR; the docs describe the rest ([Keeping PRs moving](docs/development-workflow.md#keeping-prs-moving)).
  - [ ] Owner, after that PR merges: turn off **Require branches to be up to date before merging** on the
    **release branches** ruleset (Settings → Rules → Rulesets → release branches → Require status checks to pass).
    Keep every required check. `develop` and `main` stay as they are.
  - [ ] Compare a few sharded runs with the single-machine time (about 13 minutes) and adjust the number of shards.
- [ ] **Dependabot PR #384 dependency validation (#398, October 30, 2026).** Conflicts against `release/0.3.0`
  resolved while retaining current PR issue-link safeguards, DataProtection, cryptography pins and SkiaSharp packages.
  Six dependency upgrades remain; SwaggerUI was already current.
  - [ ] Verify fresh candidate CI, backend build/format/tests and dependency compatibility before owner merge;
    conflict resolution alone is not acceptance or deployment.

- [ ] **Dependabot milestone routing (#394, October 30, 2026).** All five version-update entries target
  `release/0.5.0` (moved from `release/0.4.0` on December 1, 2026; from `release/0.3.0` on November 7); trusted-default-branch automation routes same-repository bot PRs to the latest existing release
  matching an open milestone, with no main/develop fallback.
  - [ ] Promote through the normal release route to `main`; configuration and routing are inactive until then.
  - [ ] Verify live bot-token permissions, scheduled/manual routing, next-milestone rollover, conflicts/review
    handling and required checks against the retargeted candidate. No live routing or deployment claimed locally.
  - [ ] Update all static target-branch entries when cutting each release and promote the configuration normally;
    routing corrects PR bases in the interim, but cannot change which manifests Dependabot scanned.
  - [ ] Security updates still start on main under GitHub's platform behavior before routing; alerts stay enabled.

- [ ] **Dependabot Sonar findings (#394, #544).** Verify a fresh `develop` analysis closes
  `githubactions:S7631` on the tracking checkout and `jssecurity:S5145` on routing error output after promotion.
- [ ] **Dependabot tracking issues (#544).** After normal promotion to `main`, verify a real Dependabot PR gets
  one issue and passes the required tracking check. Rerun the writer to verify that it reuses the issue and link.
- [ ] **MailKit 5 (held from Dependabot PR #602, November 12, 2026).** MailKit stays at 4.18.x: 5.0.0 changes
  `SmtpClient.SendAsync`, so `CoParent.Infrastructure/Email/EmailSender.cs` must be updated in its own change, then
  confirmation and password-reset email checked against Mailpit. Dependabot ignores MailKit major updates until then
  (`.github/dependabot.yml`; Dependabot reads it from `main`). Remove that rule with the upgrade.
- [ ] **.NET 11 SDK image (Dependabot PR #599, closed November 12, 2026).** The owner deferred `dotnet/sdk` 11.0 for
  the API image build stage to a later release. With it, the API image and Playwright checks failed; upgrade the
  SDK (and `global.json`, if needed) in its own change and get those checks passing first. Until then Dependabot
  ignores 11.x `Microsoft.AspNetCore.*`, `Microsoft.EntityFrameworkCore*`, `Microsoft.Extensions.*` and `System.*`
  packages (`.github/dependabot.yml`); remove those rules with the upgrade. Dependabot PR #623 proposed
  SignalR.Client 11.0.0 and was kept on 10.0.15.

- [ ] **Daily Discord health summary (#114, October 28, 2026).** Workflow and regression tests prepared for monitor
  `804458679`, daily at 8 AM America/Chicago with automatic DST handling; existing outage alerts unchanged.
  - [ ] Review required PR checks and promote through the normal release route to `main` (scheduled workflows run there).
  - [ ] Run **Daily Discord health report** manually from `main`; verify real API metrics, Discord receipt and continued
    native outage/recovery notifications. Secret values and live delivery were not accessible during implementation.

- [ ] **Shared-device flow #153 (design PR #332; implementation branch `feat/153-shared-device-flow`,
  October 28, 2026).** Preserve every recorded visual approval (incl. the dark desktop recovery board, the four email
  concepts and the approved dark desktop states); unapproved supplements stay pending. Details:
  `docs/design/shared-device-state-audit-153.md` and [ADR-0007](docs/adr/0007-shared-devices-and-parent-pins.md).
  - [x] Server rules (implementation PR): explicit "Is this a shared family device?" setup after password sign-in;
    fixed 30-day expiry; picker shows only the setting-up parent and approved children; six-digit parent PIN;
    shared pause (3) → reset-required lock (3 more) for parent and child PINs, server-side and cross-device, race-safe;
    immediate child PIN reset by either parent with a notice to the other; parent PIN change after password
    confirmation; device-bound parent sessions ended by revocation, expiry or lost membership; switch profile versus
    full sign-out; four PIN emails through the existing `EmailTemplate` pipeline, reporting real send results.
    Backend integration tests and Vitest specs cover them.
  - [x] App screens using the existing design system and the unchanged approved icon: setup question/PIN form, parent
    PIN entry/pause/lock, child pause/lock, picker failure and expired/revoked state, parent PIN settings, device list
    expiry, child PIN reset, Switch profile and Sign out.
  - [x] ADR-0007 accepted by the owner (October 28, 2026), with the sign-out, takeover, PIN scope, lockout, reset-email
    and expiry-reminder confirmations recorded; implementation released to `develop` in #338.
  - [x] Owner decisions (October 28, 2026, PR conversation), implemented: single-use parent PIN reset link valid 15
    minutes, at most one parent-requested link per 15 minutes, still needing password sign-in and confirmation;
    paired child tablet opens straight to the PIN; "No" to shared setup remembered per browser and parent; devices
    registered before the change expire 30 days after registration.
  - [x] Owner fix after testing on `develop` (October 28, 2026): parents couldn't find the picker. Setup now ends at
    the picker (enter the PIN just chosen), shared devices show a visible Switch profile button, Sign out keeps the
    device and returns to the picker, and Settings offers "Stop sharing this device" for the browser in use.
  - [x] Owner approved the Switch profile header button (labelled on every size, kept in the account menu too) and
    the neutral "Stop sharing this device" confirmation, reusing existing components (October 28, 2026; boards in
    `docs/design/reviews/issue-153/picker-fix-2026-10-28/`).
  - [ ] Pending design review: new state supplements (R/P/E/D in `reviews/issue-153/states.html`), explicit
    mobile-dark/desktop-light reuse, parent lock, initial parent PIN form, notification-failure variants. The
    implemented screens follow the existing design system and are not claimed to match unapproved supplements.
  - [ ] Exact wordmark/lockup exports still unavailable: headers keep the approved icon plus the text wordmark
    (`shared/components/brand/logo.ts`, `TODO(brand)`); emails keep the CID icon plus text wordmark.
  - [ ] Email client testing (Gmail web/mobile, Outlook Windows/web, Apple Mail/iOS, both themes, images blocked) with
    real test sends; retry/outbox delivery (F-09) instead of log-and-continue.
  - [ ] Real screen reader, physical phones, 200% text/400% zoom, forced colors and reduced motion on the release
    candidate; live dev-site walkthrough of every #153 verification scenario.
  - [ ] Owner acceptance of #153 after testing the flow on `develop` (ADR-0007 itself is accepted), with the release
    PR's CI and SonarCloud analysis green; #153 stays open until then. Deferred: child
    personal-device sign-in, photos, QR pairing, push/in-app alerts, child-home redesign.
- [ ] **Independent parent and child profile photos (#388, owner decisions October 30, 2026).** Details and limits:
  `docs/design/handoffs/PROFILE_PHOTOS_388.md`.
  - [x] Each parent's own photo, each parent's private photo of each child, and each child's own photo, edited only in
    Settings; picker and PIN screens show each person's own photo; desktop calendar circles show photos, phones keep
    initials. Uploads validated, bounded, re-encoded without metadata and served only through authorized URLs.
    API, Vitest and Playwright (desktop and 320/390 touch Chromium, both themes) coverage.
  - [x] Owner design review of the Settings "Profile photos" section, the photo editor and the child's "Your picture"
    card: approved by the owner October 30, 2026. The `design approved` label is the owner's to apply.
  - [ ] Mobile WebKit Playwright profiles in CI, physical iPhone (HEIC photo conversion by Safari) and Android
    photo pickers, real screen reader pass of the editor.
- [ ] **Child Essentials School redesign (#655, M5, owner-approved Figma page 133:2).** School only; other categories
  follow category by category.
  - [ ] Owner review of the PR and its Figma comparison sheets, then a dev-site check in both themes and on a phone.
  - [ ] Long values on 320px phones wrap right-aligned under the value column (Figma shows short values only); a
    U.S. phone number can break after its hyphen. Ask the owner whether long values should stack under the label.
  - [ ] The phone topbar wraps the bell and account menu onto a second line at 320px (existing shell, not School).
- [ ] **Child Essentials Medical redesign and reference PDF (#659, M5, owner-approved Figma page 174:2).** Providers,
  medication and the combined Medical reference PDF (branch `feat/659-medical-redesign`, November 17, 2026).
  - [ ] Owner review of the PR, the Figma review notes and the PDF evidence, then a dev-site check in both themes, on a
    phone, and of a downloaded PDF for one child, all children and current medications only, in English and Spanish.
  - [ ] Confirm the deviations listed in the PR: Add provider drawn solid (the empty-state frames show it at 76%), the
    PDF options kept behind "Download medication PDF" (the frames show the panel open), the PDF footer's generated
    date, discontinued medications shown in the PDF only when there are any, and Noto Sans Bold for the PDF wordmark
    (the frame's Segoe UI isn't embeddable).
  - [ ] Medication records have no "Updated" cue: the frames show none. Ask the owner whether they should.
  - [ ] Owner retest of the December 1 acceptance fixes (branch `feat/659-medical-acceptance-fixes`): on 390px and
    320px phones the artwork is centered in a box 10px from each edge; in the all-children PDF a medication table that
    runs onto a new page repeats its heading ("Discontinued medications (continued)") and column labels, and a heading
    never ends a page without its first row.
- [ ] **VoiceOver: calendar save toast announced after focus settles (#650).** On the owner's Mac
  (`docs/runbooks/voiceover-macos.md`), run `calendar-voiceover` and `dates-voiceover` several times. The transcripts
  must never fall back to reading the toast with the VoiceOver cursor. Then make `toastHeardOrRead` a hard assertion.
- [ ] **Weekly PR cap retired (#702, November 22, 2026).** The owner removed the 3-a-week release/* -> develop cap.
  - [ ] Owner: remove **Weekly PR limit** from the required status checks in any ruleset (for example `develop`)
    before this change reaches `main`. The check runs from `main`'s copy of the workflow (`pull_request_target`), so
    once `main` no longer has it, a required check that never reports would block PRs. Until then the old check still
    runs; the `owner-approved-pr` label still overrides it.
  - [ ] Remove the dead cap code from `scripts/claude_queue_run.py` (`parse_usage`, `weekly_limit_applies`,
    `weekly_usage`, `weekly_limit_reached`) and its tests, through a supervised runner change.
- [x] **Playwright gate: cached browser system packages (#684).** Confirmed with a warm cache on #682's release gate
  (November 18, 2026): the shards took 7–9 minutes instead of 20–35, and the warm-up job found both caches and
  installed nothing. The cache is keyed on the Playwright version, so Ubuntu package updates are still downloaded until
  the next Playwright update.
- [ ] **Chat keeps the site awake (#700).** The chat connection now closes a minute after the page is hidden and
  reconnects when it's shown, so the container app can scale to zero.
  - [ ] Owner check after deploy: with no signed-in tab visible, Development's replica count drops to 0 within about
    10 minutes, and the daily container app cost falls in Cost analysis.
  - [ ] Optional: the Azure budget shutdown (Automation runbook `Stop-Parenthesis`, action group
    `ag-parenthesis-budget-stop`, budget `parenthesis-shutdown`) set up in the portal on November 22 is not yet
    recorded in `docs/runbooks/azure-environments.md`; add it and the script there.
- [ ] **Accepted Sonar findings on develop (#706).** 11 code findings accepted without a reason are fixed in code.
  - [ ] After this reaches `develop`, confirm Sonar shows them as fixed.
  - [ ] Owner: add a reason in SonarQube Cloud for the `Web:S6845` `tabindex` finding in
    `calendar-week.component.html`. It's the same labelled, scrollable region as the week calendar's, which has the
    owner's October 19 WCAG 2.1.1 decision.
- [ ] **Child Essentials section fixes (#679, #680, M5).** No outline around an open section; choosing another child
  keeps the open section for that child.
  - [ ] Owner check on the dev site, desktop and phone, both themes.
- [ ] **Child Essentials warm landing page (#669, M5, owner-approved Figma 1321:2, 1321:56, 1321:110, 1321:168).**
  Landing only; the cleaned category art is `art/child-essentials/tiles/`.
  - [ ] Owner review of the PR and its Figma comparison, then a dev-site check in both themes and on a phone.
  - [ ] The frames set the card text in Segoe UI; the app uses the system font stack, which is Segoe UI on Windows and
    the platform's own UI font elsewhere. Confirm, or choose an embedded font.
- [ ] **Child Essentials Clothing & Shoes redesign (#660, M5, owner-approved Figma page 279:2).** Clothing & Shoes
  only; "Fit notes" shows as "Clothing notes" and is still stored as `fitNotes`.
  - [ ] Owner review of the PR and its Figma comparison sheets, then a dev-site check in both themes and on a phone.
  - [x] The Clothing & Shoes tile reads "Sizes and clothing notes" (owner decision in #669; done in its PR).
  - [ ] School keeps its own 76% panels and outlined Save (its approved frames). If School should match Clothing's
    45% panels, translucent fields and filled Save, move it onto the new `--color-panel-translucent` and
    `--color-field-translucent` tokens.
- [ ] **Child Essentials Allergies & Food redesign and branded allergy PDF (#662, M5, owner-approved Figma page
  331:2 and print frame 332:2).** Allergies & Food only; allergy notes only in the PDF.
  - [ ] Owner review of the PR and its Figma comparison, then a dev-site check in both themes and on a phone, and a
    printed (grayscale) copy of the PDF.
  - [ ] The frames draw "Download allergy PDF" in Segoe UI (the old website baseline); the app uses Inter like every
    other control. Confirm with the owner.
- [ ] **Child Essentials What Helps redesign (#667, M5, owner-approved Figma page 878:194).** What Helps only; the
  cleaned bunny is `art/child-essentials/what-helps-cutout.webp` (the tile keeps `what-helps.webp`).
  - [ ] Owner review of the PR and its Figma comparison, then a dev-site check in both themes and on a phone.
  - [ ] Owner retest of the December 1 fix (branch `feat/essentials-state-panels`): initial loading shows two 44px
    placeholder bars under "Loading What Helps…" (frame 882:3725).
- [ ] **Child Essentials Shared Caregivers redesign (#664, M5, owner-approved Figma page 626:194).** Role, Notes and
  the Children choice added (owner decision, November 18, 2026).
  - [x] Address promotion #674 review findings: require a child selection before adding a caregiver and use
    12px outlined management buttons (November 18, 2026). Local checks are recorded in the fix PR;
    integrated browser and owner acceptance remain pending below.
  - [ ] Owner review of the PR and its Figma comparison, then a dev-site check in both themes and on a phone.
  - [x] Owner decision (December 1, 2026): Remove archives with restore, as the frames show. Built on
    `feat/essentials-state-panels`: archived caregivers keep their record (newest 30) and either parent restores them.
  - [ ] Figma shows only the archive confirmation (635:1763). The "Archived caregivers" list with Restore uses the
    section's existing styles; it needs a Figma design, then an owner check on the dev site.
  - [ ] School pickup isn't in the approved sheet; it stays as a checkbox so saved values aren't lost. Confirm with the owner.
  - [ ] Owner retest of the December 1 state fixes (branch `feat/essentials-state-panels`): loading and the empty list on
    the light state surface (frames 635:3500, 635:3423), and "Could not save. Your edits are preserved." (635:3246).
  - [ ] The phone artwork `caregivers-portrait.webp` has a faint checkerboard baked in, and so does the approved Figma
    frame's copy (617:475). Needs a clean version of the artwork in both places.
- [ ] **Child Essentials Emergency Contacts redesign (#665, M5, owner-approved Figma page 715:194).**
  - [ ] Owner review of the PR and its Figma comparison, then a dev-site check in both themes and on a phone.
  - [x] "Add to all children" isn't in the approved form; it stays as a checkbox so the existing workflow isn't lost
    (owner decision, December 1, 2026).
  - [ ] Owner retest of the December 1 state fixes (branch `feat/essentials-state-panels`): field errors once a field is
    left (729:9856), Keep editing / Discard on Cancel with a changed draft (729:10420), placeholder bars while loading
    (729:15007), one tinted load-failed message (729:15482), and the empty list's help and Add inside its panel (729:14534).
  - [ ] "Change Call first contact" panel (729:13542): built, opened from a Change button on the Call first card (owner
    decision, December 1, 2026; the button isn't in Figma). Owner check on the dev site; it uses radios, not the frame's
    checkboxes, because a child has one Call first contact.
- [ ] **Child Essentials Routines redesign (#666, M5, owner-approved Figma page 811:194).**
  - [ ] Owner review of the PR and its Figma comparison, then a dev-site check in both themes and on a phone.
  - [ ] Dark-mode tab and subcard fills were matched from the dark frames' look, not read value by value; confirm.
  - [ ] Owner retest of the December 1 fixes (branch `feat/666-routines-figma-states`): edit, save failed (Retry) and
    conflict show only the form; history only, with Close history; the other parent's heading, explanation and filled
    Use in both homes; "{name}'s shared routines" with its explanation; the empty Shared state; the My routines heading;
    the Add form's "Routine name", plain checkboxes and Save.
- [ ] **One shared photo per child for both parents (#653, owner decision November 16, 2026).** Either parent sets it;
  the picker shows the child's own photo, else the shared one.
  - [ ] Owner retest on the dev site: Dad, signed in on the shared device, sees the photo Mom chose for each child.
  - [ ] Update the Figma Settings frame (12 · Parent · Settings): "Your children's photos", the shared-photo note and
    "You and your co-parent see this photo." under each child, replacing "Only you see these…" copy.
  - [ ] Owner test on the dev site after the release reaches `develop`; #388 stays open until then.
  - [ ] Move profile photos from PostgreSQL to private Azure Blob storage before the parent beta (v0.7.0, moved from v1.0.0 on November 13, 2026): change
    the photo endpoints' storage and copy existing photos once. Owner decision October 30, 2026: Postgres for now.
- [ ] **Open an event's location in Google Maps (#113, owner-approved stretch, October 29, 2026).**
  - [x] Event details show **Open in Google Maps** under Where: a Google Maps directions link
    (`https://www.google.com/maps/dir/?api=1&destination=…`, no API key), percent-encoded, opening in a new tab with no
    referrer. No embedded map, Maps SDK, location permission or tracking. Blank, punctuation-only or over-long
    locations stay plain text. The API already hides locations people mustn't see, and request logs leave out bodies.
  - [x] The Location field's hint asks for "the street, city and ZIP" so directions find the right place (owner,
    October 29, 2026). The link itself sends the address to Google only when it's tapped; suggestions while typing
    came later in #354 (below), which sends typed text to Google through our API when that feature is on.
  - [x] Vitest (URL building, encoding, malformed input, details link, axe) and a Playwright check that the link opens
    Google's URL in a new tab with the right destination and no referrer (Google answered by a local stand-in).
  - [x] Follow-up opened as #354 (address suggestions while typing); see its entry below.
  - [ ] Real devices: iPhone (Safari, Google Maps installed and not), Android (Chrome, with and without the app),
    desktop browsers. Headless browsers can't show whether the Maps app opens.
  - [x] Owner approved the link's design as built (October 29, 2026; `docs/design/reviews/issue-113/`).
- [ ] **Address suggestions while typing a location (#354, owner decisions October 29, 2026).**
  - [x] Our API asks Google Places Autocomplete (New) with a server-side key; a picked suggestion saves its text only
    (no Place Details). Parents only, 60 a minute each; 300 Google requests a Pacific day; off without
    `Places__ApiKey` or with `Places__Enabled=false`; typed text and results never logged or stored.
  - [x] Location field suggestions on Add and Edit (combobox, keyboard, "Google Maps" attribution); plain text when
    off, capped or failing. Integration tests with a fake Google, Vitest and axe.
  - [x] Owner set up Google Cloud project `parenthesis-dev` (October 29, 2026): Places API (New) enabled, key
    `parenthesis-dev-places` restricted to Places API (New) only, no application restriction (server-side key).
  - [ ] Owner: when the Google Cloud **free trial is upgraded to a paid account**, lower the quota
    *AutocompletePlacesRequest per minute* from 12,000 to **10** (the free trial doesn't allow quota changes; it also
    doesn't charge the card). Google offers no per-day Autocomplete quota and no spend cap for Places, so the daily
    limit is Parenthesis's own 300 a day.
  - [x] Owner put the key in the dev Key Vault and app settings (`places-api-key`, `Places__ApiKey`,
    `Places__DailyLimit=300`; October 29, 2026, Succeeded).
  - [x] Owner set a $1 alert-only budget (all services; spend caps aren't available for Places), October 29, 2026.
  - [x] Owner: try suggestions on `develop` once #353 and #356 are released there. Confirmed working October 29,
    2026, after #360/#363 fixed the Pacific-day lookup in the chiseled image (release PR #362).
    ([runbook](docs/runbooks/google-places-suggestions.md), "Check it works").
- [ ] **Nearby places first in location suggestions (#414, owner decisions November 4, 2026).**
  - [x] "Use my location" toggle beside the Location field (Add and Edit), shown only when suggestions are on and the
    browser supports location. Position rounded to about 1 km on the server and sent to Google as a 50 km bias; never
    stored, logged, remembered between pages, or shown to the co-parent. Without it, suggestions are US only.
  - [x] Denied, unavailable and timed-out location each explain the fallback; typing and suggestions keep working.
  - [x] Integration tests (rounding, bias, US limit, bad coordinates ignored), Vitest and axe; Privacy Notice, data
    inventory and Places runbook updated.
  - [ ] Owner: on the dev site, search a chain with a nearby branch (e.g. "Texas Roadhouse" in Texas) with location
    on and check the nearby branch comes first; then block location and check the fallback message.
  - [x] Owner approved the suggestion list (October 29, 2026) with at most three suggestions and no embedded maps
    anywhere (`docs/design/reviews/issue-354/`).
  - [ ] Owner: before production, check the "Google Maps" text attribution against Google's current Places API (New)
    policies (owner decision: keep the text for the development site). Google suggestions are in the privacy notice
    (#416, October 31, 2026).
  - [ ] Production stays off until the owner decides; revisit the cap and cost with real usage.
- [ ] **Copy family events to parents' Google Calendars, one way (#386, owner decisions October 30, 2026).** Under
  Settings, not on the calendar; Parenthesis never reads Google. Scope `calendar.app.created` only; a "Parenthesis
  Family" secondary calendar per parent; refresh tokens encrypted with data protection, never logged
  ([runbook](docs/runbooks/google-calendar-sync.md)).
  - [x] API: connect (OAuth code flow with PKCE, state bound to the parent), disconnect (removes the calendar, revokes
    access), and a background copy of confirmed events every minute (creates, edits, cancellations; pending requests
    and pending changes never copied; the co-parent's unavailable time stays "Unavailable"). Stops and asks to
    reconnect when access is revoked or the calendar is deleted. Off without `GoogleCalendar__ClientId` and
    `GoogleCalendar__ClientSecret`. Integration tests with a fake Google.
  - [x] Settings → Google Calendar section and the `/settings/google-calendar` return page, with Vitest and axe.
  - [x] Each parent chooses which kinds of event to copy (owner decision October 30, 2026): a multi-select
    "Events to copy" list, everything but the co-parent's unavailable time ticked at first; unticked kinds leave Google.
  - [ ] **Owner:** Google Cloud setup in `parenthesis-dev` (runbook step 1): enable the Calendar API, consent screen
    with the one scope and test users, web OAuth client with the dev redirect URI.
  - [ ] **Owner:** client ID and secret in the dev Key Vault and app settings (runbook step 2), then "Check it works".
  - [x] Owner approved the "Events to copy" dropdown design as shown in the screenshots (October 30, 2026).
  - [ ] Before public launch: Google verification of the sensitive scope (privacy policy page, verified
    `parenthesisfamily.com`, demo video); runbook step 4. The privacy notice at `/privacy` covers Google Calendar and
    the Limited Use statement (#416, October 31, 2026).
  - [ ] Before production: encrypt the data-protection key ring with Key Vault (Platform hardening below), so the
    stored tokens are protected from a full database leak, not just a leak of their table.
  - [ ] Later, if wanted: tidy up a departing parent's Google calendar (today their token is deleted and the calendar
    stays in their Google account); child names in event descriptions.
- [ ] **Fixed-date integration tests (#193, #259, October 28, 2026).** `EventSeriesTests` failed once its fixed date
  (October 28, 2026) passed; PR #346 pins its clock with `ApiFactory.Clock.SetUtcNow`. Do the same for the other
  classes on fixed 2026 dates before those pass: `CalendarTests`, `CalendarSearchTests`, `DateRuleTests`, `TaskTests`,
  `TaskChecklistTests`, `ReminderTests`.
- [ ] **Calendar event search (#253, October 28, 2026).** Search pill beside Today (magnifier, today's date in the
  family time zone); server search across history by title, event type, parent's parenting time and date; upcoming
  first, then a labelled Past events group, each paged. Parent-only endpoint; family-scoped `(family_id, ends_at)` index,
  no database extension (owner decision). Backend integration tests, Vitest specs, and headless Chromium screenshots at
  320/480/1280px in both themes done.
  - [ ] Real screen reader (VoiceOver), physical phone, enlarged text and forced colors against the release candidate.
  - [ ] Required PR CI, SonarCloud quality gate and owner acceptance; #253 stays open until accepted.
- [ ] **Release PR #321 Playwright follow-up (#278, #279).** Run 40444374496 recorded 224 passes and 30
  failures in the new mobile recovery scenarios. Correct Cancel URL, displayed date and empty-week fixture
  assumptions; preserve mutation, focus, date and DST assertions. The gate remains fail-closed. Extend the job
  and global timeout to 60 and 48 minutes respectively so a full run and diagnostics can complete.
  - [x] Run the actual release candidate with all profiles, verify the results and review failed traces. Release PR
    #362's gate (run 40868443190) passed 259/259 on candidate `9052a9b` in all five profiles.
  - [ ] Verify selected palette cards in light/dark browser views; real-device and screen-reader checks remain open.

- [ ] **PR #321 remaining review and Playwright recovery (#255, #261, #278, #279).** Selected Add cards use a
  distinct tinted fill; palette keys are typed with documented aliases; dashboard palette mapping replaces shadowed
  subcategory fills; historical unknown-parent fallback differs from Unavailable. Prior #322 raw child-link fix verified.
  - [x] Frontend lint, 605 tests and production build; E2E typecheck, 8 report-policy tests and 254 discovered executions.
  - [x] Run the exact release candidate in Chromium/WebKit after review (later candidates include it; #362's gate
    passed 259/259 in all five profiles). Time fields now use accessible labels;
    slot targeting follows the visible layout and waits for loaded controls. Action/navigation/global timeouts bound
    failures while retaining the gate and diagnostic time. No full browser execution claimed locally (Docker/.NET absent).
  - [ ] Verify selected/unselected controls and unknown-parent fallback visually in both themes; real screen reader and
    physical-device acceptance remain separate. Existing stylesheet warning remains, reduced to 10.86 kB.

- [ ] **PR #321 Copilot corrections (#255, #261).** Persist parent palette slots, use fixed dual-parent swatches,
  preserve status borders, retain raw child links and correct completion/style documentation in one fix PR.
  - [ ] Backend build/format/integration and migration verification in CI (.NET SDK/Docker unavailable locally).
  - [ ] Release-candidate browser verification, both themes, keyboard and real screen-reader acceptance.

- [ ] **Approved calendar palette (#255, October 26, 2026).** Light/dark event, task, reminder, activity, unavailable and stable parent colors implemented.
  - [ ] Complete browser/phone visual checks in both modes, keyboard and screen-reader acceptance against the release candidate.
  - [ ] Verify PR CI and owner review before merge; deployment and issue acceptance remain separate.
- [ ] **Home calendar child buttons (#261, October 26, 2026).** Replace grouping text with Show all kids and
  authorized child-name buttons; filter the week without changing schedules, keep shared/child-free events, retain
  selection across week/list changes, and reset when access or family changes. Focused frontend tests added.
  - [ ] Owner visual retest after review/promotion: desktop and 320px phone in both themes, long/many child names,
    keyboard/focus and real screen reader, enlarged text/reflow, reduced motion and forced colors. Local Chromium
    could not be installed (download returned an invalid ZIP); browser/layout/device checks remain unverified.
  - [ ] Required PR CI, owner acceptance and deployment remain separate; #261 stays open.
- [ ] **Dependency compatibility review (#275, October 26, 2026).** All three dependency PRs are already merged.
  Prepared a Docker build-stage correction to Node 24, matching `.nvmrc` and the frontend engine range;
  Node 25 is outside that range and is end of life. See `docs/runbooks/dependency-review-275.md`.
  - [ ] Review the correction and run the API image build/smoke check in CI; Docker is unavailable locally.
  - [ ] Finish upstream Actions runner/breaking-change review before signing off the entire issue.
- [x] **Dependabot release branch policy (#275, #277).** Reconcile the older Copilot branch with the active release:
  retain the separate edited-event branch-policy workflow, existing issue-link enforcement and full regression suite;
  allow same-repository dependabot/* only into valid release/x.y.z branches. Main/develop and fork restrictions stay.
  - [ ] Verify PR CI and the three dependency PRs' source checks after the reviewed policy becomes effective;
    dependency compatibility decisions and merge/deployment approval remain separate.
- [ ] **Owner testing and design readiness (#152).** Supervised implementation prepared: one waiting testing slot,
  owner acceptance/deployment evidence, priority rework with comments and fresh branches, explicit design/no-design
  readiness, and a local activation gate. See `docs/runbooks/claude-owner-testing.md`.
  - [ ] Review and merge the implementation PR through normal checks.
  - [ ] Owner-supervised live board/Windows smoke test, exact labels and built-in workflow configuration verified.
  - [ ] Owner explicitly approves installed-runner activation; keep off until then. No pilot #98 run implied.
- [ ] **Required tracking issues on every PR (#132, owner October 20, 2026).** Template, trusted-base read-only
  checker and tests prepared in the implementation PR. After owner-approved merges, verify live pass/fail behavior
  and require **Tracking issue links** on `release/*`, `develop` and `main`, preserving every existing rule.
  Existing open PR authors must identify relevant issues; no retroactive unrelated links. Details:
  [rollout runbook](docs/runbooks/pr-issue-links.md). Not enforced until branch settings are verified.
- [ ] **Require the `design approved` label on design PRs (owner, October 21, 2026).** Design handoff PRs (under
  `docs/design/`) need the owner's `design approved` label before they merge. Today nothing checks it: #163 was missing
  it and only the tracking-issues check held it. Add a required check (with tests) that fails a PR changing
  `docs/design/**` without the label, re-runs when labels change, and goes in its own reviewed PR, like other policy
  changes.
- [ ] **Account deletion (A-12, v0.3.0, first item; owner decisions October 20, 2026).** A parent can delete their own
  account, so real families can leave and the owner can rerun the sign-up flows.
  - [x] Built (October 20, 2026): Settings → Delete account. The parent re-enters their password and sees what will be
    removed; deletion is permanent at once (`POST /api/me/delete`). It removes the sign-in, name and email, and
    signs out; a wrong password counts toward the sign-in lockout.
    - **With a co-parent:** the family, children and shared history stay with them, and the departing parent shows
      as **"Former parent"** (no name kept). Their pending proposals are withdrawn. The co-parent's proposals that
      no longer need anyone else are applied, as in a one-parent family. Their Unavailable time, the household
      devices they registered, their unsent invitations, and the accepted invitation that held their ema…12564 tokens truncated…ing existing
  query parameters; Settings followed by Back restores that week. Linked-week navigation replaces an earlier
  local selection. Router regressions cover both journeys.
  - [ ] After promotion, retest the actual Settings/appearance/Back and reload journey on development. This repair
    does not establish the remaining original missing-events, mobile or screen-reader acceptance criteria.
- [x] **Upcoming load states (#208).** Show loading and failed-load messages separately from an empty week;
  offer retry and hide the previous week's Upcoming items while changing weeks. Regression coverage includes
  delayed responses, failures, successful retries and unavailable family data.
  - [ ] After promotion, retest on development at phone and desktop sizes in both themes, with keyboard and a
    screen reader. Reproduce the owner's original missing-events report and record deployed commit, week,
    time zone, household setup and owner retest before acceptance; this fixes only the confirmed load-state gap.
- [ ] Corrected horizontal logo SVGs from ChatGPT (`parenthesis-logo-horizontal.svg`, `-dark.svg`). The requirements
  are in `src/frontend/src/app/shared/components/brand/logo.ts` (`TODO(brand)`).
- [ ] Commit the exact approved dashboard image as `docs/design/assets/approved-dashboard-2026-10-16.png`, or confirm
  that `3116E10A-….png` is it.
- [ ] Choose the rounded brand typeface (open in `docs/design/BRANDING.md`).
- [x] Recent Messages: decided by removing the card from Home (owner decision, November 7, 2026). Family Memories
  takes its place beside From Your Kids; messages stay one tap away in the side menu, bottom bar and Quick Add.
  - [ ] Owner check of the new Home bottom row on the dev site after the next release/0.4.0 promotion.
- [ ] Replace placeholder counts (`src/frontend/src/app/core/layout/sample-counts.ts`) with real unread and notification
  data.
- [ ] Deferred (owner OK for now): photo avatars, kids' artwork and memory photos (initials and tiles are used).
- [ ] Show/hide password toggle (eye icon) on every password field: sign-in, create account, reset password and
  change password (owner request, October 20, 2026). A real button inside the field with an accessible name that
  says what it does ("Show password" / "Hide password", `aria-pressed`), reachable by keyboard, never submits the
  form, and the password goes back to hidden after submitting. Use the shared form components; check both themes and
  320px.

- [x] **Light-mode visibility (#209, October 30, 2026).** Category-tinted calendar item edges (at least 3:1 on the
  surface), a `--color-divider` hairline token for grid, hour and card lines, and a clearer selected state. Dark mode
  is visually unchanged. Before/after captures: `docs/design/reviews/issue-209/`.
  - [ ] Owner retest on development: phone and desktop in light mode, with the original "too bright, hard to see"
    complaint in mind. If light mode still feels too bright, the deferred option is dimming the ivory canvas and
    adding card hairlines (owner chose not to include it on October 30, 2026).

## Roadmap M5–M8 (owner direction, November 13, 2026)
See [the roadmap](docs/planning/roadmap.md). Milestones renamed and created, issues moved, epics #641 (M5), #643 and
#644 (M6), #645 (M7), #648 (M8) created (`docs/roadmap-m5-m8`, November 13, 2026).
- [x] Owner: the external parent beta is **v0.7.0 (M7)**, not v1.0.0 (November 13, 2026).
- [ ] Owner: decide v1.0.0's scope and the name of milestone #5 (still titled "v1.0 — Private Beta").
- [ ] Owner: close the finished milestones **M2 — Onboarding** and **M3 — Calendar** (no open issues), if wanted.
- [ ] Owner: resolve the child-experience rule conflicts in #647 before M8 design approval.
- [ ] Owner: add Gwenny's approved reference photo, with provenance, under `docs/design/companions/` before concept
  art starts (#646).
- [ ] **M5 epic #641 remaining work** (status in [the M5 plan](docs/design/m5-design-refresh.md#8-status-december-4-2026)):
  roll the page container out to the remaining parent pages (#635), finish Child Essentials rows and badges (#636),
  Settings, Shared Records and Approvals widths (#637), shared states once ChatGPT's Figma frames are approved (#638),
  form and card patterns (#639), then the light/dark, motion and accessibility pass (#640). Home, Settings,
  Approvals, Notifications and Calendar add/edit need Figma redesigns before any visual change beyond widths and states.
- [ ] Owner: decide whether Child Essentials needs an **insurance information** section (named in the M5 brief; it
  doesn't exist today, so it would be a new feature with its own issue).
- [ ] #697 (Request #1 sign-up and profile picker designs): Owner checks the picker, PIN, pairing, Settings
  › Children/Devices and Approvals screens on the dev site in both themes; they need a signed-in family, so only
  sign-in, sign-up and /pair were screenshotted locally.
  - [ ] Retest the December 1 acceptance fixes: the alert icon on a wrong PIN, Show/Hide PIN on the PIN and
    new-PIN fields, the third profile centred on phones, the paused panel (soft surface, left-aligned actions,
    outlined Try again), and the larger desktop photos and logo.
  - [x] Owner: decide whether the desktop "Who's using Parenthesis" page keeps the language picker (Figma's
    frame omits it). Decided December 1, 2026: keep it.
- [x] Fix the Google Calendar runbook's scope tier: it now cites the November 5 console reading (non-sensitive) and
  leaves the live re-check to the owner (#643, PR #792).
- [ ] **Google integrations evidence (#643).** Record in the Calendar runbook's
  [evidence table](docs/runbooks/google-calendar-sync.md#evidence-record-643) (December 2, 2026 check; re-checked
  December 4, 2026).
  - [x] Owner, Data Access in `parenthesis-dev` (December 2, 2026): `calendar.app.created` non-sensitive,
    `photoslibrary.appendonly` sensitive, no restricted scopes.
  - [x] Owner, Audience in `parenthesis-dev` (December 2, 2026): publishing status Testing, 3 test users of 100.
  - [x] Owner, Branding in `parenthesis-dev` (December 2, 2026): not verified (not required in Testing); app name,
    logo and authorized domain set; home page, privacy policy and terms links empty.
  - [x] Owner, Branding (December 2, 2026): home page `https://dev.parenthesisfamily.com` and privacy policy
    `https://dev.parenthesisfamily.com/privacy` added for Testing.
  - [ ] Owner, Branding: before submitting for brand verification, switch the links to the production home page
    (`https://parenthesisfamily.com/`) and privacy policy (`https://parenthesisfamily.com/privacy`). Google needs a
    public home page that describes the app and links the privacy policy; signed-out visitors to `/` get the public
    landing page once #804 reaches the site (see below).
    Submit before switching to In production. Re-read Data Access and Audience in the production project if
    it isn't `parenthesis-dev`.
  - [ ] Owner, Branding: leave the terms of service link empty while `/terms` says it's a draft not in effect
    (#803, PR #807); add `https://parenthesisfamily.com/terms` only once owner and counsel finalise it.
  - [ ] Owner, Data Access: the sign-in runbook asks for `openid`, `email` and `profile` on the consent screen, and
    the December 2 screenshot listed none of them. Add them, or confirm where Google lists them, and record it in the
    evidence table (#642 sign-in asks for `openid email profile`; Calendar and Photos add `openid email`).
  - [ ] Owner: verify `parenthesisfamily.com` in Search Console (no `google-site-verification` TXT record on
    December 2 or December 4, 2026; #111).
  - [ ] Production home page and `/privacy` reachable on `parenthesisfamily.com` (no A record on December 2 or
    December 4, 2026)
    before brand verification.
  - [x] Privacy notice: name Google Photos' disconnect under "Your choices and rights" (#643 re-check PR, December 4,
    2026; notice dated December 4, 2026).
  - [ ] With synthetic Google test accounts on the development site: Calendar and Photos connect, token expiry and
    revoked access show the reconnect prompt with no silent failure; then the Photos demo video and submission.
  - [ ] Maps keys per environment restricted by API, quota and budget alert confirmed; separate OAuth clients planned
    for web, iOS and Android (#643 work list).

- [ ] **Public landing page at `/` (#804).** Built from the approved Figma frames (Public landing page, 2386:2653) with
  the silent explainer video at `/video/parenthesis-explainer-v1-720p.mp4`; `/` added to the production-only search
  allowlist. Still open:
  - [ ] Owner, development site: signed out in a normal browser tab, `/` shows the landing page in light and dark,
    English and Spanish; signed in it still goes to Home, and a shared device or child tablet still shows the picker.
  - [ ] Owner, real phones: the video starts inline and muted when the hero is on screen (iPhone Safari and Android
    Chrome), Pause and Play work, Low Power Mode or blocked autoplay leaves the poster with "Watch explainer", and
    reduced motion doesn't autoplay. The cloud check used Chromium with an emulated slow 4G connection only.
  - [ ] Owner decision: the explainer's on-screen captions are too small to read at 320 px (the video is about 256 px
    wide there); the page's "What the video shows" text alternative carries every caption. Keep this, or ask for a
    phone cut of the video with larger captions?
  - [ ] Owner decision: the Figma frames don't draw the Pause / Play control, the "What the video shows" text, or the
    failed-video message; they were added from the issue's requirements. Confirm them, or add them to Figma.
  - [ ] Production: after the first production deployment, confirm `/` and `/sitemap.xml` on
    `parenthesisfamily.com` with `PublicSearch__Enabled=true` (Search Console runbook), then Google brand verification
    (#643).
  - [ ] Owner, #643: confirm whether the OAuth review needs any Google data-use wording on the home page itself; the
    approved design keeps it in the Privacy Notice only.

## Sign in with Google (#642)
Code, tests, runbook ([google-sign-in.md](docs/runbooks/google-sign-in.md)) and security review
([google-sign-in-review-642.md](docs/privacy/google-sign-in-review-642.md)) are in the #642 PR into `release/0.5.0`.
- [ ] Owner: read and accept the security review before merge (tick it there and note it on #642).
- [ ] Owner, Google Cloud: add `{App__PublicBaseUrl}/sign-in/google` to the OAuth client's redirect URIs for the
  development site (and local), check the consent screen lists only `openid email profile` for sign-in, and add the
  test accounts as test users (runbook, "Owner setup").
- [ ] Owner, Azure: set `GoogleSignIn__ClientId` and the `GoogleSignIn__ClientSecret` secret reference on the
  development Container App (runbook step 5). Until then the button stays hidden.
- [ ] Verify with real synthetic Google test accounts on the development site: the checklist in the runbook's
  "Verification still to do" (new account, linking by password and by email, Google-only unlink, mismatched
  integration account refused and revoked, revoked access).
- [ ] Production: the same Google Cloud and Azure settings with the production base URL, after the development checks.
- [ ] Native sign-in with Google (system browser, never an embedded web view) stays with the native-app issues (M6
  epic B), and Apple sign-in stays deferred, per #642.

## Native app authentication (#644, ADR-0011)
[ADR-0011](docs/adr/0011-native-app-authentication.md) is Proposed: the owner chose native HTTP with the native cookie
store on December 14, 2026.
- [ ] Build the iPhone proof of concept (throwaway Capacitor shell, development site, synthetic families) and run the
  ADR's checks 1–8; then Google sign-in (check 9) as the second step.
- [ ] Owner: mark ADR-0011 Accepted once checks 1–7 pass, or ask for the Option 2 (token) ADR if check 3 or 6 fails.
- [x] Backend for Option 1: `/api/antiforgery` also sends the request token as the `X-XSRF-TOKEN` header (proof-of-concept
  PR, December 14, 2026).
- [ ] Backend for Option 1, still to do: Google app-return redirect (custom scheme); SignalR from the app (hub origin
  allowlist or long polling).
- [x] In the native apps, Sign out goes to sign-in (owner decision, December 14, 2026); the website keeps the home page
  (proof-of-concept PR).
- [ ] App: photos and attachments shown with `<img src>` or `<a href>` load through the web view, which doesn't have the
  native session cookie, so they won't load in the app yet. Fetch them through `HttpClient` (native HTTP) or sync
  cookies to the web view; decide in the build phase.
- [ ] Owner: confirm the bundle ID `com.parenthesisfamily.app` before it's registered with Apple (it can't be changed
  after a TestFlight upload).
- [ ] App icon and splash are Capacitor's placeholders; replace them only with approved brand exports (no logo changes).
- [x] Owner: choose how the iOS app is built and signed. Decided December 14, 2026: GitHub Actions on the `xcode-27`
  runner, run by hand (`.github/workflows/ios-build.yml`).
- [ ] Owner, TestFlight setup: Apple Developer Program, bundle ID and app record, App Store Connect API key, the
  `testflight` environment with required reviewer, secrets and `APPLE_TEAM_ID` (runbook
  `docs/runbooks/native-ios-proof-of-concept.md`).
- [x] Run the iOS build workflow's unsigned compile once: passed on GitHub's `xcode-27` runner in about 3 minutes
  (December 14, 2026, PR into `release/0.5.0`).
- [ ] Deferred (owner decision, December 14, 2026): real server-side sign-out revocation for web and app. Today sign-out
  deletes the cookie, and a copied cookie stays valid until it expires or the security stamp changes.
- [x] Fix the stale comment on `POST /api/auth/logout` (it said sign-out returns to the picker; #854 changed that;
  proof-of-concept PR).
- [ ] Check whether the deployed site sends a Content-Security-Policy; none is set in the repository.

## Website walkthrough (#817)
Spec: [website-walkthrough-817.md](docs/design/website-walkthrough-817.md). Screenshots in `docs/design/reviews/issue-817/`.
- [x] #816: the Help & Support page has the **Website walkthrough** button; Help in the account menu opens the page
  (merged into #818, December 4, 2026).
- [ ] Owner: check the tour on the development site with a new synthetic parent: first sign-in, Skip, Finish, a later
  sign-in on another device, and replay from Help, in both themes on a phone and a laptop.
- [ ] Verify in the installed PWA (iOS Safari and Android Chrome) and with VoiceOver/TalkBack; CI covers WebKit at
  phone sizes, but not an installed PWA or a real screen reader.
- [ ] Native iOS and Android apps (M6 epic B): reuse the stop list and `/api/me` `walkthrough` state as described in
  the spec.

## Offline pickup and drop-off schedule (#815)
The app is now installable (web manifest, service worker) and keeps the signed-in parent's confirmed parenting time for
the next 28 days for the offline screen. Built from existing components: there is no Figma design (owner decision,
December 4, 2026). Screenshots in the project files under `offline-schedule-815/`.
- [ ] Figma: add the offline screen (saved schedule, nothing saved, still offline) and the offline banner to the design
  system so the code can be checked against it; until then they reuse the Calendar List cards, empty state and status box.
- [ ] Owner, development site: install the app (Android Chrome "Install app", iOS Safari "Add to Home Screen") with a
  synthetic parent, open it once online, then turn on airplane mode and reopen it. Check the saved schedule, the last
  synced time, Try again, the reconnect refresh and the banner, in light and dark. Repeat in a browser tab. Playwright
  covers the browser tab in Chromium, not an installed app or iOS Safari.
- [ ] Owner, development site: sign out while online, go offline and reopen: the screen must say nothing is saved.
- [x] Reconnect: when the first check or schedule read after the connection returns fails, the offline screen and the
  saved schedule try again after 2, 5 and 15 seconds instead of waiting (release gate failure on #850, December 6, 2026).
- [ ] The release gate's reconnect step ("the app refreshes them on reconnect") still fails now and then on its first try
  (#850, #853; it passes on retry). Suspected cause: the schedule only syncs once `/api/device/profiles` has confirmed
  this browser is unregistered, and a failed device lookup right after reconnecting isn't retried. Confirm with a trace
  and fix.
- [ ] Check the app icon on the home screen and in the app switcher (Android and iOS) against the approved mark. The
  192 and 512 px exports are made the same way as the favicons (#579); there is no maskable icon, so Android chooses the
  background behind the mark.

## Calendar follow-ups

- [ ] #547: verify the desktop Calendar legend in Week, Month and List on Development at 125% browser zoom with Messages minimized and expanded.
  November 12, 2026: failed at 1024×768 (the legend reserved the open Messages width and grew to about 258px tall); it now
  clears only the minimized bar and tightens below a 760px calendar (about 106px tall). Retest after it deploys.

- [x] **Reject explicitly blank event edit titles (#273; #98).** Single and recurring edits distinguish omitted
  titles from explicitly empty/whitespace titles. Required titles are rejected without saving other fields;
  omitted/null titles keep their values and Unavailable time retains its generic label and private notes.
  The Edit form requires parenting-time titles too. Regression tests cover validation, scope atomicity,
  omitted-title updates, privacy, accessible feedback and correction without losing input.
  - [ ] Run backend build/format/integration and frontend lint/test/build in PR CI; this workspace has no .NET SDK
    or Docker. After promotion, retest mobile/desktop, both themes and screen-reader behavior before acceptance.

- [ ] #554: verify the Unavailable details pattern and private-note visibility on Development from Home and Calendar, on desktop and phone in both themes.

- [x] **Reminder delete confirmation focus (#172).** Opening confirmation focuses Keep it with the deletion
  explanation; cancelling restores Delete reminder. The pending delete action keeps focus and blocks duplicate
  requests, including error/retry. Regression tests cover the observed BODY-focus failure and error-state axe.
  - [ ] After promotion, manually retest the confirmation, cancellation, failed and successful deletion by keyboard
    and screen reader on development, phone/desktop and both themes. Independent-parent checks remain open.

- [ ] #553: verify desktop Calendar Week attendee photos, initials and overflow with synthetic profiles on Development in both themes.
  The November 11 failure at 1024×768 (no avatars or overflow count) should be fixed by #582's narrow Week rules; retest
  at 1024 after #582 deploys.

- [x] **Monthly reminder boundary coverage (#171).** Expand the January 31 integration scenario to January
  29/30/31 in both non-leap and leap years, verifying February clamping, recovery of the original monthly day,
  range splitting, four-occurrence count and local time across the spring daylight-saving boundary.
  - [ ] Run the new cases in backend CI (this workspace has no dotnet/Docker), and retain the remaining manual
    two-parent/accessibility acceptance checks. The live October 31 to November 30 reminder was verified separately.

- [x] **Task action keyboard focus (#73, #176).** Checklist saves preserve the checkbox's focus using aria-disabled
  with a duplicate-action guard. Checklist-free completion retains the same Material button across Mark done/Undo,
  including its pending state. Delete confirmation focuses Keep it and restores Delete on cancellation; a pending
  deletion retains focus and guards duplicates. Tests cover pending, successful and failed saves and duplicate actions.
  - [ ] After promotion, repeat the observed development-site Space/Enter test with keyboard and screen reader,
    both themes and phone/desktop. The original build drops focus to BODY after a task mutation; independent
    parent/household acceptance checks remain open.

- [x] **Reminder validation descriptions (#206, #173).** Associate date/time and repeat refusal messages with
  their own Material controls; give a missing time its own message and retain hidden date-format guidance when
  valid. Regression tests cover local and server refusals, focus, retry correction and all-day reminders.
  - [ ] After promotion, manually retest Add/Edit reminders on development with keyboard and a screen reader,
    in both themes and at phone/desktop sizes. This implementation does not close either issue's full acceptance.

- [x] **Silent lazy-page navigation failures (#177).** A shared accessible recovery dialog explains a failed
  page load and offers an explicit reload with an unsaved-changes warning, or Keep working. No automatic reload,
  retry loop, failed URL or technical exception is exposed. Regression tests include an existing focus trap.
  - [ ] After promotion, reproduce a missing lazy chunk in a stale development tab, verify the recovery and
    successful Edit after reload, and check phone/themes/screen-reader behavior. Asset-retention/deployment causes
    remain unconfirmed; the recovery does not establish that old chunks remain available.

- [ ] **Change several dates of repeating parenting time at once, through approval (#239 follow-up, October 23,
  2026).** Repeating parenting time is approved as one request for the whole series. Changing or cancelling it is
  one date at a time for now: each change goes to the co-parent as usual. "This and following" and "All events" are
  hidden for it, and the server refuses them (`OneDateAtATime` in `CalendarEndpoints`), because applying them at
  once would skip the co-parent. Build one approval request covering every date it changes, as for creating.
- [x] **Name the clashing date in own-overlap refusals (#259 follow-up, November 5, 2026).** The API identifies the
  first conflicting occurrence's start in the family's named time zone, including on approval revalidation under
  the existing parent lock. Add/Edit/Swap retain the server message. Private unavailable-time details remain
  excluded, and the API no longer suggests choosing another caregiver. Backend recurrence/DST/privacy/rollback
  and frontend message-preservation regressions pass.
  - [ ] After merge/promotion, retest the dated conflict feedback on Development before closing #259.

- [ ] #549: verify parent navigation order, routes, active states and badges on Development in English and Spanish.

## Backend features the dashboard is waiting on
- [ ] Calendar and parenting-time endpoints, including change requests and approvals.
- [ ] Family events (both parents attend) and parent unavailability. These are UI-only mock categories today.
- [ ] Kid shares, messages, memories, and notification/unread APIs.

## Platform hardening (from the architecture backlog)
- [ ] F-09 transactional outbox.
- [x] S-01 data-protection key ring: keys stored in PostgreSQL (`data_protection.keys`), shared by every replica and
  restart, so sign-ins, antiforgery tokens and email links survive scaling, waking from zero and deploys. Found when
  sign-up on the development site failed with "Invalid or missing antiforgery token" after a restart (October 20, 2026).
- [ ] Before production: encrypt the key ring at rest with a Key Vault key (`ProtectKeysWithAzureKeyVault`, the app's
  managed identity). Today the keys rely on database access control only, and ASP.NET Core logs a warning about it.
- [x] S-03 forwarded headers behind the proxy: `ASPNETCORE_FORWARDEDHEADERS_ENABLED=true` on each container app
  (runbook step 2), found when sign-up failed on the development site (October 20, 2026).

- [x] **Date-format accessibility (#236).** Typed reminder/task dates and repeat last-day fields retain a
  screen-reader-only format hint; regression tests verify its actual accessible-description association.
  - [ ] Retest with a screen reader and on the development site after promotion; implementation tests are not owner acceptance.

### #238 — Cancellation confirmation focus
- Implemented: single and recurring event cancellation focuses the safe Keep action with its explanation; keeping the event restores Cancel event. Repeated transitions and no-mutation/axe regressions cover both branches.
- Still required: owner live keyboard retest after deployment and remaining phone/screen-reader recurrence acceptance.

### #218 — Withdrawal confirmation focus
- Implemented: opening Withdraw focuses Keep it with the confirmation explanation; Keep it restores the withdrawal trigger. Repeated transitions, no mutation on cancellation and axe are covered.
- Still required: owner keyboard retest after deployment and the remaining mobile/screen-reader/approval matrix.

### #206 — Edit invalid-date focus
- Implemented: refused-save focus recognizes the rendered invalid date while Material and DateField synchronize aria-invalid. Regression fails without the fix; repeated all-day Edit submissions focus End date and preserve input without PATCH.
- Still required: owner retest of the picker/keyboard reproduction after deployment, plus phone scrolling and actual screen-reader checks.

### #213 — Fresh event details
- Implemented: Calendar Week/Month/List and event links load current event details before opening the shared panel. Unavailable/cancelled events show feedback and refresh; failed loads never fall back to cached actions. Older responses cannot replace a newer selection or reopen a previous week. Home already uses fresh details. Declined request details follow the same per-parent visibility as the list, including dismissal.
- Still required: owner stale-tab scenario after deployment and outstanding mobile/assistive-technology acceptance.

### #260 — Caregiver authorization
- Implemented: generic parenting-time edits/cancellations require the persisted caregiver, before notes or proposals change. UI uses the same caregiver rule; Request Swap uses a separate dates-only endpoint and remains available to the other parent. Added frontend and API regression coverage for legacy creators, both parent identities, recurring scopes and swap approval/withdrawal.
- Still required: backend CI validation and owner acceptance after promotion to the test environment; no acceptance or deployment claim.

### #210 — Family-event availability choice
- Implemented: before sending a family event, a read-only availability check offers Send anyway or Choose different dates for confirmed other-parent unavailability. Draft changes invalidate that choice; stale checks cannot submit an older draft, and failed checks preserve input without saving. Private notes never enter the warning. Joint-event API responses also include the existing non-blocking warning code.
- Still required: backend CI and owner live warning/approval retest after promotion; existing same-parent blocking and remaining acceptance evidence are retained.

### #137 — Account review cancellation focus
- Implemented: Cancel restores Delete account after rendering the closed state. Repeated-review regression retains initial consequence-warning focus, clears the form, stays in Settings and never calls deletion.
- Still required: owner cancellation keyboard retest after deployment and outstanding disposable-account lifecycle/device acceptance. No live account deletion was submitted for this repair.

### #176 — Task session recovery
- Implemented: a known antiforgery rejection gives plain feedback, focuses the error and offers a native Reload calendar navigation so session initialization runs again before an explicit retry. Stale write controls are withheld; completion/checklist/deletion are not replayed. Regression coverage verifies unchanged state, no requests/celebration and accessible recovery for all four action paths. Final-delete focus is separately in PR #288.
- Still required: owner retained-session reproduction after deployment; the original token/session cause is not established. Antiforgery validation is unchanged. Remaining phone/screen-reader acceptance stays open.

### #172 — Focus after successful deletion
- Implemented: successful calendar detail actions focus the stable Calendar heading while the removed trigger/grid reload disappear. Closing details also falls back there if its opener has gone. Week/Month/List reminder-deletion regressions verify focus after the complete refresh and retain Seen/approval behavior. This shared path also covers task deletion (#176).
- Still required: owner live deletion keyboard retest after deployment and outstanding mobile/screen-reader/Seen/privacy acceptance; #176 session recovery remains separate.

- [ ] #555: verify task and reminder child selection, recurrence, and filters on Development with three synthetic children on phone and desktop.

### #177 — Task conflict reload focus
- Implemented: loading the latest task after a version conflict focuses Title after the conflict controls disappear, alongside the existing announcement. Regression verifies current content/checklist/version, focus, and no automatic overwrite/resubmit.
- Still required: owner stale-tab keyboard retest after deployment and remaining phone/theme/actual-screen-reader acceptance.

- [ ] #551: verify the embedded Home Month, cross-month week selection, child filters and phone fallback on Development.

### #250 — Month occurrence accessible dates
- Implemented: every Month bar names its full occurrence date (or full start/end range with years), including single-day repeats and continuations. Layout and rendered-DOM regressions distinguish November 7/14 and preserve pending status; year-boundary coverage names both years.
- Still required: owner phone and actual screen-reader retest after deployment; rendered names are not a real screen-reader certification.


### #278 — Mobile release-test foundation (acceptance blocked)
- Prepared: desktop plus touch Chromium/WebKit 320/390 profiles, reuse of existing M3 journeys without width-overriding loops, new theme/reduced-motion/date/reminder/toast/text-reflow/pending-overflow scenarios, exact-SHA/profile reporting and fail-closed coverage checks.
- Verified locally: typecheck, discovery and six report-policy tests including controlled absent/failed/skipped profile negatives.
- Still required: actual green targeted/full browser runs and a detectable browser regression, Edit/Swap and clearing/DST matrix completion, calibrated geometry/text behavior, then review/rollout under the existing release-only gate. Local Docker is absent and Playwright browser download produced invalid archives. No mobile product acceptance or real-device claim.

### #66 — Production artifact security evidence
- Implemented: production Deploy verifies immutable image provenance/source-tree equivalence and latest exact-candidate main Sonar analysis plus Release security gate before Azure access. Hotfixes and manual released-version redeploys use the same fail-closed checks; development stays independent. Added synthetic guard regressions and agent release instructions.
- Still required: reviewed rollout through normal releases, live main required-check/no-bypass ruleset evidence, exact-candidate Sonar/API and GHCR evidence for normal/hotfix/manual redeploy paths, and owner environment approval verification. No settings, production deployment or Sonar findings were changed; #65 is not accepted as resolved by these tests.

### #86 — Application Insights monitoring and alerts (code done, not live)
API telemetry and `infra/monitoring/main.bicep` (two availability tests, frontend/database/error-rate alerts, email
action group) are in the PR into `release/0.3.0` (November 5, 2026). Nothing was deployed or changed in Azure. Steps
and checks: `docs/runbooks/application-insights-monitoring.md`.
- [ ] **Owner decision:** change the $0/month monitoring rule (uptime runbook, October 28, 2026) or keep alerts on
  UptimeRobot only. Check current Azure Monitor prices first; the runbook's estimate (about $3.50/month per
  environment, plus extra compute from keeping the app awake) comes from third-party price copies.
- [ ] **Owner:** after release to development, add the `appinsights` secret reference and the
  `APPLICATIONINSIGHTS_CONNECTION_STRING` setting to `ca-parenthesis-dev` (runbook step 1).
- [ ] Live check: a request's `trace-id` shows up in `requests` with its PostgreSQL dependency, and a `?probe=` query
  string is absent.
- [ ] Live check: ingestion stays under the 0.5 GB/day cap over a week.
- [ ] **Owner, if approved:** deploy `infra/monitoring/main.bicep` to development (`what-if` first, runbook step 2).
- [ ] Live check: action-group test email arrives; frontend, database and error-rate alerts each send an alert and a
  "Resolved" email (runbook verification table).
- [ ] Production: the same steps with `ENV=prod` before or with the first production deployment.
- [ ] Bicep has only been built and linted in CI; it has never been run against Azure (`what-if` is the first test).
- [ ] Before telemetry is on in production: add Application Insights to the public Privacy Notice (what is sent,
  Microsoft as provider, retention). Raised in the release PR #445 review.

### #160 — Development Application Insights verification (not passed)
- Inspected active revision/image, telemetry variable names, Application Insights and linked workspace usage/cap/retention. Sent three anonymous synthetic GETs (200/200/401) with trace IDs. Detailed sanitized evidence is in `docs/runbooks/application-insights-verification-2026-10-25.md`.
- No exporter/configuration was found at the deployed commit; Application Insights showed zero seven-day requests while the workspace had container logs. Correlated API/dependency/failure ingestion and privacy were not established. Logs UI failed to render for direct verification.
- Current 0.06 GB rolling ingestion, $0.17 estimate, trial-credit $0 display and 0.5 GB/day cap do not establish zero incremental charges or shared billing-account headroom. Cost verification remains pending; no Azure settings, paid features or deployment changed. Missing instrumentation belongs to a separately approved slice of #86, followed by correlated and settled-billing verification.


### #279 — Visible text in accessible control names and rendered acceptance
- Repaired the three label-content-name mismatches detected by rendered scans: account name, pending Month “Proposed” status, and the Material picker period button. The picker wrapper retains Material's header, styles, navigation, live description and focus, and adds its current visible period after rendering.
- Added focused account/Month/header-navigation regressions. Preserve the visible word boundary between Month status and title. Picker keyboard tests use Material's roving active-date navigation instead of focusing an untabbable date cell.
- Prepared whole-page axe scans with contrast enabled and no exclusions across both themes and existing desktop/touch profiles, plus keyboard/date reason/focus/deletion assertions and sanitized exact-SHA state attachments. Full release summaries reject missing, stale, empty or violating scans; existing component tests and release-only browser policy remain.
- Verified locally: TypeScript typecheck, discovery (179 profile executions), seven report-policy tests, and Chromium controlled unlabeled-input failure followed by passing restoration. On application base `5269d52`, desktop execution reached all 54 scan states across both themes; keyboard/detail/date/deletion assertions passed, but all four journeys exposed the real label-content-name mismatches. Targeted desktop light-theme scan/focus journeys and the controlled scanner scenario then passed (3/3) against the repaired image. No full profile/theme or application-wide pass claimed.
- The earlier serial frontend run passed 573/573; a later run had one 5-second timeout and 572 passes. A focused retest and full profile/theme matrix remain outstanding. Error/toast in-place focus, remaining continued/repeated Month behavioral checks, real screen-reader evidence in #281, and manual review of axe incomplete results are also outstanding.
- Still required: validate picker view transitions and the wrapper's dependency on Material's period-button selector on dependency upgrades, then obtain owner acceptance after promotion. No scan exclusion or waiver.

- Follow-up #279: the repaired accessibility matrix passes 25/25 executions and all 270 required scans on candidate `bf0aa3f`, after the fast-selection close fix, 24px overflow minimum and deterministic whole-document scroll protocol. [Exact evidence and limits](docs/runbooks/calendar-accessibility-evidence-2026-10-25.md) retain the prior 13/12 failure result, 343 incomplete rule results and full-release/manual/screen-reader gaps. Final-head CI remains separate; later mock cleanup and absent-animation-API guard are not relabelled as the browser-tested SHA.

### #281 — Real screen-reader environment prerequisite
- [ ] #364 full website PR check: validate all five tests on the hosted Windows merge candidate using private
  PostgreSQL 17.11/Mailpit and loopback HTTPS. Verify `NVDA accessibility gate` reports the actual result and
  retain full speech/source/version evidence. Owner configures and verifies the required check on `release/*`;
  [runbook](docs/runbooks/nvda-website-ci.md). No protection change or hosted full-suite pass is implied by code.
- [ ] #364: Validate the separate optional `NVDA runner probe` on GitHub-hosted Windows using the
  existing smoke test. Record setup/tool versions, actual speech artifacts, repeated passes and a
  controlled-negative/restored pass before building full-app CI or proposing a required check.
  Existing release gates and branch protections remain unchanged; local NVDA results are not CI evidence.
- [x] Frontend timeout follow-up: cap Angular/Vitest workers at two (one on hosts with at most two
  available cores), preserving the default five-second deadline, isolation and every test/axe assertion.
  On this 12-core Windows host, the unchanged runner passed 678/678 once but timed out in a different
  test on repeat (677/678), consistent with worker contention rather than five deterministic defects.
  With the cap, two full runs passed 678/678 across 49 files (39.16s and 46.38s); frontend lint passed.
- Owner Windows run on `86f6f87`: navigation and event-dialog NVDA journeys passed (2/4 app tests).
  Activity save speech was captured but the assertion incorrectly required a quote; forms stopped on an
  incorrect aria-invalid assumption for an empty required Material input.
- Owner Windows rerun on `9b736e1` (October 29, 2026, 6:38 AM Central): corrected calendar-save and forms
  journeys passed, 2/2 in 4.0 minutes, including the saved-event check. All four app journeys now have passing
  NVDA results across two runs; this is not a single full-suite run on one revision.
- [x] Owner reported all five Guidepup tests passed together on Windows/NVDA on October 29, 2026,
  after restoring the assertion (checkout `387a415`; local last-run status also passed). Covers the smoke,
  navigation, forms, calendar saving and event dialog. This is owner-run evidence, not an agent NVDA execution.
- [x] Controlled negative on the same test code: substituted the expected Notifications speech with
  `NEGATIVE CONTROL LABEL MUST BE ABSENT`; the speech assertion failed with the actual captured
  `Notifications, menu button, collapsed, sub Menu`. Original file restored automatically; full suite then passed.
- [ ] Archive sanitized full-run and negative-control attachments with OS/browser/NVDA/Guidepup versions;
  repeat for stability. macOS VoiceOver, mobile readers and wider Calendar/approval coverage remain unverified.
  Required release gate unchanged; no merge, deployment or cross-platform acceptance is implied.
- Historical agent-session speech-capture failure is superseded by the owner's passing Windows smoke and app runs
  above. macOS/VoiceOver remains unavailable; evidence archival and repeated stability runs remain open.
- See [prerequisite report](docs/runbooks/screen-reader-prerequisites.md) for actual versions, failed control evidence, controlled runner requirements, coverage map and residual mobile checks. No application transcript, CI runner or system permission change is claimed.

### #443 — Desktop macOS VoiceOver with Guidepup
- [x] VoiceOver project, nine journeys (smoke, navigation, forms, calendar save, event dialog, two date journeys,
  reminder details, task progress), macOS candidate script and [runbook](docs/runbooks/voiceover-macos.md).
- [x] Owner-Mac run at 523a9ab (macOS 13.7.8, Chrome 157, Guidepup 0.38.0 / Playwright 0.21.0): 9 of 9 passed,
  verified by `verify-nvda-results.mjs … VoiceOver`. Per-test speech transcripts weren't kept for that run (the next
  run cleared the results folder); keep them from the second run.
- [x] Controlled negative: navigation expecting "zebra quokka" failed at the speech assertion with VoiceOver's actual
  speech ("Settings … current page link …"); restored.
- [x] Second full run at 7f13a43: 8 of 9 passed. Smoke failed once because Guidepup's log kept only VoiceOver's hint
  after `nextHeading`; fixed in c499266 with the bounded heading search. Results kept on the owner's Mac
  (`~/voiceover-evidence/run2-7f13a43`).
- [ ] One more full 9 of 9 run on the final PR commit, if the owner wants a clean repeat (about 40 minutes).
- [ ] App: VoiceOver on macOS 13 sometimes doesn't announce the "… is on the calendar" toast after an activity save
  (focus moves to main and the week heading changes at the same moment). The VoiceOver test reads it with the cursor
  when that happens, marked in its transcript. Announced directly in 2 of 3 Calendar runs; the reminder save's toast
  needed the cursor read in run 2. Tracked in #650 (owner chose a separate issue, November 13, 2026); when fixed, make
  `toastHeardOrRead` a hard assertion.
- [ ] Optional later: a manual-only hosted macOS job, only with the owner's approval of its Actions-minute cost.

### #278/#279 — Coverage follow-up (October 26, 2026)
- Verified historical release PR #315 browser run 40316038202: 179 passing executions on merge candidate `92be9b9e962751f6e6fa3c273d6cb62836eae46e`; original no-run blocker notes above are historical.
- Added touch Edit/Swap invalid/corrected/cancel checks, Home/Calendar slot moving/clearing, Chicago spring/fall persisted edit boundaries and controlled overflow detection/restoration. Removed the remaining #259 viewport override.
- Added rendered save-error/retry/toast and repeated Month occurrence date/focus coverage. Required accessibility scan states now include these paths; report policy rejects mobile scans recorded at desktop width.
- [x] Execute these new scenarios against their exact release merge candidate in all five profiles; the older green run does not verify new code. Done: #362's gate run 40868443190, 259/259 on `9052a9b` (desktop 71; each mobile profile 47, including 9 recovery and 4 acceptance scenarios).
- [x] Ambiguous/nonexistent-time browser coverage (#278, October 29): typed Chicago fall-back 1:30 AM saves the first occurrence and spring-forward 2:30 AM saves 3:30 AM, on every profile.
- [ ] Complete remaining manual/incomplete axe review (#279); retain real screen-reader/physical-device limits. No issue closure, merge or deployment.
- [x] Controlled product negatives (#278, October 29, local Chromium 320/390): a 600px toast and a nonexistent time moved to 1:30 AM failed exactly the 6 expected executions; restored code passed 171/171 locally (desktop and both Chromium phone widths). WebKit couldn't be downloaded in the agent sandbox; the CI-level red-gate check stays under #341 below. See the runbook.
- Added past/today stale-link recovery, repeated December/January occurrence names and both continued Month segments; these additions also await actual browser execution.

### #279 — Approvals states and published violations (October 29, 2026)
- Added the required `approvals-decline` scan state (open decline form, cancelled without deciding, verified by API),
  Approvals pending/declined labels, and Week/List assertions that pending/declined proposals are never named Confirmed.
- Release summary now lists each violation's rule ID, state, profile, SHA and sanitized selectors, including failed
  executions; any violation blocks. New report-policy test added. Runbook (`docs/runbooks/`) was out of scope for
  this run, so `tests/e2e/README.md` records the additions.
- [x] Run `npm run typecheck` and `node --test scripts/summary-policy.test.mjs` in `tests/e2e/` (October 29, after
  merging `release/0.3.0`): typecheck clean, report policy 9/9.
- [x] Local browser run (October 29): `accessibility.spec.ts` 33/33 on `chromium`, `mobile-chromium-320` and
  `mobile-chromium-390`; `approvals` and `approvals-decline` scanned in both themes on each, with 0 violations.
- [ ] Execute the new states in all five profiles and both themes on the exact release candidate (WebKit runs in CI only;
  the agent sandbox can't download it).
- [ ] Copy the README additions into the runbook's rendered-accessibility section and coverage map.
- [x] **Approvals focus loss fixed (#369)** (October 29): keyboard Cancel on the Decline form dropped focus to `<body>`, and
  Approve/Decline/Withdraw removed the focused button. Cancel now returns focus to that item's Decline button; a
  decision moves focus to the Waiting heading (the toast still never takes focus). Unit tests (4, failing on the old
  code) and a release-gate assertion after Cancel; accessibility spec 33/33 locally on Chromium desktop/320/390.

- [ ] **Event illustration themes #74:** all eleven motif directions approved, including the nine-theme light/dark board; default-On device-local per-account toggle, deterministic title matching and reusable artwork integration implemented in candidate; rendered visual/accessibility review and cross-device preference synchronization remain. 638 frontend tests, lint and production build pass. Follow-on implementation assigned to ChatGPT. See `docs/design/handoffs/EVENT_THEMES_74.md`.

- [ ] **Calendar header polish (#372, October 29).** Material buttons with an icon centre it with the label (Add,
  Request swap, Add item); the Switch profile pill left the top bar (account menu and Settings → Devices keep it);
  both bottom navigations sit above page content (z-index 10), so Month bars scroll under them. The new
  `calendar-header.spec.ts` failed on the old build ("+" 4.5px off "Add"; a tap on the navigation hit the Month bar)
  and passes 12/12; full suite 183/183 locally on Chromium desktop/320/390; 703 unit tests.
  - [x] WebKit profiles in the release gate (#374's gate passed in all five profiles).
  - [ ] Owner: check the Calendar header and Month view on the iPhone and desktop in both themes.
- [ ] **Popups clear the bottom navigation (#327, October 29).** Shared rule for every CDK connected popup: the
  navigation (safe-area inset included) is the screen's bottom edge, positions aren't locked so popups flip upward
  after resize/rotation, and the transparent backdrop stops at the navigation so one tap closes the popup and
  navigates. Modal dialogs unchanged. Guidance in `docs/design-system.md`. Unit tests 4/4; new
  `popups-clear-navigation.spec.ts` failed on the old build (picker bottom 584px vs navigation top 544px; navigation
  tap swallowed) and passes 12/12; full suite 183/183 locally on Chromium desktop/320/390.
  - [x] WebKit profiles in the release gate (#371's gate passed in all five profiles).
  - [ ] Owner: on a real iPhone (safe-area inset, Safari bars), open a date picker low on Add activity: it sits above
    the navigation, every date is tappable, and one tap on the navigation navigates.

- [ ] **PR milestones from tracking issues (#140), report-only.** `pr-milestones.yml` reports the milestone a PR
  inherits, and warns on conflicting issues, a different PR milestone, or a milestone from another release; rollups
  are only summarised. It never blocks or writes. 19 script tests. See `docs/runbooks/pr-issue-links.md#pr-milestones-140`.
  - [ ] Owner: get the workflow onto `main` (normal release sequence), then check reports on real PRs and record runs in #140.
  - [ ] Owner decision later: automatic assignment (apply mode + write permissions), then optionally a required check.
  - [ ] actionlint couldn't be downloaded in the agent sandbox; CI's workflow checks cover the YAML.

- [ ] **PR risk report (#141), report-only.** Phase 1 inventory and gaps in `docs/runbooks/pr-risk-audit.md`;
  `pr-risk.yml` classifies changed files (never labels) into security-review, database-change (destructive flagged),
  breaking-change and high-risk. 14 script tests; probed on real history (#370/#374 none, #345 security/breaking/high).
  - [ ] Owner: once on `main`, check reports on representative PRs and record false positives and misses in #141.
  - [ ] Owner decisions later: write the four labels (needs pull-requests: write); phase 3 enforcement via ruleset.
  - [ ] Owner: set the **Copilot release review** ruleset back to Disabled (still Active after #362 merged).

- [ ] **Sonar analyses develop (#373, option A, owner decision October 29).** `sonar.yml` scans pushes to `develop`
  and PRs into it; PRs into and pushes to `main` reuse `develop`'s latest analysis only when the git trees are
  identical (otherwise the gate fails), and recheck it didn't change mid-run. Sonar Sunday reports `develop`.
  Production evidence rule unchanged. 43 gate tests (7 new), 80 with production-security.
  - [ ] Owner: confirm SonarQube Cloud's main branch now reads `develop` (Administration → Branches and Pull Requests).
  - [ ] Verify on real runs: the first push to `develop` scans; the next `develop` → `main` PR shows the reuse step.
  - [ ] Owner decision: a hotfix path (hotfix PRs straight into `main` are now blocked by the gate until the fix is on `develop`).
  - [ ] Relate fresh `develop` findings to #65, #56 and #294; don't close those just because a scan ran.

- [ ] **M4 messaging (#125), slice 1 backend.** Messaging module (one conversation per family, immutable messages,
  idempotent sends, forward-only read positions, typing) and the first SignalR hub, `/hubs/chat` (listen-only, parent
  membership and same-site checks). ADR-0008 is Proposed. 10 integration tests; full suite 410/410.
  - [x] Frontend slice 1: chat page, unread dot, "New messages" divider, Read receipt, typing, Not sent/Retry
    (Home's Recent Messages and Quick Add Message now open it too).
  - [x] Owner decision: dictation relies on the phone keyboard's own microphone (no in-app mic button, which would
    send audio to a browser speech service); the mockups' mic is replaced by Send.
  - [x] Verify the phone layouts on WebKit (CI's `mobile-webkit-*` profiles passed on PR #449).
  - [x] Owner decisions (2026-11-06): keep a deleted parent's messages for the co-parent; nav label stays
    **Messages**; ADR-0008 accepted.
  - [x] Slice 2 of `docs/design/m4-chat.md`: calendar event cards (search by title or date, draft preview, cards read
    with each parent's calendar rules, unavailable events) and the compact desktop chat (Minimize, Expand, Close).
  - [x] Owner decision: the compact chat opens from Minimize on the full Messages page; no separate launcher for now
    (revisit after trying it on develop).
  - [x] Slice 3 of `docs/design/m4-chat.md`: PDF transcripts (preview, Save, Download, saved list; ADR-0008
    decision 10).
  - [ ] #125/#548: Confirm the profile-name policy for parents whose existing profile name is a nickname, and
    review tagged PDF and screen-reader support. The account currently stores only the profile name.
  - [ ] #125/#548: Verify exact text extraction for multi-codepoint emoji. Noto Emoji renders these sequences in
    the PDF, but some extract as a base or private-use glyph. Extend font coverage for additional writing systems.
  - [ ] Verify on develop: the live connection works through Azure's ingress (WebSockets, same-site check).
    November 11, 2026: it failed because the app ran two replicas with no backplane (negotiate on one, connect on the
    other: `404 No Connection with that ID`). The deploy workflow now sets `--max-replicas 1`; after the next deploy,
    retest two-parent send/read, live read receipts and reconnect.
  - [ ] Add a SignalR backplane (for example Azure SignalR) before the app ever needs more than one replica.

## Earlier Playwright feedback (#341)
- [ ] Move the Playwright release gate to Ubuntu 26.04. `ubuntu-latest` switched on 2026-11-06, and there WebKit saved
  "Download all" ZIPs with underscores and axe reported colour contrast in the swap date picker. The gate is pinned to
  `ubuntu-24.04` until those are understood (real issue or WebKit difference) and fixed.
- [ ] Owner: require **Release E2E gate** on `release/*` and retain up-to-date checks and the existing develop gate.
- [ ] Verify the updated workflow on a work PR into the active release: controlled browser failure produces a red gate, then restored full desktop/mobile matrix passes; retain run links in #341.

- [ ] Verify Home Quick Add saves and cancellation from all four shortcuts on the development site (#515).

### #546 — Desktop Home greeting overlap
- [ ] After promotion, verify the greeting and calendar toolbar on Development with the original browser and 125% browser zoom.

### #552 — Seven-day mobile Calendar Week grid
- [ ] Retest on Development with physical iPhone Safari and Android Chrome in both themes, including touch scrolling, dense overlap, event details and bottom navigation.

## UX test follow-ups (November 11, 2026)
Items left from the November 11 and 12 test passes on Project #2 (details in each issue's comment).
- [x] #125 Parent messaging, #128 Child Essentials update indicators and #178 Notifications: two-parent checks passed
  on November 12, 2026 (live updates fixed by running one replica, #583); moved to Awaiting Deployment.
- [ ] #534 Spanish: see "Remaining Spanish text (#534)" below.
- [ ] #513 Favicon: check the tab icon in Safari on the sign-in page and an authenticated route.
- [ ] #552 Mobile Week grid: physical-device retest above (overlapping timed events passed in emulation on
  November 12).
- [ ] #523 Greeting icons and #517 proposal rows: see the Big projects items above.
- [ ] #544 Dependabot tracking: the `workflow_run` workflow only runs from `main`, so it can't work until v0.4.0
  reaches `main`. Then confirm on the next Dependabot batch that each PR gets exactly one tracking issue and a valid
  reference.
- [x] #497 Shared Records PDF: the only embedded image is the approved Parenthesis icon in the header; attachments are
  never read (code check, November 13, 2026). The owner accepted #497 on November 13, 2026.
- [ ] #497 Shared Records PDF: legal and privacy review of the export wording and provenance before the private beta
  (deferred by the owner, November 13, 2026). Until then the PDF claims nothing beyond "a Parenthesis export of
  parent-reported records".
- [x] Owner design decisions: #548 chat transcript PDF layout and #566 Shared Records PDF layout approved (November 12, 2026).
- [x] Owner design decision: #477 shared funds design accepted (November 13, 2026).
- [ ] Remove the synthetic "UX TEST 555/504/500/499" task, provider, caregiver and emergency contact from the
  Development family when they're no longer useful.

## Child Essentials Spanish follow-up (#577)

- [ ] Complete CI build/full frontend and backend validation, including the new allergy PDF localization/tenant tests.
- [ ] Verify Spanish section layouts on phone/desktop in light/dark, keyboard/screen-reader labels, Development language persistence/reload, and rendered allergy PDFs. See `docs/testing/child-essentials-spanish-577.md` for the audited inventory and local evidence.

## Mobile calendar attendee photos (#581)

- [ ] Verify authorized parent/child photos in Home Week/List and Calendar Week/List on Development, both themes and phone widths, including missing/failed images and narrow-slot overflow. Automated regression coverage is included; physical-device verification is not yet executed.

## Safari favicon fallbacks (#579)

- [ ] After deploying the favicon fallback assets, verify the tab icon in Safari 16.6 on macOS 13, an SVG-capable browser, and Apple bookmarks/touch icons. Check image responses before clearing a stale favicon cache. Local exports and automated asset checks do not certify Safari acceptance.

## Remaining Spanish text (#534)

The November 12 test found English on Settings (profile photo hints, Google Photos export status), chat event cards
(dates, "All day", "Declined") and Memories (dates, "You", deletion chips). `fix/534-remaining-spanish` translates those
and the Memories photo helpers (deletion dates, upload refusals, file problems).
- [x] Retested on Development in Spanish (November 13, 2026): Settings, Calendar, Child Essentials, Shared records labels
  and Memories passed; Approvals, Home's memory date and month-first dates failed.
- [x] Approvals statuses and "Propuesto por ti", request summaries rebuilt in Spanish around the family's titles (Approvals
  and Home), Home's memory date, and day-first dates for Spanish (`fix/534-approvals-dates`, November 13, 2026).
- [x] Home's status chips ("Proposed", "Confirmed", "Rejected", "Change pending") follow the language; found while
  testing #517 on November 13, 2026 (`fix/534-status-chip`).
- [x] Retested in Spanish on Development after #629 (November 13, 2026): Approvals history (including a weekly
  request), status chips, Home's memory date, chat message times and Shared records dates passed. Nothing was
  pending, so Approvals' pending list and Home's pending reviews weren't seen with data.
- [x] Home's greeting opens with "¡" in Spanish (`fix/534-spanish-greeting`, found in that retest).
- [ ] Retest Approvals' pending list and Home's pending reviews in Spanish with a real pending request.
- [x] Repeating-request summaries no longer get cut short: the server shortens a long title instead of the repeat and
  dates, so the app rebuilds every new summary in Spanish (`feat/534-recurring-summary-language`, December 1, 2026).
  No approval email carries the summary (approvals are in-app only), so there's no email text to translate. Requests
  saved before this fix keep their cut-short English summary.
- [ ] Owner retest in Español on Development: a repeating Calendar request with a title of about 120 characters shows
  in Spanish in Approvals and Home's pending reviews (title as typed, shortened with "…").
- [ ] Later, optional: store structured request details instead of an English sentence, so no server text needs
  rebuilding at all.
- [x] Sweep the remaining hard-coded English built in code (`fix/534-english-sweep`): privacy notice storage list
  and contents, Google Photos export lines and progress, Memories download/final-week/export notes, calendar Month bar
  labels, date-rule and title validation, unavailable-time conflicts, proposed-change dates, approvals, Home
  "unavailable" titles, kids gallery expiry, onboarding, delete-account, and the Add event repeat preview.
- [ ] Still English by design or for later: child-account screens (`features/kid/*`, out of #534's scope), the
  default "Time with {name}" parenting-time title (stored event data, seen by both parents), the development-only
  sample dashboard data, and server messages missing from `core/api/problem.ts`'s Spanish map.
- [ ] Check system emails in Spanish.

## Medication reference (#127)

- [x] Backend (revisions, one-time confirmation, permanent delete, PDF), Medical screen section, Privacy Notice and
  inventory, breach runbook (branch `feat/127-medication-reference`, November 12, 2026).
- [x] CI: first run of `MedicationTests` and the child-session check in `ChildAccessTests` (ran locally with Docker,
  November 17, 2026, #659).
- [ ] After deploy, test on Development with synthetic data and two parents: first-save confirmation, add, edit,
  discontinue, resume, delete permanently (history and the other parent's banner show no details), concurrent edits,
  PDF for one child, all children and current only, in English and Spanish, phone and desktop, both themes,
  keyboard, screen reader and reduced motion. A kid tablet must never show medication.
- [x] A Playwright spec for the Medical screen's medication flow (`m5-design-refresh/medical-redesign.spec.ts`, #659).
- [ ] Lawyer review before production (see the Privacy audit item above).

## Shared Records submit indicator (#496)

- [ ] After deploy, retest on Development with writes delayed or blocked: Report contribution, Shared fund request and Child support record each show the branded indicator just above Submit, in view at 1280×800 and phone width, both themes, keyboard and reduced motion.

## Custom routines (#498)

- [x] Routines list only what parents add; Add routine saves one routine to one or more children in one save, to
  Shared or the parent's own list; edit keeps history, conflicts, the household agreement rules and update notices
  (by routine id). Bedtime and Naps values stay in storage, out of the list (branch `feat/498-custom-routines`,
  November 12, 2026).
- [x] CI: `RoutinesTests`, the updated routines tests and the `AddRoutineEntries` migration passed (#606), and the
  release deployed to Development (November 13, 2026).
- [x] One-parent check on Development (November 13, 2026): earlier bedtime value hidden, blank add form with no child
  selected, one routine for one child and one for both in one save, edit and history, My routines kept out of Shared,
  phone width and both themes.
- [x] Keyboard focus stays in place when the add and edit forms open and close (`fix/498-routine-focus`, November 13,
  2026): the first field on open, the Add routine or Edit button on close.
- [x] Second-parent check on Development, in Spanish (November 13, 2026): update notices and dots, editing Shared
  with history, the other parent's routines read-only, use in both homes and stop sharing. It found focus falling to
  the page after those two buttons, which also didn't say whose routines they act on.
- [x] Use in both homes and stop sharing keep focus (on the button that replaces them, or the selected tab), announce
  the change, and name whose routines they act on (`fix/498-household-focus`, November 13, 2026).
- [ ] After both focus fixes deploy: retest focus on Development and do a screen reader pass.
- [ ] An older history entry from before custom routines (a Bedtime/Naps edit) reads "No routines yet" both before
  and after; decide whether history should skip entries with no visible change.
- [ ] Removing a routine isn't in #498; decide whether parents need it before the private beta.

## Figma design-system alignment (November 15, 2026)
Proposal and owner decisions in the "Align design tokens with Figma" thread; tokens follow Figma file
"Parenthesis - Design System" (pages 01 Typography, 02 Color Palette, 03 Themes).
- [x] Bundle Inter and Nunito Sans, add `--type-*` tokens and `.text-*` classes, filled buttons to Figma
  Button/Primary (56px, 12px corners, solid hover/pressed/disabled fills, text-colour focus ring 2px outside)
  (`feat/figma-typography-tokens`, November 15, 2026).
- [ ] Owner check on the development site: 56px filled buttons in tight spots (dialogs, calendar panels, chat),
  both themes, 320px.
- [ ] Hand ChatGPT the list of code-only tokens to add in Figma (`figma-variables-for-chatgpt.md` in the project
  files), plus the two Button/Primary fixes (focus ring outside, light disabled label #4A5F55).
- [ ] Outlined, text and icon Material buttons still show keyboard focus only as Material's faint state layer (no
  outline). Give them the same focus ring once Figma defines those buttons.
- [ ] Move the one-off font sizes in component styles (13px, 15px, 17px and others) onto the Figma text styles,
  screen by screen as the Figma page designs arrive.
- [ ] Some pages use Georgia serif headings (From Your Kids, Child Essentials, Family Memories) and the text
  wordmark uses the system font; neither is in Figma yet. Confirm with the owner when those designs land (the
  wordmark stays as it is: the brand is locked).
