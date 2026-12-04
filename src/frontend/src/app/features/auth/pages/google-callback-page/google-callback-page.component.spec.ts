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
