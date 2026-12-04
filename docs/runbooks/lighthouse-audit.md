# Lighthouse audits

The [Lighthouse audit workflow](../../.github/workflows/lighthouse-audit.yml) runs at 8 a.m. America/Chicago on
Monday, Wednesday and Friday. GitHub's timezone-aware schedule uses 14:00 UTC in standard time and 13:00 UTC
in daylight time. Scheduled runs use the default branch after the workflow is promoted there.

## Run an audit

- **Development.** In Actions, run **Lighthouse audit** with mode **development**. This targets
  `https://dev.parenthesisfamily.com`. Sign-in and Privacy are audited signed out. Calendar runs only when
  the repository has both `LIGHTHOUSE_SYNTHETIC_EMAIL` and `LIGHTHOUSE_SYNTHETIC_PASSWORD` configured.
  Use a dedicated, confirmed parent in an isolated synthetic family. Keep the account and its data free of
  real children and families. Do not reuse a personal account.
- **Release candidate.** Select the candidate branch or tag as the workflow ref and choose **candidate**.
  Record its full SHA and rerun after any candidate change. The workflow builds the production application
  image on the runner and seeds an isolated synthetic parent with the existing release E2E fixtures. The job
  uses local Postgres, Mailpit and Azurite. It does not deploy. The resulting SHA identifies the checked-out
  tree. Compare candidate runs with other candidate runs because loopback and Development have different
  network and service conditions.
- **Discord delivery.** Choose **notification-test** for a clearly marked synthetic report. Verify the
  message and artifact link in Discord. The workflow uses `DISCORD_WEBHOOK_URL`. A failed or missing
  webhook fails the delivery step separately and leaves the audit and artifact steps visible.
  The same delivery path handles successfully collected audits and collection failures.

For a local Development run, use Node 24 and Chrome, ensure Chrome is discoverable via `CHROME_PATH`, and
run `node .github/scripts/lighthouse-audit.mjs` from the repository root. Set fixture credentials in the
process environment only if the dedicated synthetic account is available. The script invokes Lighthouse CI
0.16.1 and writes `lighthouse-sanitized/audit.json`. Candidate mode can also audit an already booted
local release E2E instance at `https://localhost:8443` using `LIGHTHOUSE_MODE=candidate`,
`LIGHTHOUSE_REVISION` set to the full built SHA, and synthetic credentials in the process environment.

## Baseline and triage

Each device and route is measured three times. The report includes median and range for category scores,
LCP, TBT, layout shift, total transfer and script/image transfer, with up to three Lighthouse opportunities
per case. Authenticated paths retain browser storage to preserve login and should be compared with other
authenticated runs on that route. Lighthouse is a lab measurement. Script transfer is compressed network
transfer rather than build output size. For bundle investigations, use the frontend's production build
statistics. Compare images with Lighthouse image opportunity estimates and verify actual layout shifts on
mobile during triage.

Save a verified, sanitized reference as `lighthouse-baseline.json` next to this runbook after recording
the tested revision and environment. Comparisons require matching environment, platform, route, profile,
Chrome and Lighthouse versions. Development uses the latest successful push deployment to the approved host when it completed before the
audit and the recorded source SHA matches the successful Deploy run. If that evidence is missing, changes
during collection, or describes a manual redeploy, the report shows an unverified revision.
Candidate and Development baselines are separate. Record findings as separate issues with the route,
profile, median and spread, measured impact, tested revision and Actions link. Use multiple representative
runs before proposing budgets. The workflow has no blocking score thresholds and adds no required PR check.

### Initial Development baseline

Measured November 30, 2026, on Windows x64 with Chrome 157 and Lighthouse 13.6.0. The
[Development deploy run](https://github.com/esaldivar/parenthesis/actions/runs/46290438052) records source
`bc84ca2f06dc9a2f1e21226f37a219a637bb0eda`. [Sanitized samples](lighthouse-baseline.json) contain the
medians and ranges. This Windows baseline documents initial behavior. Establish an Ubuntu Actions
baseline before using workflow deltas or proposing pass/fail thresholds.

| Profile and route | Performance / accessibility / best practices / SEO | LCP median (range) | Script transfer median |
| --- | --- | --- | --- |
| Mobile Sign in | 96 / 100 / 96 / 100 | 2.03 s (0.84–2.08 s) | 252 kB |
| Mobile Privacy | 97 / 100 / 96 / 100 | 1.80 s (1.78–1.82 s) | 213 kB |
| Desktop Sign in | 100 / 100 / 96 / 100 | 0.21 s (0.21–0.21 s) | 252 kB |
| Desktop Privacy | 100 / 100 / 96 / 100 | 0.21 s (0.21–0.21 s) | 213 kB |

All public samples had zero observed layout shift. Lighthouse recorded zero image transfer on mobile
and about 11 kB per desktop route. Mobile unused JavaScript was the main reported performance
opportunity and is tracked in [#763](https://github.com/esaldivar/parenthesis/issues/763).
The [synthetic Discord run](https://github.com/esaldivar/parenthesis/actions/runs/46635772293) completed
its send step. Authenticated measurements are still pending.

### Public-page bundle investigation (#763)

At release revision `5498a2b`, a production build with Node 24.15.0 reported **726.69 kB raw** and
**181.73 kB estimated transfer** for the initial CSS and JavaScript together. The initial bundle exceeded
the existing 500 kB warning by 226.69 kB. The dashboard calendar stylesheet also exceeded its independent
10 kB warning by 1.07 kB. These are build measurements. The earlier Lighthouse script transfer uses
browser requests, includes route chunks, and was measured on a different revision.

From `src/frontend`, run `npm ci --ignore-scripts`, then `npm run build -- --stats-json`.
In `dist/parenthesis/browser-stats.json`, find the initial files printed by the build. Their
`outputs[filename].inputs` entries show `bytesInOutput` by source file.

The four translation source files in the initial main chunk contributed about 239 kB raw: feature
translations (126 kB), the shared catalog (83 kB), Child Essentials (18 kB), and Google integrations
(12 kB). The shared catalog imports the feature catalogs eagerly, so this content is in the initial
bundle even though the feature routes load lazily. Angular Router and CDK overlays were also among the
largest inputs. Build attribution measures shipped bytes. It cannot establish which code was executed
on a given page.

On December 2, three fresh headless Chrome 157 sessions per page with Pixel 7 emulation captured
JavaScript execution through network idle and a visible page heading on Development. The latest
[successful Development deploy](https://github.com/esaldivar/parenthesis/actions/runs/46678679197)
recorded revision `ef29fc8`.

| Route | Script source bytes | Unexecuted range (median) | Unexecuted share |
| --- | ---: | ---: | ---: |
| Sign in | 902,940 | 300,421 (300,421–300,444) | 33.3% |
| Privacy | 715,805 | 259,443 (259,407–259,443) | 36.2% |

The main chunk was the largest source of unexecuted bytes on both routes (135–139 kB). These are
uncompressed source bytes at startup. Later interactions may execute some of those ranges.

From `tests/e2e`, install the locked dependencies with `npm ci --ignore-scripts` and run
`node scripts/public-coverage.cjs`. Set `CHROME_PATH` to Chrome, or install Playwright Chromium with
`npx --no-install playwright install chromium`. The script prints bytes for same-origin JavaScript
only and uses a new unauthenticated browser context for each sample.

Use the same Ubuntu runner for the next before-and-after Lighthouse comparison. Test deferring
authenticated feature catalogs while preserving
instant English and Spanish labels when navigating, switching language, or showing a global message.
Compare initial script transfer, LCP and TBT on both public routes and verify the authenticated routes
that consume the deferred text before proposing a new budget.

### Deferred feature translations (#763)

The four feature catalogs (feature, Child Essentials, Google and walkthrough text) now load in their own
`app-translations` chunk. Text that Sign in, Privacy, the landing page, the auth layout, page titles and the
navigation recovery dialog need moved to `public-translations.ts` in the initial catalog. Every other route
downloads the feature catalogs in parallel with its own code (`withAppTranslations` in `app.routes.ts`), so labels
are present at first render and switching language stays instant. `public-text.spec.ts` renders Sign in, Privacy
and the landing page in English and Spanish without the feature catalogs and fails on any missing text.

Production build: the initial total fell from 735.03 kB raw / 184.02 kB estimated transfer to 607.13 kB raw /
156.16 kB. The new lazy `app-translations` chunk is 128.52 kB raw / 31.37 kB.

Lighthouse 12.8.2 mobile defaults, Chrome 158 headless on one Linux container, five runs per route and build,
both builds served from the same local static server with Brotli and the API answering 401 (signed out).
Medians, with ranges:

| Route | Script transfer before → after | LCP before → after | TBT before → after |
| --- | --- | --- | --- |
| Sign in | 224.0 → 196.1 kB | 4.43 s (3.60–4.76) → 4.13 s (3.69–4.29) | 138 ms (120–324) → 145 ms (117–198) |
| Privacy | 188.7 → 160.8 kB | 3.31 s (3.22–3.38) → 3.16 s (3.05–3.22) | 116 ms (52–147) → 65 ms (28–76) |

Script transfer was identical across runs. LCP and TBT spreads overlap on Sign in, so treat the timing change
there as within noise. Lighthouse's unused-JavaScript estimate stayed at about 29 kB per route; the rest of the
initial bundle is Angular core, Router, CDK overlays and the shared catalog.

On the Ubuntu audit runner, candidate-mode runs measured the release branch before the change
([run 47345475041](https://github.com/esaldivar/parenthesis/actions/runs/47345475041), `ea7917f`) and this change
([run 47345685163](https://github.com/esaldivar/parenthesis/actions/runs/47345685163), `4ba217a`). Their sanitized
summaries are in each run's `lighthouse-sanitized` artifact and the Discord report; copy the Sign in and Privacy
medians here once read. Next candidates: deferring authenticated keys in the shared catalog (`translations.ts`,
about 86 kB raw) and CDK overlay code in the initial bundle.

Raw Lighthouse results can contain page content and URLs. The runner uses temporary directories, removes
raw results and only uploads a numeric and known-label summary for 14 days. The workflow never uploads data
to Lighthouse CI public storage. No app tracking scripts are installed.
