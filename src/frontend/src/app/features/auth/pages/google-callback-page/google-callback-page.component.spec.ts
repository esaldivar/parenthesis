import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../app.routes';
import { AuthStore } from '../../../../core/auth/auth.store';
import { Toasts } from '../../../../shared/components/toast/toasts';
import { axeViolations } from '../../../../../testing/axe';
import { fakeAuth } from '../../../../../testing/fake-auth';

// Synthetic people only.
const COMPLETE = '/api/auth/google/complete';

const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ');

function button(within: Element, label: string): HTMLButtonElement {
  const match = [...within.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === label);
  if (!match) throw new Error(`No button "${label}" in: ${text(within)}`);
  return match;
}

describe('Google sign-in callback (#642)', () => {
  let http: HttpTestingController;

  async function arrive(url: string, signedIn = false) {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding()), provideHttpClient(), provideHttpClientTesting(), fakeAuth({ signedIn, families: signedIn ? undefined : [] })],
    });
    http = TestBed.inject(HttpTestingController);
    return RouterTestingHarness.create(url);
  }

  async function settle(harness: RouterTestingHarness) {
    for (let i = 0; i < 3; i++) {
      await harness.fixture.whenStable();
      harness.detectChanges();
    }
  }

  it('signs a linked Google account in, drops the code from the address bar, and goes on to the app', async () => {
    await arrive('/sign-in/google?code=one-time&state=signed-state');
    const adopt = vi.spyOn(TestBed.inject(AuthStore), 'adoptSignIn');
    const complete = await vi.waitFor(() => http.expectOne({ method: 'POST', url: COMPLETE }));
    expect(complete.request.body).toEqual({ code: 'one-time', state: 'signed-state' });
    expect(TestBed.inject(Router).url).not.toContain('one-time');
    complete.flush({ outcome: 'SignedIn', email: 'alex@example.test' });

    await vi.waitFor(() => expect(adopt).toHaveBeenCalled());
    await vi.waitFor(() => expect(TestBed.inject(Router).url).not.toBe('/sign-in/google'));
  });

  it('sends a new Google parent through the same onboarding as an email sign-up', async () => {
    await arrive('/sign-in/google?code=one-time&state=signed-state');
    (await vi.waitFor(() => http.expectOne(COMPLETE))).flush({ outcome: 'Created', email: 'sam@example.test' });
    // No family yet: the app's own guards take the new parent to "Set up your family".
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/welcome'));
  });

  it('asks a new Google parent to agree to the Terms of Service before any account is made (#878)', async () => {
    const harness = await arrive('/sign-in/google?code=one-time&state=signed-state');
    (await vi.waitFor(() => http.expectOne(COMPLETE))).flush({ outcome: 'TermsRequired', email: 'sam@example.test', linkToken: 'pending-signup', termsChanged: false });
    await settle(harness);
    http.match('/api/auth/terms').forEach((r) => r.flush({ version: '2026-12-02' }));
    await settle(harness);
    const page = harness.routeNativeElement!;
    expect(page.querySelector('h1')!.textContent).toContain('Agree to create your account');
    expect(text(page)).toContain('You’re signing up with Google as sam@example.test.');
    expect(page.querySelector('app-terms-agreement [role=status]')).toBeNull();
    const box = page.querySelector<HTMLInputElement>('app-terms-agreement input[type=checkbox]')!;
    expect(box.checked).toBe(false);
    expect(await axeViolations(page)).toEqual([]);

    button(page, 'Create account').click();
    await settle(harness);
    http.expectNone('/api/auth/google/accept-terms');
    expect(text(page)).toContain('Agree to the Terms of Service to create an account.');

    box.click();
    harness.detectChanges();
    button(page, 'Create account').click();
    await settle(harness);
    const accept = http.expectOne('/api/auth/google/accept-terms');
    expect(accept.request.body).toEqual({ linkToken: 'pending-signup', termsVersion: '2026-12-02' });
    accept.flush({ outcome: 'Created', email: 'sam@example.test' });
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/welcome'));
  });

  it('says the terms changed when they did during a Google sign-up, and asks again (#878)', async () => {
    const harness = await arrive('/sign-in/google?code=one-time&state=signed-state');
    (await vi.waitFor(() => http.expectOne(COMPLETE))).flush({ outcome: 'TermsRequired', email: 'sam@example.test', linkToken: 'pending-signup', termsChanged: true });
    await settle(harness);
    http.match('/api/auth/terms').forEach((r) => r.flush({ version: '2027-01-01' }));
    await settle(harness);
    const page = harness.routeNativeElement!;
    expect(page.querySelector('app-terms-agreement [role=status]')!.textContent).toContain('The Terms of Service have changed.');

    page.querySelector<HTMLInputElement>('app-terms-agreement input[type=checkbox]')!.click();
    harness.detectChanges();
    button(page, 'Create account').click();
    await settle(harness);
    http.expectOne('/api/auth/google/accept-terms').flush(
      { title: 'The Terms of Service have changed.', reason: 'terms-changed' },
      { status: 409, statusText: 'Conflict' },
    );
    await settle(harness);
    http.match('/api/auth/terms').forEach((r) => r.flush({ version: '2027-02-01' }));
    await settle(harness);
    expect(page.querySelector<HTMLInputElement>('app-terms-agreement input[type=checkbox]')!.checked).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/sign-in/google');
  });

  it('never links an existing account without its password and an explicit “Link Google”', async () => {
    const harness = await arrive('/sign-in/google?code=one-time&state=signed-state');
    (await vi.waitFor(() => http.expectOne(COMPLETE))).flush({
      outcome: 'LinkRequired',
      email: 'alex@example.test',
      linkToken: 'pending',
      hasPassword: true,
    });
    await settle(harness);
    const page = harness.routeNativeElement!;
    expect(text(page)).toContain('There’s already a Parenthesis account for alex@example.test');
    expect(text(page)).toContain('Nothing is linked until you confirm.');
    expect(await axeViolations(page)).toEqual([]);

    const input = page.querySelector<HTMLInputElement>('input[type=password]')!;
    input.value = 'synthetic-password';
    input.dispatchEvent(new Event('input'));
    button(page, 'Continue').click();
    const password = http.expectOne('/api/auth/google/link/password');
    expect(password.request.body).toEqual({ linkToken: 'pending', password: 'synthetic-password' });
    password.flush({ outcome: 'ConfirmLink', email: 'alex@example.test', linkToken: 'proven' });
    await settle(harness);

    expect(text(page)).toContain('You’ll be able to sign in with alex@example.test');
    expect(await axeViolations(page)).toEqual([]);
    button(page, 'Link Google').click();
    const confirm = http.expectOne('/api/auth/google/link/confirm');
    expect(confirm.request.body).toEqual({ linkToken: 'proven' });
    confirm.flush({ outcome: 'Linked', email: 'alex@example.test' });
    await vi.waitFor(() => expect(TestBed.inject(Router).url).not.toBe('/sign-in/google'));
  });

  it('says when the password is wrong, and offers the emailed link instead', async () => {
    const harness = await arrive('/sign-in/google?code=one-time&state=signed-state');
    (await vi.waitFor(() => http.expectOne(COMPLETE))).flush({
      outcome: 'LinkRequired',
      email: 'alex@example.test',
      linkToken: 'pending',
      hasPassword: true,
    });
    await settle(harness);
    const page = harness.routeNativeElement!;
    const input = page.querySelector<HTMLInputElement>('input[type=password]')!;
    input.value = 'wrong';
    input.dispatchEvent(new Event('input'));
    button(page, 'Continue').click();
    http.expectOne('/api/auth/google/link/password').flush({ title: "That password isn't right." }, { status: 401, statusText: 'Unauthorized' });
    await settle(harness);
    expect(page.querySelector('[role=alert]')!.textContent).toContain("That password isn't right.");

    button(page, 'Email me a link').click();
    const email = http.expectOne('/api/auth/google/link/email');
    expect(email.request.body).toEqual({ linkToken: 'pending' });
    email.flush(null, { status: 202, statusText: 'Accepted' });
    await settle(harness);
    expect(text(page)).toContain('Check your email.');
  });

  it('offers only the emailed link to an account without a password', async () => {
    const harness = await arrive('/sign-in/google?code=one-time&state=signed-state');
    (await vi.waitFor(() => http.expectOne(COMPLETE))).flush({
      outcome: 'LinkRequired',
      email: 'alex@example.test',
      linkToken: 'pending',
      hasPassword: false,
    });
    await settle(harness);
    const page = harness.routeNativeElement!;
    expect(page.querySelector('input[type=password]')).toBeNull();
    expect(text(page)).toContain('This account has no password');
  });

  it('explains a cancelled Google page without calling the API', async () => {
    const harness = await arrive('/sign-in/google?error=access_denied&state=signed-state');
    await settle(harness);
    expect(harness.routeNativeElement!.querySelector('[role=alert]')!.textContent).toContain('Google sign-in was cancelled.');
    expect(await axeViolations(harness.routeNativeElement!)).toEqual([]);
    http.expectNone(COMPLETE);
  });

  it('shows why a sign-in was refused, such as an unverified Google email', async () => {
    const harness = await arrive('/sign-in/google?code=one-time&state=signed-state');
    (await vi.waitFor(() => http.expectOne(COMPLETE))).flush(
      { title: "Google hasn't verified this email address.", detail: 'Verify the address with Google, or sign in with your email and password.' },
      { status: 403, statusText: 'Forbidden' },
    );
    await settle(harness);
    expect(text(harness.routeNativeElement!)).toContain("Google hasn't verified this email address.");
    expect(harness.routeNativeElement!.querySelector('a[href="/sign-in"]')).toBeTruthy();
  });

  it('returns a signed-in parent who linked Google to Settings', async () => {
    await arrive('/sign-in/google?code=one-time&state=signed-state', true);
    const shown = vi.spyOn(TestBed.inject(Toasts), 'show');
    (await vi.waitFor(() => http.expectOne(COMPLETE))).flush({ outcome: 'Linked', email: 'alex@example.test' });
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/settings'));
    expect(shown).toHaveBeenCalledWith(expect.stringContaining('Google is linked.'));
  });
});
