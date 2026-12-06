import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { Router, TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { PageTitleStrategy } from '../../../../core/routing/page-title.strategy';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../app.routes';
import { runningAsInstalledApp } from '../../../../core/auth/guards';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { AppearanceService } from '../../../../core/theme/appearance.service';
import { axeViolations } from '../../../../../testing/axe';
import { fakeAuth } from '../../../../../testing/fake-auth';

// Synthetic people only.
const KAI = { childId: 'kai', firstName: 'Kai', familyId: 'family-1' };

describe('Public landing page (#804)', () => {
  let displayMode: string | null = null;

  beforeEach(() => {
    displayMode = null;
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: displayMode !== null && query === `(display-mode: ${displayMode})`,
          media: query,
          addEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function open(url: string, auth = fakeAuth({ signedIn: false })) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: TitleStrategy, useClass: PageTitleStrategy },
        provideHttpClient(),
        provideHttpClientTesting(),
        auth,
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    for (let i = 0; i < 3; i++) {
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();
    }
    return {
      harness,
      body: document.body,
      router: TestBed.inject(Router),
      http: TestBed.inject(HttpTestingController),
    };
  }

  const landing = (body: HTMLElement) => body.querySelector('app-landing-page');

  it('shows signed-out visitors what Parenthesis is, without calling the API', async () => {
    const { body, router, http } = await open('/');

    expect(router.url).toBe('/');
    expect(landing(body)).not.toBeNull();
    expect([...body.querySelectorAll('h1')].map((h) => h.textContent!.trim())).toEqual([
      'Co-parenting, organized together.',
    ]);
    expect(
      [...body.querySelectorAll('main h2, main h3')].map((h) => h.textContent!.trim()),
    ).toEqual([
      'How Parenthesis helps your family',
      'Agree on changes before plans move',
      'Find the details that travel between homes',
      'Keep a shared record of family expenses',
      'Share photos from family events',
    ]);
    expect(body.querySelector('main')!.textContent).toContain(
      'Product design previews with sample family details.',
    );
    http.verify();
  });

  it('links account and footer navigation to the existing pages', async () => {
    const { body } = await open('/');
    const links = (name: string) =>
      [...body.querySelectorAll<HTMLAnchorElement>('a')]
        .filter((a) => a.textContent!.trim() === name)
        .map((a) => a.getAttribute('href'));

    // Once each, in the header (#855).
    expect(links('Sign in')).toEqual(['/sign-in']);
    expect(links('Create account')).toEqual(['/register']);
    expect(links('Privacy Notice')).toEqual(['/privacy']);
    expect(links('Terms of Service')).toEqual(['/terms']);
    expect(links('Help & Support')).toEqual(['/help']);
    expect(body.querySelector('.google-data-use')?.textContent).toContain('Google account ID, email and name');
    expect(body.querySelector('.google-data-use')?.textContent).toContain(
      'copy confirmed family events from the event categories you choose',
    );
  });

  it('has a title, a localized description, landmarks and no axe violations', async () => {
    const { body } = await open('/');

    expect(document.title).toBe('Co-parenting, organized together · Parenthesis');
    expect(TestBed.inject(Meta).getTag('name="description"')?.content).toContain(
      'shared expense records',
    );
    expect(body.querySelector('header')).not.toBeNull();
    expect(body.querySelector('main#landing-main')).not.toBeNull();
    expect(body.querySelector('footer')).not.toBeNull();
    expect(await axeViolations(body)).toEqual([]);
  });

  it('switches to Spanish with the language picker, title included', async () => {
    const { harness, body } = await open('/');
    const select = body.querySelector<HTMLSelectElement>('#landing-language')!;
    select.value = 'es-419';
    select.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(body.querySelector('h1')!.textContent).toBe(
      'La crianza compartida, organizada en equipo.',
    );
    expect(
      [...body.querySelectorAll('footer nav a')].map((link) => link.textContent!.trim()),
    ).toEqual(['Aviso de privacidad', 'Términos del servicio', 'Ayuda y soporte']);
    expect(body.querySelector('.google-data-use')?.textContent).toContain('Si continúas con Google');
    expect(document.title).toBe('La crianza compartida, organizada en equipo · Parenthesis');
    expect(body.querySelector('.preview img')!.getAttribute('alt')).toContain('Semana de ejemplo');
    TestBed.inject(LocaleService).setLocale('en');
  });

  it('shows the light or dark product previews to match the theme, loaded lazily with alt text', async () => {
    const { harness, body } = await open('/');
    const images = () => [...body.querySelectorAll<HTMLImageElement>('.preview img')];

    expect(images().map((img) => img.getAttribute('src'))).toEqual([
      '/art/landing/calendar-light-v1.webp',
      '/art/landing/essentials-light-v1.webp',
      '/art/landing/records-light-v1.webp',
      '/art/landing/memories-light-v1.webp',
    ]);
    expect(images().map((img) => [img.getAttribute('loading'), img.alt.split(' ')[0]])).toEqual(
      Array(4).fill(['lazy', 'Sample']),
    );

    TestBed.inject(AppearanceService).preference.set('dark');
    harness.fixture.detectChanges();
    expect(images()[0].getAttribute('src')).toBe('/art/landing/calendar-dark-v1.webp');
  });

  describe('who sees it', () => {
    it('keeps a signed-in parent with a family on Home', async () => {
      const { body, router } = await open('/', fakeAuth());

      expect(router.url).toBe('/');
      expect(landing(body)).toBeNull();
      expect(body.querySelector('app-parent-shell, app-dashboard-page')).not.toBeNull();
    });

    it('sends a signed-in parent without a family to new-family setup', async () => {
      const { router } = await open('/', fakeAuth({ families: [] }));

      expect(router.url).toBe('/welcome');
    });

    it('sends a signed-in child to the kids’ space', async () => {
      const { router, body } = await open('/', fakeAuth({ child: KAI }));

      expect(router.url.startsWith('/kid')).toBe(true);
      expect(landing(body)).toBeNull();
    });

    const deviceOf = (deviceKind: 'Household' | 'ChildPaired') => ({
      familyName: 'Rivera Family',
      deviceKind,
      profiles: [{ kind: 'child' as const, id: 'wren', name: 'Wren', canSignIn: true, locked: false }],
    });
    const links = (body: HTMLElement, name: string) =>
      [...body.querySelectorAll<HTMLAnchorElement>('a')].filter((a) => a.textContent!.trim() === name).map((a) => a.getAttribute('href'));

    it('shows the home page on a signed-out shared family device, with a way to its picker (#854)', async () => {
      const { router, body } = await open('/', fakeAuth({ signedIn: false, device: deviceOf('Household') }));

      expect(router.url).toBe('/');
      expect(landing(body)).not.toBeNull();
      expect(links(body, 'Switch profile')).toEqual(['/profiles']);
      expect(body.textContent).not.toContain('Wren');
    });

    it('offers no picker on the home page of a personal browser', async () => {
      const { body } = await open('/');

      expect(links(body, 'Switch profile')).toEqual([]);
    });

    it('keeps a child’s paired tablet on “Who’s using Parenthesis?”', async () => {
      const { router, body } = await open('/', fakeAuth({ signedIn: false, device: deviceOf('ChildPaired') }));

      expect(router.url.startsWith('/profiles')).toBe(true);
      expect(landing(body)).toBeNull();
    });

    it('keeps the installed app’s own entry: straight to sign-in', async () => {
      displayMode = 'standalone';
      const { router, body } = await open('/');

      expect(router.url).toBe('/sign-in');
      expect(landing(body)).toBeNull();
    });

    it('still sends signed-out visitors of a private page to sign-in', async () => {
      const { router } = await open('/calendar');

      expect(router.url).toBe('/sign-in?returnUrl=%2Fcalendar');
    });
  });

  it('recognizes an installed app by its display mode or iOS home-screen flag', () => {
    const view = (standalone: boolean | undefined, mode: string | null) =>
      ({
        navigator: { standalone },
        matchMedia: (query: string) => ({
          matches: mode !== null && query === `(display-mode: ${mode})`,
        }),
      }) as unknown as Window & { navigator: Navigator & { standalone?: boolean } };

    expect(runningAsInstalledApp(view(undefined, null))).toBe(false);
    expect(runningAsInstalledApp(view(undefined, 'browser'))).toBe(false);
    expect(runningAsInstalledApp(view(undefined, 'standalone'))).toBe(true);
    expect(runningAsInstalledApp(view(true, null))).toBe(true);
    expect(runningAsInstalledApp(null)).toBe(false);
  });
});
