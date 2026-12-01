import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GoogleSignInStatus } from '../../../../core/api/api';
import { OPEN_EXTERNAL } from '../../../../core/navigation/open-external';
import { axeViolations } from '../../../../../testing/axe';
import { SignInMethods } from './sign-in-methods.component';

// Synthetic people only.
const STATUS = '/api/auth/google';
const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ');
const status = (overrides: Partial<GoogleSignInStatus> = {}): GoogleSignInStatus => ({
  available: true,
  linked: false,
  email: null,
  hasPassword: true,
  canUnlink: false,
  ...overrides,
});

function button(within: Element, label: string): HTMLButtonElement {
  const match = [...within.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === label);
  if (!match) throw new Error(`No button "${label}" in: ${text(within)}`);
  return match;
}

describe('Sign-in methods (#642)', () => {
  let http: HttpTestingController;
  let opened: string[];

  async function render(answer: GoogleSignInStatus) {
    opened = [];
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: OPEN_EXTERNAL, useValue: (url: string) => opened.push(url) }],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SignInMethods);
    fixture.detectChanges();
    http.expectOne(STATUS).flush(answer);
    await settle(fixture);
    return fixture;
  }

  async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
    for (let i = 0; i < 3; i++) {
      await fixture.whenStable();
      fixture.detectChanges();
    }
  }

  it('links Google through Google’s page, as the signed-in parent', async () => {
    const fixture = await render(status());
    const element: HTMLElement = fixture.nativeElement;
    expect(text(element)).toContain('Not linked');
    expect(await axeViolations(element)).toEqual([]);
    button(element, 'Link Google').click();
    const start = http.expectOne('/api/auth/google/start');
    expect(start.request.body).toEqual({ intent: 'Link', language: 'en' });
    start.flush({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=s' });
    await settle(fixture);
    expect(opened).toHaveLength(1);
  });

  it('unlinks Google after confirming, while a password remains', async () => {
    const fixture = await render(status({ linked: true, email: 'alex.google@example.test', canUnlink: true }));
    const element: HTMLElement = fixture.nativeElement;
    expect(text(element)).toContain('Linked: alex.google@example.test');
    button(element, 'Unlink Google').click();
    await settle(fixture);
    expect(text(element)).toContain('Your connected Google Calendar and Google Photos aren’t changed.');
    expect(await axeViolations(element)).toEqual([]);
    button(element.querySelector('.panel')!, 'Unlink Google').click();
    http.expectOne({ method: 'DELETE', url: STATUS }).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    http.expectOne(STATUS).flush(status());
    await settle(fixture);
    expect(text(element)).toContain('Not linked');
  });

  it('won’t unlink Google when it’s the only way to sign in, and offers a password instead', async () => {
    const fixture = await render(status({ linked: true, email: 'sam@example.test', hasPassword: false, canUnlink: false }));
    const element: HTMLElement = fixture.nativeElement;
    const unlink = button(element, 'Unlink Google');
    expect(unlink.disabled).toBe(true);
    expect(text(element)).toContain('Add a password before you unlink it.');
    expect(await axeViolations(element)).toEqual([]);

    const input = element.querySelector<HTMLInputElement>('input[type=password]')!;
    input.value = 'a-long-synthetic-password';
    input.dispatchEvent(new Event('input'));
    button(element, 'Save password').click();
    const add = http.expectOne({ method: 'POST', url: '/api/auth/password' });
    expect(add.request.body).toEqual({ password: 'a-long-synthetic-password' });
    add.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    http.expectOne(STATUS).flush(status({ linked: true, email: 'sam@example.test', canUnlink: true }));
    await settle(fixture);
    expect(button(element, 'Unlink Google').disabled).toBe(false);
  });
});
