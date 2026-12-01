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
Authenticated measurements and actual Discord delivery are still pending.

Raw Lighthouse results can contain page content and URLs. The runner uses temporary directories, removes
raw results and only uploads a numeric and known-label summary for 14 days. The workflow never uploads data
to Lighthouse CI public storage. No app tracking scripts are installed.
