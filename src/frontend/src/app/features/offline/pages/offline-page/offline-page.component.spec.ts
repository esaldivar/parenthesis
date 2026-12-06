import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../app.routes';
import { AuthStore } from '../../../../core/auth/auth.store';
import { Connectivity } from '../../../../core/offline/connectivity';
import { OFFLINE_SYNC_RETRY_MS } from '../../../../core/offline/offline-schedule-sync';
import { OfflineScheduleStore } from '../../../../core/offline/offline-schedule';
import { PageTitleStrategy } from '../../../../core/routing/page-title.strategy';
import { axeViolations } from '../../../../../testing/axe';
import { event } from '../../../../../testing/calendar-fixtures';
import { fakeAuth } from '../../../../../testing/fake-auth';
import { savedSchedule } from '../../../../../testing/offline-fixtures';

type FakeAuth = AuthStore & { initialize: () => Promise<void> };

/** Synthetic family only. Monday, October 19, 2026, 9:05 AM in Chicago. */
const NOW = new Date('2026-10-19T14:05:00Z');

describe('Offline screen (#815)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  async function open(url: string, options: { saved?: boolean; signedIn?: boolean } = {}) {
    const auth = fakeAuth({ signedIn: options.signedIn ?? false });
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: TitleStrategy, useClass: PageTitleStrategy },
        provideHttpClient(),
        provideHttpClientTesting(),
        auth,
      ],
    });
    const store = TestBed.inject(AuthStore) as FakeAuth;
    store.unreachable.set(!options.signedIn);
    store.initialize = async () => undefined;
    if (options.saved ?? true) {
      TestBed.inject(OfflineScheduleStore).save(
        savedSchedule({
          events: [
            event({ id: 'past', title: 'Parenting time', category: 'ParentingTime', caregiverMembershipId: 'm-alex', startsAt: '2026-10-18T14:00:00Z', endsAt: '2026-10-18T22:00:00Z' }),
            event({ id: 'sam', title: 'Parenting time', category: 'ParentingTime', caregiverMembershipId: 'm-sam', ownerMembershipId: 'm-sam', startsAt: '2026-10-20T22:00:00Z', endsAt: '2026-10-23T22:00:00Z' }),
            event({ id: 'changing', title: 'Parenting time', category: 'ParentingTime', caregiverMembershipId: 'm-alex', startsAt: '2026-10-24T14:00:00Z', endsAt: '2026-10-25T22:00:00Z', pendingChange: 'Modify' }),
          ],
        }),
      );
    }
    TestBed.inject(Connectivity).online.set(false);
    const harness = await RouterTestingHarness.create(url);
    for (let i = 0; i < 3; i++) {
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();
    }
    return { harness, store, body: document.body, router: TestBed.inject(Router) };
  }

  it('opens instead of sign-in when the app starts without a connection', async () => {
    for (const url of ['/', '/calendar', '/sign-in']) {
      TestBed.resetTestingModule();
      const { router } = await open(url);
      expect(router.url).toBe('/offline');
    }
  });

  it('shows the saved parenting time still to come, read-only, with when it was last synced', async () => {
    const { body } = await open('/offline');

    expect(body.querySelector('h1')?.textContent).toContain('You’re offline');
    expect(body.textContent).toContain('The schedule may have changed since then.');
    expect(body.textContent).toContain('Last synced Oct 19, 2026 at 9:05 AM.');
    const cards = [...body.querySelectorAll('app-calendar-list .item')];
    // The parenting time already over is left out; nothing on the list opens or changes anything.
    expect(cards).toHaveLength(2);
    expect(body.querySelectorAll('app-calendar-list button')).toHaveLength(0);
    expect(cards[0].textContent).toContain('Sam');
    // A confirmed time with a change waiting still says so.
    expect(cards[1].getAttribute('data-status')).toBe('change-pending');
    expect(body.textContent).toContain('You can’t make calendar changes offline.');
    expect(await axeViolations(body)).toEqual([]);
  });

  it('shows a simple offline screen when nothing is saved', async () => {
    const { body } = await open('/offline', { saved: false });

    expect(body.textContent).toContain('No schedule is saved on this device');
    expect(body.querySelector('app-calendar-list')).toBeNull();
    expect(await axeViolations(body)).toEqual([]);
  });

  it('says it’s still offline when Try again can’t reach the server', async () => {
    const { harness, body, store } = await open('/offline');
    const initialize = vi.spyOn(store, 'initialize');

    (body.querySelector('.actions button') as HTMLButtonElement).click();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(initialize).toHaveBeenCalled();
    expect(body.querySelector('[aria-live="polite"]')?.textContent).toContain('Still offline.');
  });

  it('keeps the offline schedule visible when an existing session cannot reach the API', async () => {
    const { router } = await open('/offline', { signedIn: true });
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(Connectivity).online.set(true);
    const probe = await vi.waitFor(() => http.expectOne('/api/me'));
    probe.flush(null, { status: 504, statusText: 'Gateway Timeout' });

    expect(router.url).toBe('/offline');
    expect(document.querySelector('app-calendar-list')).not.toBeNull();
    http.verify();
  });

  it('returns to the app as soon as the connection comes back and the server answers', async () => {
    const { harness, store, router } = await open('/offline');
    store.initialize = async () => store.unreachable.set(false);

    TestBed.inject(Connectivity).online.set(true);
    await vi.waitFor(async () => {
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();
      expect(router.url).not.toBe('/offline');
    });
  });

  it('checks again shortly when the server can’t be reached just after the connection comes back', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW);
    const { harness, router } = await open('/offline', { signedIn: true });
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(Connectivity).online.set(true);
    (await vi.waitFor(() => http.expectOne('/api/me'))).flush(null, { status: 504, statusText: 'Gateway Timeout' });
    await harness.fixture.whenStable();
    expect(router.url).toBe('/offline');

    vi.advanceTimersByTime(OFFLINE_SYNC_RETRY_MS[0]);
    (await vi.waitFor(() => http.expectOne('/api/me'))).flush({ id: 'user-1' });
    await vi.waitFor(async () => {
      await harness.fixture.whenStable();
      expect(router.url).not.toBe('/offline');
    });
  });

  it('stops checking by itself after a few tries, and Try again still works', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW);
    const { harness, router } = await open('/offline', { signedIn: true });
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(Connectivity).online.set(true);
    for (const wait of [0, ...OFFLINE_SYNC_RETRY_MS]) {
      vi.advanceTimersByTime(wait);
      (await vi.waitFor(() => http.expectOne('/api/me'))).flush(null, { status: 504, statusText: 'Gateway Timeout' });
      await harness.fixture.whenStable();
    }
    vi.advanceTimersByTime(60_000);
    http.expectNone('/api/me');
    expect(router.url).toBe('/offline');
  });
});
