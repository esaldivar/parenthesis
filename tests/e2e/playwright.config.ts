import { defineConfig, devices } from '@playwright/test';
import { headSha } from './scripts/head-sha.mjs';

// The release gate (docs/runbooks/playwright-release-gate.md). It runs against a release candidate that is already
// running: in CI, the API image built from the release PR, with its own Postgres and Mailpit. The app only works over
// HTTPS (Secure, __Host- cookies), so the test instance uses a throwaway self-signed certificate.
const ci = !!process.env['CI'];

export default defineConfig({
  testDir: './specs',
  metadata: { testedSha: process.env['E2E_TESTED_SHA'] ?? headSha() },
  // Every test makes its own synthetic family, so tests don't share state and can run in parallel.
  fullyParallel: true,
  forbidOnly: ci,
  // One retry in CI, to tell a flaky test from a real failure. The summary lists anything that only passed on retry.
  retries: ci ? 1 : 0,
  workers: ci ? 2 : undefined,
  timeout: 30_000,
  // Leave time within the 60-minute CI job to emit reports and upload diagnostics.
  globalTimeout: ci ? 48 * 60_000 : undefined,
  expect: { timeout: 10_000 },
  // A CI shard writes a blob for the report job to merge; that job produces the HTML report and the JSON summary.
  reporter: process.env['E2E_SHARD']
    ? [['list'], ['blob', { outputDir: 'blob-report', fileName: `report-${process.env['E2E_SHARD']}.zip` }]]
    : [
        ['list'],
        ['html', { open: 'never', outputFolder: 'playwright-report' }],
        ['json', { outputFile: 'results/results.json' }],
      ],
  outputDir: 'test-results',
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'https://localhost:8443',
    ignoreHTTPSErrors: true,
    // Fail an unreachable control promptly instead of consuming the whole scenario/job timeout.
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
    locale: 'en-US',
    timezoneId: 'America/Chicago',
    // The app has a service worker (#815). Requests it handles skip page.route(), so tests that fake an API answer
    // would hit the real API instead. Only the offline schedule spec allows it, to test the installed-app behaviour.
    serviceWorkers: 'block',
  },
  // #278: retain the desktop baseline; run every M3 journey in custom touch emulation profiles.
  // These profiles do not certify physical devices.
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        // Local runs can point at an already-installed Chromium instead of downloading one.
        launchOptions: process.env['E2E_CHROMIUM_PATH'] ? { executablePath: process.env['E2E_CHROMIUM_PATH'] } : {},
      },
    },
    ...(['chromium', 'webkit'] as const).flatMap(browserName => [320, 390].map(width => ({
      name: `mobile-${browserName}-${width}`,
      testMatch: ['**/m3-calendar/**/*.spec.ts', '**/m4-communication/**/*.spec.ts', '**/m5-design-refresh/**/*.spec.ts', '**/regression/issue-208-*.spec.ts', '**/regression/issue-259-*.spec.ts'],
      // Desktop-only journeys (the compact chat); the gate counts a skipped test as a failure, so phones don't load them.
      testIgnore: ['**/*.desktop.spec.ts'],
      use: {
        ...devices[browserName === 'chromium' ? 'Pixel 7' : 'iPhone 13'],
        browserName,
        viewport: { width, height: 844 },
        screen: { width, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
        ...(browserName === 'chromium' && process.env['E2E_CHROMIUM_PATH']
          ? { launchOptions: { executablePath: process.env['E2E_CHROMIUM_PATH'] } } : {}),
      },
    }))),
  ],
});
