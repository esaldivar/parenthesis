import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../app.routes';
import { axeViolations } from '../../../../../testing/axe';
import { fakeAuth } from '../../../../../testing/fake-auth';

// Synthetic people only.
const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ');

describe('Link Google from the emailed link (#642)', () => {
  let http: HttpTestingController;

  async function arrive(url: string) {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding()), provideHttpClient(), provideHttpClientTesting(), fakeAuth({ signedIn: false })],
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

  it('shows which Google account would be linked and links it only on “Link Google”, without signing in', async () => {
    const harness = await arrive('/link-google?token=emailed-token');
    const details = await vi.waitFor(() => http.expectOne('/api/auth/google/link/email-details'));
    expect(details.request.body).toEqual({ token: 'emailed-token' });
    expect(TestBed.inject(Router).url).toBe('/link-google');
    details.flush({ outcome: 'ConfirmLink', email: 'alex.google@example.test' });
    await settle(harness);
    const page = harness.routeNativeElement!;
    expect(text(page)).toContain('alex.google@example.test');
    http.expectNone('/api/auth/google/link/email-confirm');
    expect(await axeViolations(page)).toEqual([]);

    [...page.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Link Google')!.click();
    const confirm = http.expectOne('/api/auth/google/link/email-confirm');
    expect(confirm.request.body).toEqual({ token: 'emailed-token' });
    confirm.flush({ outcome: 'Linked', email: 'alex.google@example.test' });
    await settle(harness);
    expect(text(page)).toContain('Google is linked. Sign in with Google next time.');
    expect(page.querySelector('a[href="/sign-in"]')).toBeTruthy();
  });

  it('says when the link has expired or was already used', async () => {
    const harness = await arrive('/link-google?token=spent');
    (await vi.waitFor(() => http.expectOne('/api/auth/google/link/email-details'))).flush(
      { errors: { token: ['This link is invalid, has expired or was already used.'] } },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle(harness);
    expect(harness.routeNativeElement!.querySelector('[role=alert]')!.textContent).toContain('already used');
  });
});
