import { expect, Page } from '@playwright/test';
import { evidence, fitsPage, signIn, test } from '../../support/mobile';
import { scan } from '../../support/accessibility';

// #804: the public home page at "/" for signed-out visitors in a browser, from the approved Figma frames. It calls no
// authenticated API. The explainer video is served from this host; playback itself depends on the browser's codecs, so
// the gate checks the poster, controls and text alternative, and unit tests cover the playback states.

async function openSignedOut(page: Page, theme: 'light' | 'dark', reducedMotion: 'reduce' | 'no-preference' = 'reduce') {
  await page.emulateMedia({ colorScheme: theme, reducedMotion });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

for (const theme of ['light', 'dark'] as const) {
  for (const language of ['en', 'es-419'] as const) {
    const t = <T>(en: T, es: T) => (language === 'en' ? en : es);

    test(`signed-out visitors see what Parenthesis is, with sign-in, registration and privacy links (${theme}, ${language}) #804 @m5 @mobile`, async ({ page }, info) => {
      await openSignedOut(page, theme);
      if (language !== 'en') await page.getByLabel('Language', { exact: true }).selectOption(language);

      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('Co-parenting, organized together.', 'La crianza compartida, organizada en equipo.'));
      await expect(page).toHaveTitle(t('Co-parenting, organized together · Parenthesis', 'La crianza compartida, organizada en equipo · Parenthesis'));
      await expect(page.getByRole('heading', { level: 3 })).toHaveCount(4);
      // Once each, in the header (#855).
      await expect(page.getByRole('link', { name: t('Sign in', 'Iniciar sesión'), exact: true })).toHaveAttribute('href', '/sign-in');
      await expect(page.getByRole('link', { name: t('Create account', 'Crear una cuenta'), exact: true })).toHaveAttribute('href', '/register');
      await expect(page.getByRole('contentinfo').getByRole('link', { name: t('Privacy Notice', 'Aviso de privacidad') })).toHaveAttribute('href', '/privacy');

      // The poster is there from the start; with reduced motion nothing plays until the visitor asks.
      await expect(page.locator('app-explainer-video img.poster')).toBeVisible();
      await expect(page.getByRole('button', { name: t('Watch explainer', 'Ver el video') })).toBeVisible();
      // No visible "What the video shows" link (#855): the scenes are the video's description for screen readers.
      await expect(page.getByText(t('What the video shows', 'Qué muestra el video'))).toHaveCount(0);
      await expect(page.locator('#explainer-scenes')).toContainText(t('Two homes. One family.', 'Dos casas. Una familia.'));
      await expect(page.locator('app-explainer-video video')).toHaveAttribute('aria-describedby', 'explainer-scenes');

      // Load every lazy preview, then check layout and accessibility over the whole page.
      for (const image of await page.locator('.preview img').all()) {
        await image.scrollIntoViewIfNeeded();
        await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
      }
      await fitsPage(page);
      await scan(page, info, `landing-${theme}-${language}`);
      await evidence(page, info, `landing-${theme}-${language}`);
    });
  }
}

test('the explainer video and poster come from this host, the video only once playback starts #804 @m5 @mobile', async ({ page, baseURL }) => {
  const media: string[] = [];
  page.on('request', request => {
    if (/\.(mp4|webp)(\?|$)/.test(request.url())) media.push(request.url());
  });
  await openSignedOut(page, 'light');
  await expect(page.locator('app-explainer-video img.poster')).toBeVisible();

  const origin = new URL(baseURL!).origin;
  expect(media.every(url => new URL(url).origin === origin)).toBe(true);
  expect(media.some(url => url.endsWith('.mp4'))).toBe(false);
  const video = await page.request.get('/video/parenthesis-explainer-v1-720p.mp4', { headers: { Range: 'bytes=0-1023' } });
  expect(video.status()).toBe(206);
  expect(video.headers()['content-type']).toBe('video/mp4');
});

test('a signed-in parent still goes Home, not to the landing page #804 @m5 @mobile', async ({ page, family }) => {
  await signIn(page, family.dad.email);
  await page.goto('/');

  await expect(page.locator('app-landing-page')).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('navigation').first()).toBeVisible();
});

test('private pages still send signed-out visitors to sign-in #804 @m5 @mobile', async ({ page }) => {
  await page.goto('/calendar');

  await expect(page).toHaveURL(/\/sign-in\?returnUrl=%2Fcalendar/);
});

test('the development site keeps the home page out of search #804 @m5', async ({ request }) => {
  const home = await request.get('/');
  expect(home.headers()['x-robots-tag']).toBe('noindex');
  expect((await request.get('/sitemap.xml')).status()).toBe(404);
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
});
