import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, TitleStrategy, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../app.routes';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { PageTitleStrategy } from '../../../../core/routing/page-title.strategy';
import { axeViolations } from '../../../../../testing/axe';
import { fakeAuth } from '../../../../../testing/fake-auth';

describe('Terms of Service (#803)', () => {
  it('opens for signed-out readers, stays marked as draft, and switches to Spanish', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(), fakeAuth({ signedIn: false }),
        { provide: TitleStrategy, useClass: PageTitleStrategy }],
    });
    const locale = TestBed.inject(LocaleService);
    const initialLanguage = locale.locale();
    try {
      locale.setLocale('en');
      const harness = await RouterTestingHarness.create('/terms');
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();
      expect(TestBed.inject(Router).url).toBe('/terms');
      const main = document.body.querySelector('main')!;
      expect(main.querySelector('h1')?.textContent).toBe('Terms of Service');
      expect(main.textContent).toContain('These terms are not in effect.');
      expect(main.querySelector('a[href="/privacy"]')?.textContent).toContain('Privacy Notice');
      expect(await axeViolations(document.body)).toEqual([]);
      expect(document.title).toContain('Terms of Service');

      // The skip link moves focus to the page's main region and stays on /terms (#803).
      (document.body.querySelector('a.skip-link') as HTMLAnchorElement).click();
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/terms');
      expect(document.activeElement).toBe(main);

      locale.setLocale('es-419');
      harness.fixture.detectChanges();
      expect(main.querySelector('h1')?.textContent).toBe('Términos del servicio');
      expect(main.textContent).toContain('Estos términos aún no están vigentes.');
      expect(main.querySelector('a[href="/privacy"]')?.textContent).toContain('Aviso de privacidad');
      await harness.fixture.whenStable();
      expect(document.title).toContain('Términos del servicio');
    } finally {
      locale.setLocale(initialLanguage);
    }
  });
});
