import { expect } from '@playwright/test';
import { activate, evidence, fitsWidth, signIn, test } from '../../support/mobile';

for (const theme of ['light', 'dark'] as const) {
  test(`Photos and Artwork use Diary's banner treatment (${theme}) #801 @m5 @mobile @regression`, async ({ page, family }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await signIn(page, family.dad.email);
    await page.goto('/from-your-kids');

    const banner = page.getByRole('heading', { name: 'From Your Kids', exact: true }).locator('img');
    const readBanner = async () => {
      await expect(banner).toBeVisible();
      await expect(banner).toHaveAttribute('src', '/art/from-your-kids/diary-title-clean.png');
      await expect.poll(() => banner.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
      await fitsWidth(banner, page);
      return banner.evaluate(image => {
        const { width, height } = image.getBoundingClientRect();
        const { filter, objectFit } = getComputedStyle(image);
        return { width, height, filter, objectFit };
      });
    };

    const diary = page.getByRole('button', { name: /^Diary/ });
    await activate(diary, info);
    await expect(diary).toHaveAttribute('aria-current', 'page');
    const reference = await readBanner();
    expect(reference.filter).toBe('none');
    expect(reference.objectFit).toBe('contain');
    await evidence(page, info, `diary-banner-${theme}`);

    for (const section of ['Photos', 'Artwork']) {
      const button = page.getByRole('button', { name: new RegExp(`^${section}`) });
      await activate(button, info);
      await expect(button).toHaveAttribute('aria-current', 'page');
      expect(await readBanner()).toEqual(reference);
      await evidence(page, info, `${section.toLowerCase()}-banner-${theme}`);
    }
  });
}
