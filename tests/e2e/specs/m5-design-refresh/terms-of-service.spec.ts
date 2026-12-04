import { expect, Page } from '@playwright/test';
import { evidence, fitsPage, test } from '../../support/mobile';
import { scan } from '../../support/accessibility';

// #803: the draft Terms of Service at /terms, from the approved Figma draft (page "18 · Public · Terms of Service ·
// DRAFT"). It is public and calls no authenticated API. The wording is a counsel-review draft, so the page must keep
// saying the terms are not in effect.

async function openTerms(page: Page, theme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.goto('/terms');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

for (const theme of ['light', 'dark'] as const) {
  for (const language of ['en', 'es-419'] as const) {
    const t = <T>(en: T, es: T) => (language === 'en' ? en : es);

    test(`signed-out readers can read the draft terms and reach the Privacy Notice (${theme}, ${language}) #803 @m5 @mobile`, async ({ page }, info) => {
      await openTerms(page, theme);
      if (language !== 'en') await page.getByLabel('Language', { exact: true }).selectOption(language);

      await expect(page).toHaveURL(/\/terms$/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('Terms of Service', 'Términos del servicio'));
      await expect(page).toHaveTitle(t('Terms of Service · Parenthesis', 'Términos del servicio · Parenthesis'));
      await expect(page.getByRole('main')).toContainText(t('These terms are not in effect.', 'Estos términos aún no están vigentes.'));
      await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(7);
      await expect(page.getByRole('link', { name: t('Read the Privacy Notice', 'Leer el Aviso de privacidad') })).toHaveAttribute('href', '/privacy');

      await fitsPage(page);
      await scan(page, info, `terms-${theme}-${language}`);
      await evidence(page, info, `terms-${theme}-${language}`);
    });
  }
}

test('the skip link moves focus to the terms without leaving the page, and the keyboard reaches the Privacy Notice #803 @m5 @mobile', async ({ page }) => {
  await openTerms(page, 'light');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole('main')).toBeFocused();

  await page.keyboard.press('Tab');
  const privacy = page.getByRole('link', { name: 'Read the Privacy Notice' });
  await expect(privacy).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/privacy$/);
});
