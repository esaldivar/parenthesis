import { Browser, Locator, Page, TestInfo, expect, test } from '@playwright/test';
import { scan } from '../../support/accessibility';
import { PASSWORD } from '../../support/data';
import { soloParent } from '../../support/family';
import { evidence, fitsPage } from '../../support/mobile';
import { continuePrivatelyIfAsked } from '../../support/shared-device';

// #817: the parents' website walkthrough. Synthetic family only: Dad, signing in for the first time, with no co-parent
// yet (so the last stop offers "Invite a co-parent"). Completion and skipping are kept on the account, so another
// browser context stands in for another device.

const STOPS = ['Calendar', 'Chat', 'Shared records', 'Child Essentials', 'Family Memories'];
const TARGETS = ['calendar', 'messages', 'records', 'essentials', 'memories'] as const;

async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await continuePrivatelyIfAsked(page);
  await expect(page).toHaveURL(/\/$/);
}

const tour = (page: Page) => page.getByRole('dialog');

/** The home page has loaded and had its chance to start the tour. */
async function homeSettled(page: Page) {
  await expect(page.locator('app-dashboard-page')).toBeVisible();
  await expect(page.locator('app-dashboard-page [aria-busy="true"]')).toHaveCount(0);
  await page.waitForTimeout(600);
}

/** The spotlight ring surrounds the destination the step is about (once it has moved there). */
async function spotlights(page: Page, target: Locator) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const ring = (await page.locator('.tour__ring').boundingBox())!;
  // Measured on screen: a destination at the screen's edge (More on a phone) is ringed up to the edge.
  const raw = (await target.boundingBox())!;
  const { width, height } = page.viewportSize()!;
  const box = { x: Math.max(3, raw.x), y: Math.max(3, raw.y), width: 0, height: 0 };
  box.width = Math.min(width - 3, raw.x + raw.width) - box.x;
  box.height = Math.min(height - 3, raw.y + raw.height) - box.y;
  expect(ring.x).toBeLessThanOrEqual(box.x + 1);
  expect(ring.y).toBeLessThanOrEqual(box.y + 1);
  expect(ring.x + ring.width).toBeGreaterThanOrEqual(box.x + box.width - 1);
  expect(ring.y + ring.height).toBeGreaterThanOrEqual(box.y + box.height - 1);
  // The explanation never covers it.
  const dialog = (await tour(page).boundingBox())!;
  const overlaps = dialog.x < box.x + box.width && box.x < dialog.x + dialog.width && dialog.y < box.y + box.height && box.y < dialog.y + dialog.height;
  expect(overlaps, 'the dialog leaves the spotlighted destination visible').toBe(false);
}

async function visibleTarget(page: Page, name: string): Promise<Locator> {
  const all = page.locator(`[data-tour~="${name}"]`);
  for (let i = 0; i < (await all.count()); i++) {
    if (await all.nth(i).isVisible()) return all.nth(i);
  }
  throw new Error(`No visible target for ${name}`);
}

async function newDevice(browser: Browser, info: TestInfo, theme: 'light' | 'dark') {
  const context = await browser.newContext({ ...info.project.use, colorScheme: theme, baseURL: info.project.use.baseURL });
  return { context, page: await context.newPage() };
}

for (const theme of ['light', 'dark'] as const) {
  test(`a first sign-in tours five stops, Finish keeps it dismissed, and Help replays it (${theme}) #817 @m5 @mobile`, async ({ page, browser }, info) => {
    test.setTimeout(150_000);
    const { dad } = await soloParent('Dad', { walkthrough: 'unseen' });
    const phone = page.viewportSize()!.width < 1024;
    await page.emulateMedia({ colorScheme: theme });
    await signIn(page, dad.email);

    // It starts by itself once the home page is ready, at Calendar, with focus in the dialog.
    await expect(tour(page)).toBeVisible();
    await expect(tour(page)).toHaveAttribute('aria-modal', 'true');
    await expect(tour(page).getByRole('heading', { level: 2 })).toHaveText('Calendar');
    await expect(tour(page).getByRole('heading', { level: 2 })).toBeFocused();
    await expect(tour(page)).toContainText('An event goes on the schedule, like Friday pickup.');
    await expect(tour(page)).toContainText('A reminder nudges you at a set time, like packing the soccer bag.');
    await expect(tour(page)).toContainText('A task is something to check off, like signing a permission slip.');
    await expect(tour(page).getByRole('button', { name: 'Skip' })).toBeVisible();
    await spotlights(page, await visibleTarget(page, 'calendar'));
    // The crayon arrow uses the theme's green (darker in light mode, mint in dark).
    const crayon = await page.locator('.tour__arrow').evaluate((el) => getComputedStyle(el).color);
    expect(crayon).toBe(theme === 'light' ? 'rgb(23, 107, 103)' : 'rgb(145, 210, 197)');
    await fitsPage(page);
    await scan(page, info, `walkthrough-calendar-${theme}`);
    await evidence(page, info, `walkthrough-calendar-${theme}`);

    // Keyboard: Tab stays in the dialog (Skip, then Next); Enter moves on. Tab order is checked where a keyboard is the
    // way around (as in issue-549-parent-navigation): WebKit's Tab, like Safari's default, skips buttons on touch phones.
    if (!info.project.use.hasTouch) {
      await page.keyboard.press('Tab');
      await expect(tour(page).getByRole('button', { name: 'Skip' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(tour(page).getByRole('button', { name: 'Next' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(tour(page).getByRole('button', { name: 'Skip' })).toBeFocused();
    }

    for (const [index, name] of STOPS.entries()) {
      if (index === 0) continue;
      await tour(page).getByRole('button', { name: 'Next' }).focus();
      await page.keyboard.press('Enter');
      await expect(tour(page).getByRole('heading', { level: 2 })).toHaveText(name);
      await expect(tour(page)).toContainText(`Step ${index + 1} of 5`);
      await spotlights(page, await visibleTarget(page, TARGETS[index]!));
      if (phone && index >= 2) await expect(tour(page)).toContainText('under More');
    }

    // The last stop: Finish, the invitation (no co-parent yet) and where to replay it.
    await expect(tour(page).getByRole('button', { name: 'Finish' })).toBeVisible();
    await expect(tour(page).getByRole('button', { name: 'Invite a co-parent' })).toBeVisible();
    await expect(tour(page).getByRole('button', { name: 'Skip' })).toBeVisible();
    await expect(tour(page)).toContainText('Help → Website walkthrough');
    await scan(page, info, `walkthrough-last-${theme}`);
    await evidence(page, info, `walkthrough-last-${theme}`);
    const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/walkthrough') && r.request().method() === 'PUT');
    await tour(page).getByRole('button', { name: 'Finish' }).click();
    expect((await saved).request().postDataJSON()).toEqual({ outcome: 'Completed' });
    await expect(tour(page)).toHaveCount(0);
    await expect(page.locator('body')).not.toBeFocused();

    // Later sign-ins, on this and another device: it doesn't start again.
    await page.reload();
    await homeSettled(page);
    await expect(tour(page)).toHaveCount(0);
    const other = await newDevice(browser, info, theme);
    await signIn(other.page, dad.email);
    await homeSettled(other.page);
    await expect(tour(other.page)).toHaveCount(0);

    // Help → Website walkthrough replays it, even after finishing: the account menu's Help page (#816) starts it again.
    await other.page.goto('/calendar');
    await other.page.getByRole('button', { name: /account menu/ }).click();
    await other.page.getByRole('menuitem', { name: 'Help' }).click();
    await expect(other.page).toHaveURL(/\/help$/);
    await other.page.getByRole('button', { name: 'Website walkthrough' }).click();
    await expect(other.page).toHaveURL(/\/$/);
    await expect(tour(other.page).getByRole('heading', { level: 2 })).toHaveText('Calendar');
    await other.page.keyboard.press('Escape');
    await expect(tour(other.page)).toHaveCount(0);
    await other.context.close();
    await dad.dispose();
  });
}

test('Skip on the first sign-in keeps the tour dismissed on every device #817 @m5 @mobile', async ({ page, browser }, info) => {
  test.setTimeout(90_000);
  const { dad } = await soloParent('Dad', { walkthrough: 'unseen' });
  await signIn(page, dad.email);
  await expect(tour(page)).toBeVisible();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/walkthrough') && r.request().method() === 'PUT');
  await tour(page).getByRole('button', { name: 'Skip' }).click();
  expect((await saved).request().postDataJSON()).toEqual({ outcome: 'Skipped' });
  await expect(tour(page)).toHaveCount(0);

  const other = await newDevice(browser, info, 'light');
  await signIn(other.page, dad.email);
  await homeSettled(other.page);
  await expect(tour(other.page)).toHaveCount(0);
  await other.context.close();
  await dad.dispose();
});
