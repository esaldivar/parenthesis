import { BrowserContext, Page, expect } from '@playwright/test';
import { scan } from '../../support/accessibility';
import { addHours } from '../../support/data';
import { evidence, fitsPage, signIn, test } from '../../support/mobile';

// #815: the last synced pickup and drop-off schedule, offline. Synthetic family only: Dad and Mom, with Kai.
// Runs in desktop Chromium, where Playwright can take a context offline with a service worker in control; the 320px
// check below resizes the same page. An installed app (home screen, standalone window) can't be opened by Playwright,
// so that check stays with the owner (TODO.md, #815).

const SCHEDULE_KEY = 'parenthesis.offlineSchedule.account';

/** Midnight UTC tomorrow, so the parenting time below is always still to come. */
const tomorrow = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 1));
const at = (hours: number) => addHours(tomorrow, hours).toISOString();

async function savedAt(page: Page): Promise<string | null> {
  return page.evaluate((key) => {
    const account = localStorage.getItem(key);
    const raw = account ? localStorage.getItem(`parenthesis.offlineSchedule.v1:${account}`) : null;
    return raw ? (JSON.parse(raw) as { syncedAt: string }).syncedAt : null;
  }, SCHEDULE_KEY);
}

/** The service worker controls the page, so a reload works without a connection. */
async function workerInControl(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) {
    await page.reload();
  }
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 45_000 }).toBe(true);
}

async function goOffline(context: BrowserContext, page: Page) {
  await context.setOffline(true);
  await page.reload();
  await expect(page).toHaveURL(/\/offline$/);
}

// The release candidate serves a throwaway self-signed certificate. `ignoreHTTPSErrors` covers page requests, but
// Chromium still refuses to register a service worker over it ("An SSL certificate error occurred when fetching the
// script"), so this test browser also ignores certificate errors. Test only: the real sites have valid certificates.
test.use({
  // Blocked everywhere else (playwright.config.ts) so page.route() keeps working.
  serviceWorkers: 'allow',
  launchOptions: {
    args: ['--ignore-certificate-errors'],
    ...(process.env['E2E_CHROMIUM_PATH'] ? { executablePath: process.env['E2E_CHROMIUM_PATH'] } : {}),
  },
});

test.describe('Offline schedule', { tag: ['@m5'] }, () => {
  test.setTimeout(180_000);

  test('a parent sees the saved pickups and drop-offs offline, and the app refreshes them on reconnect #815', async ({ page, context, family }, info) => {
    const path = `/api/families/${family.familyId}/calendar/events`;
    const members = await family.mom.json<{ members: { membershipId: string; displayName: string }[] }>(family.mom.get(`/api/families/${family.familyId}`));
    const momId = members.members.find((m) => m.displayName === 'Mom')!.membershipId;
    const confirmed = await family.mom.json<{ changeRequestId: string }>(family.mom.post(path, {
      category: 'ParentingTime', title: 'Mom weekend', childIds: [family.kaiId], caregiverMembershipId: momId, startsAt: at(22), endsAt: at(70),
    }));
    await family.dad.json(family.dad.post(`/api/families/${family.familyId}/approvals/${confirmed.changeRequestId}/approve`, {}));
    // A proposal still waiting for Dad: it must never look confirmed, so it isn't saved at all.
    await family.mom.json(family.mom.post(path, {
      category: 'ParentingTime', title: 'Mom proposal', childIds: [family.kaiId], caregiverMembershipId: momId, startsAt: at(96), endsAt: at(120),
    }));

    await signIn(page, family.dad.email);
    await workerInControl(page);
    await expect.poll(() => savedAt(page), { timeout: 30_000 }).not.toBeNull();
    const firstSync = (await savedAt(page))!;

    // A browser tab with no connection opens the offline screen with the saved schedule.
    await goOffline(context, page);
    const main = page.getByRole('main');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re offline');
    await expect(main).toContainText('The schedule may have changed since then.');
    await expect(main).toContainText(/Last synced .+ at .+\./);
    await expect(main.locator('app-calendar-list .item')).toHaveCount(1);
    await expect(main.locator('app-calendar-list .item')).toContainText('Mom');
    await expect(main).not.toContainText('Mom proposal');
    await expect(main.locator('app-calendar-list button')).toHaveCount(0);
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await scan(page, info, `offline-saved-${theme}`);
      await evidence(page, info, `offline-saved-${theme}`);
    }
    await page.setViewportSize({ width: 320, height: 844 });
    await fitsPage(page);
    await evidence(page, info, 'offline-saved-320');
    await page.setViewportSize({ width: 1280, height: 800 });

    // Try again while still offline keeps the saved copy and says so.
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Still offline.')).toBeVisible();
    expect(await savedAt(page)).toBe(firstSync);

    // The connection comes back: the app carries on and replaces the saved copy only after a successful refresh.
    await context.setOffline(false);
    await expect(page).not.toHaveURL(/\/offline$/);
    await expect(page.getByRole('navigation').first()).toBeVisible();
    await expect.poll(() => savedAt(page), { timeout: 30_000 }).not.toBe(firstSync);

    // Losing the connection mid-session shows the banner, with the way to the saved schedule.
    await context.setOffline(true);
    await expect(page.getByRole('status').filter({ hasText: 'You’re offline.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'View saved schedule' })).toHaveAttribute('href', '/offline');
    await context.setOffline(false);

    // Signing out removes it: offline, the screen then has nothing to show.
    await page.getByRole('button', { name: /account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    // Sign out goes to the home page, signed out (#854).
    await expect(page.getByRole('heading', { level: 1, name: 'Co-parenting, organized together.' })).toBeVisible();
    expect(await savedAt(page)).toBeNull();
    await goOffline(context, page);
    await expect(page.getByText('No schedule is saved on this device')).toBeVisible();
    await scan(page, info, 'offline-nothing-saved');
    await context.setOffline(false);
  });

  test('the app can be installed: a manifest with the approved icons and a service worker #815', async ({ page, request }) => {
    await page.goto('/sign-in');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBe('/manifest.webmanifest');
    const response = await request.get(href!);
    expect(response.headers()['content-type']).toContain('application/manifest+json');
    expect(response.headers()['cache-control']).toBe('no-cache');
    const manifest = await response.json() as { display: string; start_url: string; icons: { src: string; sizes: string }[] };
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    for (const size of ['192x192', '512x512']) {
      const icon = manifest.icons.find((i) => i.sizes === size)!;
      expect((await request.get(icon.src)).status()).toBe(200);
    }
    expect((await request.get('/ngsw-worker.js')).headers()['cache-control']).toBe('no-cache');
    await workerInControl(page);
  });
});
