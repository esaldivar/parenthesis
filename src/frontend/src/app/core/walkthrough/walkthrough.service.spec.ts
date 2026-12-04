import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthStore } from '../auth/auth.store';
import { fakeAuth } from '../../../testing/fake-auth';
import { Walkthrough } from './walkthrough.service';

// Synthetic family only.
const FAMILY = '/api/families/family-1';

/** Navigation items the tour points at, laid out (jsdom has no layout, so each reports a size). */
function navigation(targets: readonly string[]): HTMLElement[] {
  return targets.map((target) => {
    const link = document.createElement('a');
    link.href = '#';
    link.dataset['tour'] = target;
    link.getBoundingClientRect = () => ({ top: 10, left: 10, width: 120, height: 40, right: 130, bottom: 50, x: 10, y: 10, toJSON: () => ({}) }) as DOMRect;
    document.body.append(link);
    return link;
  });
}

describe('Walkthrough (#817)', () => {
  let tour: Walkthrough;
  let http: HttpTestingController;
  let auth: AuthStore;
  let links: HTMLElement[];

  function setUp(walkthrough: 'Completed' | 'Skipped' | null = null) {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), fakeAuth()],
    });
    tour = TestBed.inject(Walkthrough);
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthStore);
    auth.user.update((u) => u && { ...u, walkthrough });
    links = navigation(['calendar', 'messages', 'records', 'essentials', 'memories']);
  }

  afterEach(() => {
    document.querySelectorAll('[data-tour]').forEach((e) => e.remove());
  });

  async function settle() {
    await Promise.resolve();
    await new Promise((r) => setTimeout(r));
  }

  function family(parents: number) {
    http.expectOne(FAMILY).flush({
      id: 'family-1',
      name: 'Rivera Family',
      timeZone: 'America/Chicago',
      createdAt: '2026-11-01T00:00:00Z',
      members: Array.from({ length: parents }, (_, i) => ({ membershipId: `m${i}`, displayName: i ? 'Sam' : 'Alex', role: 'Parent', joinedAt: '2026-11-01T00:00:00Z', isYou: i === 0 })),
    });
  }

  it('starts on a parent’s first sign-in once the home page is ready, at Calendar', async () => {
    setUp();
    tour.homeReady();
    await settle();
    family(1);
    expect(tour.active()).toBe(true);
    expect(tour.stops().map((s) => s.target)).toEqual(['calendar', 'messages', 'records', 'essentials', 'memories']);
    expect(tour.stop()?.target).toBe('calendar');
  });

  it('doesn’t start again for a parent who finished or skipped it, on this or any device', () => {
    setUp('Skipped');
    tour.homeReady();
    expect(tour.active()).toBe(false);
    http.expectNone(FAMILY);
  });

  it('leaves out a stop whose destination isn’t available to this parent, and carries on', async () => {
    setUp();
    links[1].remove(); // No Messages for this parent.
    tour.homeReady();
    await settle();
    family(1);
    expect(tour.stops().map((s) => s.target)).toEqual(['calendar', 'records', 'essentials', 'memories']);
  });

  it('Skip closes at once, saves it on the account and returns focus', async () => {
    setUp();
    links[0].focus();
    tour.homeReady();
    await settle();
    family(1);
    tour.skip();
    expect(tour.active()).toBe(false);
    TestBed.inject(ApplicationRef).tick(); // Focus returns once the page isn't inert any more.
    expect(document.activeElement).toBe(links[0]);
    const saved = http.expectOne({ method: 'PUT', url: '/api/me/walkthrough' });
    expect(saved.request.body).toEqual({ outcome: 'Skipped' });
    saved.flush({ ...auth.user(), walkthrough: 'Skipped' });
    expect(auth.user()?.walkthrough).toBe('Skipped');

    tour.homeReady(); // A later visit to the home page.
    expect(tour.active()).toBe(false);
  });

  it('Next moves through the stops and the last one finishes; it can be replayed from Help afterwards', async () => {
    setUp();
    tour.homeReady();
    await settle();
    family(2);
    for (let i = 0; i < 4; i++) tour.next();
    expect(tour.last()).toBe(true);
    expect(tour.offerInvite()).toBe(false); // A co-parent is already connected.
    tour.next();
    expect(tour.active()).toBe(false);
    http.expectOne({ method: 'PUT', url: '/api/me/walkthrough' }).flush({});
    expect(auth.user()?.walkthrough).toBe('Completed');

    await TestBed.inject(Router).navigateByUrl('/');
    await tour.replay();
    await settle();
    family(2);
    expect(tour.active()).toBe(true);
    expect(tour.index()).toBe(0);
  });

  it('offers “Invite a co-parent” only without a co-parent, and it opens Settings at the invitation', async () => {
    setUp();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    tour.homeReady();
    await settle();
    family(1);
    await settle();
    expect(tour.offerInvite()).toBe(true);
    await tour.invite();
    expect(tour.active()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/settings'], { fragment: 'co-parent' });
    http.expectOne('/api/me/walkthrough').flush({});
  });

  it('a replay from another page goes home first, where the tour runs', async () => {
    setUp('Completed');
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/calendar');
    await tour.replay();
    expect(navigate).toHaveBeenCalledWith('/');
    expect(tour.active()).toBe(false);
    tour.homeReady(); // The home page finished loading.
    await settle();
    family(2);
    expect(tour.active()).toBe(true);
  });
});
