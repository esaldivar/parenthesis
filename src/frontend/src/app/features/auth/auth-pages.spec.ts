import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { axeViolations } from '../../../testing/axe';
import { fakeAuth } from '../../../testing/fake-auth';
import { AuthStore } from '../../core/auth/auth.store';
import { Walkthrough } from '../../core/walkthrough/walkthrough.service';

describe('auth and onboarding routes', () => {
  async function open(url: string, auth = fakeAuth({ signedIn: false })) {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding()), provideHttpClient(), provideHttpClientTesting(), auth],
    });
    const harness = await RouterTestingHarness.create(url);
    return { harness, http: TestBed.inject(HttpTestingController), body: document.body };
  }

  const routerOf = (harness: RouterTestingHarness) => harness.fixture.debugElement.injector.get(Router);

  const text = (body: HTMLElement) => body.querySelector('main')!.textContent!.replace(/\s+/g, ' ');

  async function type(harness: RouterTestingHarness, selector: string, value: string) {
    const input = harness.routeNativeElement!.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    harness.fixture.detectChanges();
  }

  async function settle(harness: RouterTestingHarness) {
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
  }

  /** Answers the sign-up page's Terms of Service version request (#878) and, unless told not to, ticks the box. */
  async function agree(harness: RouterTestingHarness, http: HttpTestingController, tick = true) {
    http.match('/api/auth/terms').forEach((request) => request.flush({ version: '2026-12-02' }));
    await settle(harness);
    if (tick) {
      harness.routeNativeElement!.querySelector<HTMLInputElement>('app-terms-agreement input[type=checkbox]')!.click();
      harness.fixture.detectChanges();
    }
  }

  async function fillRegister(harness: RouterTestingHarness) {
    await type(harness, 'input[autocomplete=name]', 'Alex Rivera');
    await type(harness, 'input[type=email]', 'alex@example.test');
    await type(harness, 'input[formcontrolname=password]', 'twelve chars ok');
    await type(harness, 'input[formcontrolname=confirmPassword]', 'twelve chars ok');
  }

  describe('help and support', () => {
    it('offers public help, sends support requests, and confirms only after success', async () => {
      const { harness, body, http } = await open('/sign-in');
      http.expectOne('/api/auth/google/available').flush({ available: false });
      expect(body.querySelector('main a[href="/help"]')?.textContent?.trim()).toBe('Get help');

      await harness.navigateByUrl('/help');

      expect(routerOf(harness).url).toBe('/help');
      expect(body.querySelector('h1')?.textContent).toBe('Help & Support');
      expect(Array.from(body.querySelectorAll('summary'), (item) => item.textContent?.trim())).toEqual([
        'How do I sign in or recover my account?',
        'How do I invite my co-parent?',
        'How do I find a shared calendar event?',
      ]);
      const email = 'support@parenthesisfamily.com';
      expect(body.querySelector(`a[href="mailto:${email}"]`)?.textContent?.trim()).toBe(email);
      const contact = Array.from(body.querySelectorAll('button')).find((button) => button.textContent?.trim() === 'Contact Support')!;
      contact.click();
      await settle(harness);
      const dialog = body.querySelector('[role="dialog"]')!;
      expect(dialog.querySelector('app-logo img')?.getAttribute('src')).toBe('/brand/parenthesis-icon.svg');

      dialog.querySelector<HTMLInputElement>('#support-email')!.value = 'parent@example.test';
      dialog.querySelector<HTMLTextAreaElement>('#support-message')!.value = 'I need help finding an event.';
      const form = dialog.querySelector('form')!;
      form.requestSubmit();
      const failed = http.expectOne('/api/support');
      expect(failed.request.body).toEqual({
        replyEmail: 'parent@example.test',
        message: 'I need help finding an event.',
      });
      failed.flush(null, { status: 500, statusText: 'Server Error' });
      await settle(harness);
      expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('Try again');
      expect(form.querySelector('textarea')?.value).toBe('I need help finding an event.');

      form.requestSubmit();
      http.expectOne('/api/support').flush(null, { status: 204, statusText: 'No Content' });
      await settle(harness);
      expect(dialog.querySelector('[role="status"]')?.textContent).toContain('We received your support request.');
      expect(dialog.querySelector('form')).toBeNull();
      expect(dialog.querySelector('button')?.textContent?.trim()).toBe('Close');
      http.verify();
    });

    it('offers the website walkthrough to a signed-in parent with a family only, and replays it from Help (#817)', async () => {
      const { harness, body } = await open('/help');
      const walkthroughButton = () =>
        Array.from(body.querySelectorAll('button')).find((button) => button.textContent?.trim() === 'Website walkthrough');
      expect(walkthroughButton()).toBeUndefined();

      const auth = TestBed.inject(AuthStore);
      auth.user.set({ id: 'user-1', email: 'alex@example.test', displayName: 'Alex Rivera', walkthrough: 'Completed' });
      auth.status.set('signed-in');
      auth.families.set([]);
      await settle(harness);
      // Still setting up a family: the tour only runs inside one, so there is nothing to replay yet.
      expect(walkthroughButton()).toBeUndefined();

      auth.families.set([{ id: 'family-1', name: 'Rivera Family', timeZone: 'America/Chicago', role: 'Parent' }]);
      await settle(harness);
      const replay = vi.spyOn(TestBed.inject(Walkthrough), 'replay').mockResolvedValue();
      expect(body.querySelector('#help-walkthrough')?.textContent).toBe('Tour the website');
      walkthroughButton()!.click();
      expect(replay).toHaveBeenCalled();
      expect(await axeViolations(harness.routeNativeElement!)).toEqual([]);
    });
  });

  describe('guards', () => {
    it('sends signed-out visitors to sign-in and remembers where they were going', async () => {
      const { harness, body } = await open('/settings');

      expect(routerOf(harness).url).toBe('/sign-in?returnUrl=%2Fsettings');
      expect(body.querySelector('h1')!.textContent).toBe('Sign in');
    });

    it('sends a signed-in parent without a family to set one up', async () => {
      const { body } = await open('/', fakeAuth({ families: [] }));

      expect(text(body)).toContain('Set up your family space');
    });

    it('keeps signed-in users away from the sign-in page', async () => {
      const { body } = await open('/sign-in', fakeAuth());

      expect(text(body)).toContain('Today');
    });
  });

  describe('sign in', () => {
    it('explains a failed sign-in without saying which part was wrong', async () => {
      const { harness, body } = await open('/sign-in');
      const store = TestBed.inject(AuthStore) as unknown as { signIn: () => Promise<void> };
      store.signIn = () => Promise.reject(new HttpErrorResponse({ status: 401 }));

      await type(harness, 'input[type=email]', 'alex@example.test');
      await type(harness, 'input[type=password]', 'not the password');
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);

      const alert = body.querySelector('[role=alert]')!.textContent!;
      expect(alert).toContain('couldn’t sign you in with that email and password');
      expect(alert).toContain('confirm your email first');
    });

    it('only returns to in-app paths after signing in', async () => {
      const { harness } = await open('/sign-in?returnUrl=%2F%2Fevil.example');
      const store = TestBed.inject(AuthStore) as unknown as { signIn: () => Promise<void>; shouldOfferSharedSetup: () => Promise<boolean> };
      store.signIn = async () => undefined;
      store.shouldOfferSharedSetup = async () => false;
      const navigated: string[] = [];
      const router = routerOf(harness);
      router.navigateByUrl = (async (url: string) => navigated.push(url)) as never;

      await type(harness, 'input[type=email]', 'alex@example.test');
      await type(harness, 'input[type=password]', 'correct horse battery staple');
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);

      expect(navigated).toEqual(['/']);
    });

    it('treats a backslash return URL as leaving the app', async () => {
      const { harness } = await open('/sign-in?returnUrl=%2F%5Cevil.example');
      const store = TestBed.inject(AuthStore) as unknown as { signIn: () => Promise<void>; shouldOfferSharedSetup: () => Promise<boolean> };
      store.signIn = async () => undefined;
      store.shouldOfferSharedSetup = async () => false;
      const navigated: string[] = [];
      const router = routerOf(harness);
      router.navigateByUrl = (async (url: string) => navigated.push(url)) as never;

      await type(harness, 'input[type=email]', 'alex@example.test');
      await type(harness, 'input[type=password]', 'correct horse battery staple');
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);

      expect(navigated).toEqual(['/']);
    });

    it('asks “Is this a shared family device?” after signing in, keeping where the parent was heading (#153)', async () => {
      const { harness } = await open('/sign-in?returnUrl=%2Fcalendar');
      const store = TestBed.inject(AuthStore) as unknown as { signIn: () => Promise<void>; shouldOfferSharedSetup: () => Promise<boolean> };
      store.signIn = async () => undefined;
      store.shouldOfferSharedSetup = async () => true;
      const navigated: unknown[] = [];
      const router = routerOf(harness);
      router.navigate = (async (commands: unknown[], extras: unknown) => navigated.push([commands, extras])) as never;

      await type(harness, 'input[type=email]', 'alex@example.test');
      await type(harness, 'input[type=password]', 'correct horse battery staple');
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);

      expect(navigated).toEqual([[['/shared-device/setup'], { queryParams: { returnUrl: '/calendar' } }]]);
    });
  });

  describe('register', () => {
    it('shows the API’s field errors next to the right field', async () => {
      const { harness, http, body } = await open('/register');

      await type(harness, 'input[autocomplete=name]', 'Alex Rivera');
      await type(harness, 'input[type=email]', 'alex@example.test');
      await type(harness, 'input[formcontrolname=password]', 'twelve chars ok');
      await type(harness, 'input[formcontrolname=confirmPassword]', 'twelve chars ok');
      await agree(harness, http);
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);
      http.expectOne('/api/auth/register').flush(
        { title: 'One or more validation errors occurred.', errors: { password: ['Passwords must be at least 12 characters.'] } },
        { status: 400, statusText: 'Bad Request' },
      );
      await settle(harness);

      expect(text(body)).toContain('Passwords must be at least 12 characters.');
      expect(body.querySelector('[role=alert]')).toBeNull();
    });

    it('explains an invite-only site and who to ask', async () => {
      const { harness, http, body } = await open('/register');

      await type(harness, 'input[autocomplete=name]', 'Alex Rivera');
      await type(harness, 'input[type=email]', 'alex@example.test');
      await type(harness, 'input[formcontrolname=password]', 'twelve chars ok');
      await type(harness, 'input[formcontrolname=confirmPassword]', 'twelve chars ok');
      await agree(harness, http);
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);
      http.expectOne('/api/auth/register').flush(
        {
          title: 'Sign-up here is by invitation only.',
          detail: 'This is a test site. Ask the Parenthesis team to add your email address.',
        },
        { status: 403, statusText: 'Forbidden' },
      );
      await settle(harness);

      expect(body.querySelector('[role=alert]')!.textContent!.trim()).toBe(
        'Sign-up here is by invitation only. This is a test site. Ask the Parenthesis team to add your email address.',
      );
    });

    it('checks password length before calling the API', async () => {
      const { harness, http, body } = await open('/register');

      await type(harness, 'input[autocomplete=name]', 'Alex Rivera');
      await type(harness, 'input[type=email]', 'alex@example.test');
      await type(harness, 'input[formcontrolname=password]', 'short');
      await type(harness, 'input[formcontrolname=confirmPassword]', 'short');
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);

      http.expectNone('/api/auth/register');
      expect(text(body)).toContain('Use at least 12 characters.');
    });

    it('is for parents and asks for the password twice', async () => {
      const { harness, http, body } = await open('/register');

      expect(body.querySelector('h1')!.textContent).toBe('Create your Parenthesis account');
      await type(harness, 'input[autocomplete=name]', 'Alex Rivera');
      await type(harness, 'input[type=email]', 'alex@example.test');
      await type(harness, 'input[formcontrolname=password]', 'twelve chars ok');
      await type(harness, 'input[formcontrolname=confirmPassword]', 'twelve chars no');
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);

      http.expectNone('/api/auth/register');
      expect(text(body)).toContain('The passwords don’t match.');
    });

    it('needs the Terms of Service box ticked before signing up, and sends the version agreed to (#878)', async () => {
      const { harness, http, body } = await open('/register');
      await fillRegister(harness);
      await agree(harness, http, false);
      const page = harness.routeNativeElement!;
      const box = page.querySelector<HTMLInputElement>('app-terms-agreement input[type=checkbox]')!;
      const link = page.querySelector<HTMLAnchorElement>('app-terms-agreement a')!;
      expect(box.checked).toBe(false);
      expect(link.getAttribute('href')).toBe('/terms');
      expect(link.target).toBe('_blank');
      expect(link.textContent!.replace(/\s+/g, ' ').trim()).toBe('Terms of Service (opens in a new tab)');

      page.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);
      http.expectNone('/api/auth/register');
      expect(text(body)).toContain('Agree to the Terms of Service to create an account.');
      expect(box.getAttribute('aria-invalid')).toBe('true');
      expect(document.getElementById(box.getAttribute('aria-describedby')!)!.textContent).toContain('Agree to the Terms');
      expect(document.activeElement).toBe(box);
      expect(await axeViolations(page)).toEqual([]);

      box.click();
      harness.fixture.detectChanges();
      expect(text(body)).not.toContain('Agree to the Terms of Service to create an account.');
      page.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);
      const register = http.expectOne('/api/auth/register');
      expect(register.request.body).toEqual(expect.objectContaining({ email: 'alex@example.test', termsVersion: '2026-12-02' }));
    });

    it('uses the same agreement for “Continue with Google” on the sign-up page (#878)', async () => {
      const { harness, http, body } = await open('/register');
      http.expectOne('/api/auth/google/available').flush({ available: true });
      await agree(harness, http, false);
      const google = () => [...harness.routeNativeElement!.querySelectorAll('button')].find((b) => b.textContent!.includes('Continue with Google'))!;

      google().click();
      await settle(harness);
      http.expectNone('/api/auth/google/start');
      expect(text(body)).toContain('Agree to the Terms of Service to create an account.');

      harness.routeNativeElement!.querySelector<HTMLInputElement>('app-terms-agreement input[type=checkbox]')!.click();
      harness.fixture.detectChanges();
      google().click();
      await settle(harness);
      const start = http.expectOne('/api/auth/google/start');
      expect(start.request.body).toEqual({ intent: 'SignIn', language: 'en', termsVersion: '2026-12-02' });
    });

    it('asks to agree again when the terms changed during sign-up (#878)', async () => {
      const { harness, http, body } = await open('/register');
      await fillRegister(harness);
      await agree(harness, http);
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);
      http.expectOne('/api/auth/register').flush(
        { title: 'The Terms of Service have changed.', reason: 'terms-changed', termsVersion: '2027-01-01' },
        { status: 409, statusText: 'Conflict' },
      );
      await settle(harness);
      http.expectOne('/api/auth/terms').flush({ version: '2027-01-01' });
      await settle(harness);

      const box = harness.routeNativeElement!.querySelector<HTMLInputElement>('app-terms-agreement input[type=checkbox]')!;
      expect(box.checked).toBe(false);
      expect(body.querySelector('app-terms-agreement [role=status]')!.textContent).toContain('The Terms of Service have changed.');

      box.click();
      harness.fixture.detectChanges();
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);
      expect(http.expectOne('/api/auth/register').request.body.termsVersion).toBe('2027-01-01');
    });

    it('says no account was made when the agreement could not be saved (#878)', async () => {
      const { harness, http, body } = await open('/register');
      await fillRegister(harness);
      await agree(harness, http);
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(harness);
      http.expectOne('/api/auth/register').flush(
        {
          title: "Your account wasn't created.",
          detail: "Parenthesis couldn't save your agreement to the Terms of Service. Nothing was kept; try again.",
        },
        { status: 503, statusText: 'Service Unavailable' },
      );
      await settle(harness);

      expect(body.querySelector('[role=alert]')!.textContent).toContain("Your account wasn't created.");
    });

    it('keeps an invitation from a "sign up to join" email and takes it off the address bar', async () => {
      localStorage.clear();
      const { harness, body } = await open('/register?token=invite-123');
      await settle(harness);

      expect(text(body)).toContain('You’ve been invited to join your co-parent’s family');
      expect(routerOf(harness).url).toBe('/register');
      expect(localStorage.getItem('parenthesis.pendingInvitation')).toContain('invite-123');
      localStorage.clear();
    });
  });

  describe('confirm email', () => {
    it('confirms with the token from the link and removes it from the address bar', async () => {
      const { harness, http, body } = await open('/confirm-email?userId=u1&token=abc');

      const request = http.expectOne('/api/auth/confirm-email');
      expect(request.request.body).toEqual({ userId: 'u1', token: 'abc' });
      request.flush(null, { status: 204, statusText: 'No Content' });
      await settle(harness);

      expect(text(body)).toContain('Your email is confirmed');
      expect(routerOf(harness).url).toBe('/confirm-email');
    });

    it('explains an invalid or expired link', async () => {
      const { harness, http, body } = await open('/confirm-email?userId=u1&token=used');

      http.expectOne('/api/auth/confirm-email').flush({ title: 'This link is invalid or has expired.' }, { status: 400, statusText: 'Bad Request' });
      await settle(harness);

      expect(text(body)).toContain('This link is invalid or has expired.');
    });
  });

  describe('forgot password', () => {
    it('gives the same answer whether or not the account exists', async () => {
      const { harness, http, body } = await open('/forgot-password');

      await type(harness, 'input[type=email]', 'nobody@example.test');
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
      http.expectOne('/api/auth/forgot-password').flush(null, { status: 202, statusText: 'Accepted' });
      await settle(harness);

      expect(text(body)).toContain('If there’s an account for that email, a reset link is on its way.');
    });
  });

  describe('reset password', () => {
    const link = '/reset-password?email=alex%40example.test&token=one-time';

    async function submitPassword(harness: RouterTestingHarness, password: string) {
      await type(harness, 'input[formcontrolname=password]', password);
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
    }

    it('saves the new password with the link’s token and takes the token off the address bar', async () => {
      const { harness, http, body } = await open(link);
      await settle(harness);
      expect(routerOf(harness).url).toBe('/reset-password');

      await submitPassword(harness, 'a new long password');
      const request = http.expectOne('/api/auth/reset-password');
      expect(request.request.body).toEqual({ email: 'alex@example.test', token: 'one-time', password: 'a new long password' });
      request.flush(null, { status: 204, statusText: 'No Content' });
      await settle(harness);

      expect(body.querySelector('[role=status]')!.textContent).toContain('Your password has been changed. Other devices have been signed out.');
      expect(body.querySelector('a[href="/sign-in"]')).not.toBeNull();
    });

    it('checks the length before calling the API', async () => {
      const { harness, http, body } = await open(link);

      await submitPassword(harness, 'too short');
      await settle(harness);

      http.expectNone('/api/auth/reset-password');
      expect(text(body)).toContain('Use at least 12 characters.');
    });

    it('shows the API’s password rules next to the field', async () => {
      const { harness, http, body } = await open(link);

      await submitPassword(harness, 'twelve chars ok');
      http.expectOne('/api/auth/reset-password').flush(
        { title: 'One or more validation errors occurred.', errors: { password: ['Passwords must have at least one digit.'] } },
        { status: 400, statusText: 'Bad Request' },
      );
      await settle(harness);

      expect(text(body)).toContain('Passwords must have at least one digit.');
      expect(body.querySelector('[role=alert]')).toBeNull();
    });

    it('explains a used or expired link and offers a new one', async () => {
      const { harness, http, body } = await open(link);

      await submitPassword(harness, 'twelve chars ok');
      http.expectOne('/api/auth/reset-password').flush({ title: 'Invalid token.' }, { status: 400, statusText: 'Bad Request' });
      await settle(harness);

      expect(body.querySelector('[role=alert]')!.textContent).toContain('This link is invalid or has expired.');
      expect(body.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    });

    it('treats a link without its email or token as invalid', async () => {
      const { body } = await open('/reset-password?token=one-time');

      expect(body.querySelector('[role=alert]')!.textContent).toContain('This link is invalid or has expired.');
      expect(body.querySelector('form')).toBeNull();
    });

    it('keeps the form and says what went wrong when the server fails', async () => {
      const { harness, http, body } = await open(link);

      await submitPassword(harness, 'twelve chars ok');
      http.expectOne('/api/auth/reset-password').flush({ title: 'Server error' }, { status: 500, statusText: 'Server Error' });
      await settle(harness);

      expect(body.querySelector('[role=alert]')).not.toBeNull();
      expect(body.querySelector('form')).not.toBeNull();
      expect(body.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false);
    });
  });

  it.each(['/sign-in', '/register', '/forgot-password', '/check-email', '/reset-password?email=alex%40example.test&token=t'])(
    'has no automatically detectable accessibility issues at %s',
    async (url) => {
      const { body } = await open(url);

      expect(await axeViolations(body)).toEqual([]);
    },
  );
});
