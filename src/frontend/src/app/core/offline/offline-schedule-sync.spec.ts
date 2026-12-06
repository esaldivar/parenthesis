import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CHILDREN, MEMBERS, child, event } from '../../../testing/calendar-fixtures';
import { fakeAuth } from '../../../testing/fake-auth';
import { savedSchedule } from '../../../testing/offline-fixtures';
import { AuthStore } from '../auth/auth.store';
import { Connectivity } from './connectivity';
import { OfflineScheduleStore } from './offline-schedule';
import { OFFLINE_SYNC_RETRY_MS, OfflineScheduleSync, refreshOfflineScheduleOnWrite } from './offline-schedule-sync';

/** Synthetic family only. */
const FAMILY = { id: 'family-1', name: 'Rivera Family', timeZone: 'America/Chicago', createdAt: '2026-10-01T00:00:00Z', members: MEMBERS };
const EVENTS = [
  event({ id: 'sam-week', category: 'ParentingTime', caregiverMembershipId: 'm-sam' }),
  event({ id: 'proposal', category: 'ParentingTime', status: 'PendingApproval' }),
  event({ id: 'soccer', category: 'Activity' }),
];
const NOW = Date.parse('2026-10-19T14:05:00Z');

describe('OfflineScheduleSync (#815)', () => {
  let http: HttpTestingController;
  let sync: OfflineScheduleSync;
  let store: OfflineScheduleStore;
  let auth: AuthStore;

  function setUp(options: Parameters<typeof fakeAuth>[0] = {}) {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([refreshOfflineScheduleOnWrite])),
        provideHttpClientTesting(),
        provideRouter([]),
        fakeAuth(options),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    sync = TestBed.inject(OfflineScheduleSync);
    store = TestBed.inject(OfflineScheduleStore);
    auth = TestBed.inject(AuthStore);
  }

  /** Answers the three reads; `skipEvents` when the test already answered the calendar read itself. */
  async function answer(events: unknown = EVENTS, status = 200, skipEvents = false) {
    const bodies: [string, unknown][] = [
      ['/api/families/family-1/calendar/events', events],
      ['/api/families/family-1', FAMILY],
      ['/api/families/family-1/children', [...CHILDREN, { ...child('nova', 'Nova'), status: 'PendingApproval' }]],
    ];
    for (const [url, body] of skipEvents ? bodies.slice(1) : bodies) {
      const read = await vi.waitFor(() => http.expectOne((r) => r.url === url));
      read.flush(status === 200 ? (body as object) : null, { status, statusText: String(status) });
    }
  }

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('saves the next four weeks of confirmed parenting time after a successful read', async () => {
    setUp();
    const done = sync.sync(true, () => NOW);
    const request = await vi.waitFor(() => http.expectOne((r) => r.url.endsWith('/calendar/events')));
    // From midnight today to midnight four weeks on, in the family's time zone (CDT, UTC-5).
    expect(request.request.params.get('from')).toBe('2026-10-19T05:00:00.000Z');
    expect(request.request.params.get('to')).toBe('2026-11-16T06:00:00.000Z');
    request.flush(EVENTS);
    await answer(EVENTS, 200, true);
    expect(await done).toBe(true);

    const saved = store.load()!;
    expect(saved.accountId).toBe('user-1');
    expect(saved.syncedAt).toBe('2026-10-19T14:05:00.000Z');
    expect(saved.events.map((e) => e.id)).toEqual(['sam-week']);
    expect(saved.children.map((c) => c.firstName)).toEqual(['Kai', 'Aurora']);
    expect(saved.members).toEqual(MEMBERS);
  });

  it('keeps the last good copy and its time when a refresh fails', async () => {
    setUp();
    store.save(savedSchedule());
    const done = sync.sync(true, () => NOW);
    await answer(EVENTS, 503);

    expect(await done).toBe(false);
    expect(store.load()?.syncedAt).toBe('2026-10-19T14:05:00Z');
  });

  it('reads nothing while the browser is offline', async () => {
    setUp();
    TestBed.inject(Connectivity).online.set(false);

    expect(await sync.sync(true, () => NOW)).toBe(false);
    http.expectNone(() => true);
  });

  it('never saves on a shared family device or a child’s tablet, and removes any copy there', async () => {
    setUp({ device: { familyName: 'Rivera Family', deviceKind: 'Household', isYours: true, profiles: [] } });
    store.save(savedSchedule());

    TestBed.runInInjectionContext(() => sync.start());
    TestBed.tick();

    expect(await sync.sync(true, () => NOW)).toBe(false);
    http.expectNone(() => true);
    expect(store.load()).toBeNull();
  });

  it('doesn’t keep an answer for a parent who signed out while it was being read', async () => {
    setUp();
    const done = sync.sync(true, () => NOW);
    await auth.signOut();
    await answer();

    expect(await done).toBe(false);
    expect(store.load()).toBeNull();
  });

  it('does not save when the device lookup is inconclusive', async () => {
    setUp();
    vi.spyOn(auth, 'deviceConfirmedUnregistered').mockReturnValue(false);

    expect(await sync.sync(true, () => NOW)).toBe(false);
    http.expectNone(() => true);
    expect(store.load()).toBeNull();
  });

  it('reads the schedule again when a write finishes during a read', async () => {
    setUp();
    const first = sync.sync(true, () => NOW);
    const write = firstValueFrom(TestBed.inject(HttpClient).post('/api/families/family-1/calendar/events', {}));
    http.expectOne((request) => request.method === 'POST').flush({});
    await write;
    await answer();
    await first;

    const refreshed = sync.sync(true, () => NOW);
    await answer([event({ id: 'updated', category: 'ParentingTime' })]);
    expect(await refreshed).toBe(true);
    expect(store.load()?.events.map((e) => e.id)).toEqual(['updated']);
  });

  it('waits a few minutes between reads, unless something was changed', async () => {
    setUp();
    const first = sync.sync(true, () => NOW);
    await answer();
    await first;

    expect(await sync.sync(false, () => NOW + 60_000)).toBe(false);
    http.expectNone(() => true);

    const write = firstValueFrom(TestBed.inject(HttpClient).post('/api/families/family-1/calendar/events', {}));
    http.expectOne('/api/families/family-1/calendar/events').flush({});
    await write;
    expect(sync.stale()).toBe(true);

    const again = sync.sync(false, () => NOW + 120_000);
    await answer();
    expect(await again).toBe(true);
  });

  describe('after a failed read while online', () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
    afterEach(() => vi.useRealTimers());

    it('reads again shortly, so the saved copy doesn’t wait for the next interval', async () => {
      setUp();
      store.save(savedSchedule());
      const failed = sync.sync(true, () => NOW);
      await answer(EVENTS, 503);
      expect(await failed).toBe(false);
      http.expectNone(() => true);

      vi.advanceTimersByTime(OFFLINE_SYNC_RETRY_MS[0]);
      await answer();
      await vi.waitFor(() => expect(store.load()?.syncedAt).toBe('2026-10-19T14:05:00.000Z'));
    });

    it('stops after a few tries', async () => {
      setUp();
      await Promise.all([sync.sync(true, () => NOW), answer(EVENTS, 503)]);
      for (const wait of OFFLINE_SYNC_RETRY_MS) {
        vi.advanceTimersByTime(wait);
        await answer(EVENTS, 503);
      }
      vi.advanceTimersByTime(60_000);
      http.expectNone(() => true);
    });

    it('doesn’t try again once the browser is offline', async () => {
      setUp();
      await Promise.all([sync.sync(true, () => NOW), answer(EVENTS, 503)]);
      TestBed.inject(Connectivity).online.set(false);
      vi.advanceTimersByTime(60_000);
      http.expectNone(() => true);
    });
  });
});
