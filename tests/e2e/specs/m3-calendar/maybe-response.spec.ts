import { expect, type Page, type TestInfo } from '@playwright/test';
import { activate, evidence, fitsPage, signIn, test } from '../../support/mobile';
import { scan } from '../../support/accessibility';
import { TIME_ZONE } from '../../support/data';

// Maybe with a decision deadline (#757). Synthetic family only: Dad proposes a family dinner through the API, as his
// own device would; Mom answers Maybe in the browser with a reason and a deadline; Dad sees it as tentative on his
// calendar and in his notifications; then Mom accepts before the deadline. The 24-hour reminder and the server-side
// expiry need a controlled clock, so they're proven in the API's integration tests (MaybeResponseTests).

const familyDay = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
/** The date picker's label for a day. */
const dayLabel = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** Chooses a day in the Maybe form's date field, moving to the next month when it's there. */
async function pickDeadlineDay(page: Page, info: TestInfo, date: string) {
  await activate(page.locator('mat-form-field').filter({ has: page.locator('input[name="maybeDate"]') }), info);
  await expect(page.locator('mat-calendar')).toHaveCount(1);
  if (date.slice(0, 7) !== familyDay(new Date()).slice(0, 7)) {
    await activate(page.locator('.mat-calendar-next-button'), info);
  }
  await activate(page.locator(`.mat-calendar-body-cell[aria-label="${dayLabel(date)}"]`), info);
  await expect(page.locator('mat-calendar')).toHaveCount(0);
}

/**
 * Material fades a field's error in after a submit. The contrast scan waits until no animation or transition is
 * running, so it measures the message as people see it, not halfway through the fade.
 */
async function settled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
}

for (const theme of ['light', 'dark'] as const) {
  test(`a parent answers Maybe with a reason and a deadline, and both see it as tentative until it's accepted (${theme}) #757 @m3 @mobile @regression`, async ({ page, family }, info) => {
    test.setTimeout(120_000);
    const { dad, familyId } = family;
    // Ten days ahead at 5 PM in the family's zone (11 PM UTC in standard time, 10 PM in daylight time: either is 5 PM
    // or 6 PM there, well clear of the deadline).
    const start = new Date(Date.now() + 10 * 86_400_000);
    start.setUTCHours(23, 0, 0, 0);
    await dad.json(dad.post(`/api/families/${familyId}/calendar/events`, {
      category: 'Joint',
      title: 'Saturday dinner',
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 2 * 3_600_000).toISOString(),
    }));
    await page.emulateMedia({ colorScheme: theme });

    // Mom answers Maybe from Approvals: the reason and deadline are required.
    await signIn(page, family.mom.email);
    await page.goto('/approvals');
    const row = page.locator('li.request').filter({ hasText: 'Saturday dinner' });
    await activate(row.getByRole('button', { name: 'Maybe', exact: true }), info);
    const reason = row.getByRole('textbox', { name: /Why can’t you answer yet/ });
    await expect(reason).toBeFocused();
    await activate(row.getByRole('button', { name: 'Send Maybe' }), info);
    await expect(row.getByText('Say why you can’t answer yet.')).toBeVisible();
    await settled(page);
    await expect(row.getByRole('alert').filter({ hasText: /Choose the date and time you’ll decide by\./ })).toBeVisible();
    await expect(reason).toHaveAttribute('aria-invalid', 'true');
    await evidence(page, info, `maybe-form-invalid-${theme}`);
    await settled(page);
    await scan(page, info, `maybe-form-invalid-${theme}`);

    await reason.fill('I may be working that evening.');
    const deadline = familyDay(new Date(Date.now() + 3 * 86_400_000));
    await pickDeadlineDay(page, info, deadline);
    await row.getByLabel('Decision time').fill('17:00');
    await expect(row.getByText('We’ll remind you 24 hours before your deadline.')).toBeVisible();
    await fitsPage(page);
    await evidence(page, info, `maybe-form-${theme}`);
    await scan(page, info, `maybe-form-${theme}`);
    await activate(row.getByRole('button', { name: 'Send Maybe' }), info);
    await expect(page.getByRole('status').filter({ hasText: /You answered Maybe on .*Saturday dinner.*Decide by/ })).toBeVisible();
    const waiting = page.locator('li.request').filter({ hasText: 'Saturday dinner' });
    await expect(waiting.locator('.chip--maybe')).toHaveText(/Maybe · decide by .*5:00\sPM/);
    await expect(waiting.getByText('“I may be working that evening.”')).toBeVisible();
    // Accept and Decline stay until the deadline; Maybe is answered once.
    await expect(waiting.getByRole('button', { name: 'Approve' })).toBeVisible();
    await expect(waiting.getByRole('button', { name: 'Maybe', exact: true })).toHaveCount(0);

    // Dad sees it as tentative, not confirmed, with Mom's reason and deadline; and he's been told.
    await page.context().clearCookies();
    await signIn(page, family.dad.email);
    await page.goto(`/calendar?date=${familyDay(start)}&view=list`);
    const card = page.locator('app-calendar-list').getByRole('button', { name: /^Saturday dinner/ });
    await expect(card).toHaveAccessibleName(/Maybe — decision due/);
    await expect(card.locator('.status')).toHaveText(/^Maybe · $/);
    await fitsPage(page);
    await evidence(page, info, `maybe-list-${theme}`);
    await scan(page, info, `maybe-list-${theme}`);
    await activate(card, info);
    const details = page.getByRole('dialog', { name: 'Saturday dinner' });
    await expect(details.locator('.status')).toHaveText(/^Maybe — decision due .*5:00\sPM$/);
    await expect(details.getByText(/Mom answered Maybe and will decide by/)).toBeVisible();
    await expect(details.getByText('I may be working that evening.')).toBeVisible();
    await evidence(page, info, `maybe-details-${theme}`);
    await scan(page, info, `maybe-details-${theme}`);
    await page.goto('/notifications');
    await expect(page.getByText('Your co-parent answered Maybe on an invitation')).toBeVisible();

    // Mom accepts before the deadline: it's confirmed, and Dad hears the final decision.
    await page.context().clearCookies();
    await signIn(page, family.mom.email);
    await page.goto('/approvals');
    await activate(page.locator('li.request').filter({ hasText: 'Saturday dinner' }).getByRole('button', { name: 'Approve' }), info);
    await expect(page.locator('section[aria-labelledby="history-heading"] li.request').filter({ hasText: 'Saturday dinner' }).locator('.chip')).toHaveText('Approved');
    await page.context().clearCookies();
    await signIn(page, family.dad.email);
    await page.goto('/notifications');
    await expect(page.getByText('Your co-parent accepted after answering Maybe')).toBeVisible();
    await evidence(page, info, `maybe-accepted-notice-${theme}`);
    await page.goto(`/calendar?date=${familyDay(start)}&view=list`);
    await expect(page.locator('app-calendar-list').getByRole('button', { name: /^Saturday dinner/ })).toHaveAccessibleName(/Confirmed/);
  });
}
