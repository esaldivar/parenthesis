import { expect, Page } from '@playwright/test';
import { evidence, fitsPage, signIn, test } from '../../support/mobile';
import { scan } from '../../support/accessibility';

// #642: Sign in with Google and the shared Google integration account. A real Google account can't be used here, and
// CI has no Google client, so the browser answers the Google-facing API calls itself (page.route) to show each state.
// Everything else is the real app and API with a synthetic family. Server behaviour is covered by the integration tests.

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function googleAvailable(page: Page) {
  await page.route('**/api/auth/google/available', route => route.fulfill(json({ available: true })));
}

for (const theme of ['light', 'dark'] as const) {
  for (const language of ['en', 'es-419'] as const) {
    const t = <T>(en: T, es: T) => (language === 'en' ? en : es);

    test(`Continue with Google sits beside email and password, and an existing account must be proven (${theme}, ${language}) #642 @m5 @mobile`, async ({ page }, info) => {
      await page.emulateMedia({ colorScheme: theme });
      await googleAvailable(page);
      await page.goto('/sign-in');
      if (language !== 'en') await page.getByLabel('Language', { exact: true }).selectOption(language);

      const google = page.getByRole('button', { name: t('Continue with Google', 'Continuar con Google') });
      await expect(google).toBeVisible();
      await expect(page.getByRole('button', { name: t('Sign in', 'Iniciar sesión'), exact: true })).toBeVisible();
      await expect(page.getByText(t('Google shares only your name and email address', 'Google solo comparte tu nombre y correo'))).toBeVisible();
      await fitsPage(page);
      await scan(page, info, `google-sign-in-${theme}-${language}`);
      await evidence(page, info, `google-sign-in-${theme}-${language}`);

      // Google's page itself isn't opened: the start call is answered with a stand-in URL that's checked, not loaded.
      await page.route('**/api/auth/google/start', route => route.fulfill(json({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=synthetic' })));
      await page.route('https://accounts.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Google</title>' }));
      const start = page.waitForRequest('**/api/auth/google/start');
      await google.click();
      expect((await start).postDataJSON()).toEqual({ intent: 'SignIn', language });
      await page.waitForURL('https://accounts.google.com/**');

      // Back from Google with an email that already has an account: nothing links without the password and a "Yes".
      await page.route('**/api/auth/google/complete', route => route.fulfill(json({ outcome: 'LinkRequired', email: 'alex.rivera@example.test', linkToken: 'synthetic', hasPassword: true })));
      await page.goto('/sign-in/google?code=synthetic-code&state=synthetic-state');
      await expect(page.getByRole('heading', { level: 1, name: t('Link Google to your account', 'Vincular Google a tu cuenta') })).toBeVisible();
      await expect(page).toHaveURL(/\/sign-in\/google$/);
      await expect(page.getByText('alex.rivera@example.test')).toBeVisible();
      await expect(page.getByLabel(t('Your Parenthesis password', 'Tu contraseña de Parenthesis'))).toBeVisible();
      await expect(page.getByRole('button', { name: t('Email me a link', 'Enviarme un enlace') })).toBeVisible();
      await fitsPage(page);
      await scan(page, info, `google-link-required-${theme}-${language}`);
      await evidence(page, info, `google-link-required-${theme}-${language}`);

      await page.route('**/api/auth/google/link/password', route => route.fulfill(json({ outcome: 'ConfirmLink', email: 'alex.rivera@example.test', linkToken: 'proven' })));
      await page.getByLabel(t('Your Parenthesis password', 'Tu contraseña de Parenthesis')).fill('synthetic-password');
      await page.getByRole('button', { name: t('Continue', 'Continuar'), exact: true }).click();
      await expect(page.getByRole('button', { name: t('Link Google', 'Vincular Google') })).toBeVisible();
      await scan(page, info, `google-confirm-link-${theme}-${language}`);
      await evidence(page, info, `google-confirm-link-${theme}-${language}`);
    });

    test(`Settings shows sign-in methods apart from the Google account integrations share (${theme}, ${language}) #642 @m5 @mobile`, async ({ page, family }, info) => {
      await page.emulateMedia({ colorScheme: theme });
      await googleAvailable(page);
      // A Google-only parent whose Calendar uses a different Google account than the one they sign in with.
      await page.route('**/api/auth/google', route =>
        route.request().method() === 'GET'
          ? route.fulfill(json({ available: true, linked: true, email: 'alex.login@example.test', hasPassword: false, canUnlink: false }))
          : route.fallback());
      await page.route(`**/api/families/${family.familyId}/google-calendar`, route =>
        route.request().method() === 'GET'
          ? route.fulfill(json({ available: true, state: 'Connected', problem: 'None', calendarName: 'Parenthesis Family', connectedAt: '2026-11-30T15:00:00Z', lastSyncedAt: null, copyTypes: ['ParentingTime'], accountEmail: 'alex.family@example.test' }))
          : route.fallback());
      await page.route(`**/api/families/${family.familyId}/memories/google-photos`, route =>
        route.request().method() === 'GET'
          ? route.fulfill(json({ available: true, state: 'NotConnected', problem: 'None', connectedAt: null, exportedCount: 0, albumCount: 0, waitingCount: 0, returnEventId: null, accountEmail: null }))
          : route.fallback());

      await signIn(page, family.dad.email);
      await page.goto('/settings');
      if (language !== 'en') {
        await page.getByLabel('Display language').selectOption(language);
        await expect(page.locator('html')).toHaveAttribute('lang', language);
      }

      const methods = page.getByRole('region', { name: t('Sign-in methods', 'Formas de iniciar sesión') });
      await expect(methods.getByText(t('Linked: alex.login@example.test', 'Vinculada: alex.login@example.test'))).toBeVisible();
      await expect(methods.getByRole('button', { name: t('Unlink Google', 'Desvincular Google') })).toBeDisabled();
      await expect(methods.getByLabel(t('New password', 'Nueva contraseña'))).toBeVisible();

      const integrations = page.getByRole('region', { name: t('Integrations', 'Integraciones'), exact: true });
      await expect(integrations.getByText(t('Your Google services use alex.family@example.test.', 'Tus servicios de Google usan alex.family@example.test.'))).toBeVisible();
      await integrations.getByRole('button', { name: t('Change account', 'Cambiar de cuenta') }).click();
      const confirm = integrations.getByRole('group', { name: t('Change your Google account?', '¿Cambiar tu cuenta de Google?') });
      await expect(confirm).toBeVisible();
      await expect(confirm.getByRole('heading')).toBeFocused();
      await expect(confirm).toContainText(t('Nothing already in that account is deleted', 'No se elimina nada de esa cuenta'));
      await fitsPage(page);
      await scan(page, info, `google-settings-${theme}-${language}`);
      await evidence(page, info, `google-settings-${theme}-${language}`);
      await confirm.getByRole('button', { name: t('Cancel', 'Cancelar') }).click();
      await expect(confirm).toHaveCount(0);
    });
  }
}
