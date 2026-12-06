import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { bypassServiceWorkerForWrites } from './bypass-service-worker';

describe('bypassServiceWorkerForWrites', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([bypassServiceWorkerForWrites])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('sends uploads and other writes past the service worker, which empties file bodies on iPhone Safari (#847)', () => {
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'IMG_5693.jpeg', { type: 'image/jpeg' });
    http.post('/api/families/f/shared-funds/1/contributions', photo).subscribe();
    http.put('/api/things/1', { a: 1 }).subscribe();
    http.delete('/api/things/1').subscribe();
    const upload = backend.expectOne('/api/families/f/shared-funds/1/contributions');
    expect(upload.request.headers.get('ngsw-bypass')).toBe('true');
    expect(upload.request.body).toBe(photo);
    expect(backend.expectOne({ method: 'PUT' }).request.headers.get('ngsw-bypass')).toBe('true');
    expect(backend.expectOne({ method: 'DELETE' }).request.headers.get('ngsw-bypass')).toBe('true');
  });

  it('leaves reads to the service worker', () => {
    http.get('/api/me').subscribe();
    expect(backend.expectOne('/api/me').request.headers.has('ngsw-bypass')).toBe(false);
  });
});
