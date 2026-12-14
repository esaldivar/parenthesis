import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { nativeApi } from './native-api';
import { IS_NATIVE_APP, NATIVE_API_ORIGIN, isNativeApp } from './native-app';

const ORIGIN = 'https://api.example.test';

function setUp(native: boolean) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([nativeApi])),
      provideHttpClientTesting(),
      { provide: IS_NATIVE_APP, useValue: native },
      { provide: NATIVE_API_ORIGIN, useValue: ORIGIN },
    ],
  });
  return { http: TestBed.inject(HttpClient), backend: TestBed.inject(HttpTestingController) };
}

describe('nativeApi', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('leaves the website alone: requests stay relative and get no header from here', () => {
    const { http, backend } = setUp(false);
    http.post('/api/auth/login', {}).subscribe();
    const request = backend.expectOne('/api/auth/login').request;
    expect(request.headers.has('X-XSRF-TOKEN')).toBe(false);
  });

  it('in the app, sends API and hub calls to the API origin', () => {
    const { http, backend } = setUp(true);
    http.get('/api/me').subscribe();
    http.post('/hubs/chat/negotiate', {}).subscribe();
    backend.expectOne(`${ORIGIN}/api/me`).flush({});
    backend.expectOne(`${ORIGIN}/hubs/chat/negotiate`).flush({});
  });

  it('in the app, leaves app files and other sites alone', () => {
    const { http, backend } = setUp(true);
    http.get('/i18n/en.json').subscribe();
    http.get('https://other.example.test/api/x').subscribe();
    http.get('/apiary').subscribe();
    backend.expectOne('/i18n/en.json').flush({});
    backend.expectOne('https://other.example.test/api/x').flush({});
    backend.expectOne('/apiary').flush({});
  });

  it('in the app, echoes the token from the antiforgery response on writes only', async () => {
    const { http, backend } = setUp(true);
    const issued = firstValueFrom(http.get('/api/antiforgery'));
    backend.expectOne(`${ORIGIN}/api/antiforgery`).flush(null, { headers: { 'X-XSRF-TOKEN': 'token-1' } });
    await issued;

    http.get('/api/me').subscribe();
    http.post('/api/auth/logout', {}).subscribe();
    expect(backend.expectOne(`${ORIGIN}/api/me`).request.headers.has('X-XSRF-TOKEN')).toBe(false);
    expect(backend.expectOne(`${ORIGIN}/api/auth/logout`).request.headers.get('X-XSRF-TOKEN')).toBe('token-1');
  });

  it('in the app, keeps the last token when a response carries none', async () => {
    const { http, backend } = setUp(true);
    const first = firstValueFrom(http.get('/api/antiforgery'));
    backend.expectOne(`${ORIGIN}/api/antiforgery`).flush(null, { headers: { 'X-XSRF-TOKEN': 'token-1' } });
    await first;
    const second = firstValueFrom(http.get('/api/antiforgery'));
    backend.expectOne(`${ORIGIN}/api/antiforgery`).flush(null);
    await second;

    http.put('/api/me/language', {}).subscribe();
    expect(backend.expectOne(`${ORIGIN}/api/me/language`).request.headers.get('X-XSRF-TOKEN')).toBe('token-1');
  });
});

describe('isNativeApp', () => {
  const global = globalThis as { Capacitor?: unknown };
  afterEach(() => delete global.Capacitor);

  it('is false in a browser', () => {
    expect(isNativeApp()).toBe(false);
  });

  it('is true when the Capacitor runtime reports a native platform', () => {
    global.Capacitor = { isNativePlatform: () => true };
    expect(isNativeApp()).toBe(true);
  });

  it('is false for Capacitor on the web', () => {
    global.Capacitor = { isNativePlatform: () => false };
    expect(isNativeApp()).toBe(false);
  });
});
