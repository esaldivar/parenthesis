import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { fakeAuth } from '../../../testing/fake-auth';
import { PageTitleStrategy } from '../routing/page-title.strategy';
import { LocaleService } from './locale.service';
import { unloadAppTranslationsForTesting } from './translations';

// Sign in, Privacy and the landing page skip the feature catalogs to keep mobile startup JavaScript small (#763).
// Render them without those catalogs, in both languages, and fail on any text that would have needed them.
describe('public pages render from the initial catalog (#763)', () => {
  let missing: string[];

  beforeEach(() => {
    unloadAppTranslationsForTesting();
    missing = [];
    vi.spyOn(console, 'error').mockImplementation((message: unknown) => {
      if (typeof message === 'string' && message.includes('is not in the initial catalog')) missing.push(message);
    });
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  async function open(url: string, locale: 'en' | 'es-419') {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: TitleStrategy, useClass: PageTitleStrategy },
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeAuth({ signedIn: false }),
      ],
    });
    TestBed.inject(LocaleService).setLocale(locale);
    const harness = await RouterTestingHarness.create(url);
    for (let i = 0; i < 3; i++) {
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();
    }
    return document.body;
  }

  it.each([
    ['/sign-in', 'en', 'Sign in'],
    ['/sign-in', 'es-419', 'Iniciar sesión'],
    ['/privacy', 'en', 'Privacy notice'],
    ['/privacy', 'es-419', 'Aviso de privacidad'],
  ] as const)('%s in %s needs no lazy text', async (url, locale, heading) => {
    const body = await open(url, locale);

    expect(body.querySelector('h1')!.textContent!.trim()).toBe(heading);
    expect(TestBed.inject(Title).getTitle()).toBe(`${heading} · Parenthesis`);
    expect(missing).toEqual([]);
  });

  it.each(['en', 'es-419'] as const)('the landing page in %s needs no lazy text', async (locale) => {
    const body = await open('/', locale);

    expect(body.querySelector('app-landing-page h1')).not.toBeNull();
    expect(missing).toEqual([]);
  });

  it('other pages load the feature catalogs with their code, before they render', async () => {
    const body = await open('/help', 'es-419');

    expect(body.querySelector('h1')!.textContent!.trim()).toBe('Ayuda y soporte');
    expect(missing).toEqual([]);
  });
});
