import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { OPEN_EXTERNAL } from '../../../../core/navigation/open-external';
import { IS_NATIVE_APP } from '../../../../core/native/native-app';
import { axeViolations } from '../../../../../testing/axe';
import { GoogleSignInButton } from './google-sign-in-button.component';

describe('Continue with Google (#642)', () => {
  let http: HttpTestingController;
  let opened: string[];

  async function render(available: boolean) {
    opened = [];
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: OPEN_EXTERNAL, useValue: (url: string) => opened.push(url) }],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(GoogleSignInButton);
    fixture.detectChanges();
    http.expectOne('/api/auth/google/available').flush({ available });
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('isn’t offered in the iOS and Android apps yet, and doesn’t ask the server (ADR-0011)', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: IS_NATIVE_APP, useValue: true }],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(GoogleSignInButton);
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectNone('/api/auth/google/available');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('isn’t offered when the server has no Google sign-in set up', async () => {
    const fixture = await render(false);
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('says what Google shares, then opens Google’s page for a sign-in', async () => {
    const fixture = await render(true);
    const element: HTMLElement = fixture.nativeElement;
    const button = element.querySelector('button')!;
    expect(button.textContent).toContain('Continue with Google');
    expect(element.textContent).toContain('only your name and email address');
    expect(await axeViolations(element)).toEqual([]);

    button.click();
    const start = http.expectOne({ method: 'POST', url: '/api/auth/google/start' });
    expect(start.request.body).toEqual({ intent: 'SignIn', language: 'en' });
    start.flush({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=s' });
    await fixture.whenStable();
    expect(opened).toEqual(['https://accounts.google.com/o/oauth2/v2/auth?state=s']);
  });
});
