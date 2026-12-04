import { TestBed } from '@angular/core/testing';
import { event } from '../../../testing/calendar-fixtures';
import { savedSchedule } from '../../../testing/offline-fixtures';
import { OfflineScheduleStore, offlineEvents } from './offline-schedule';

describe('offline schedule (#815)', () => {
  let store: OfflineScheduleStore;

  beforeEach(() => {
    localStorage.clear();
    store = TestBed.inject(OfflineScheduleStore);
  });

  afterEach(() => localStorage.clear());

  it('keeps only confirmed parenting time, without notes, warnings or pending answers', () => {
    const kept = offlineEvents([
      event({ id: 'handoff', category: 'ParentingTime', notes: 'Gate code', warnings: ['Overlap' as never] }),
      event({ id: 'holiday', category: 'Holiday' }),
      event({ id: 'changing', category: 'ParentingTime', pendingChange: 'Modify', proposed: {
        title: 'Proposed handoff', startsAt: '2026-10-21T14:00:00Z', endsAt: '2026-10-21T22:00:00Z',
        allDay: false, location: 'Proposed location', caregiverMembershipId: null,
      } }),
      event({ id: 'proposal', category: 'ParentingTime', status: 'PendingApproval' }),
      event({ id: 'declined', category: 'ParentingTime', status: 'Rejected' }),
      event({ id: 'cancelled', category: 'ParentingTime', status: 'Cancelled' }),
      event({ id: 'expired', category: 'ParentingTime', expiredUnconfirmed: true }),
      event({ id: 'soccer', category: 'Activity' }),
    ]);

    expect(kept.map((e) => e.id)).toEqual(['handoff', 'holiday', 'changing']);
    expect(kept[0].notes).toBeNull();
    expect(kept[0].warnings).toEqual([]);
    // A confirmed event with a change waiting keeps saying so offline.
    expect(kept[2].pendingChange).toBe('Modify');
    expect(kept[2].proposed).toBeNull();
  });

  it('saves and loads the signed-in parent’s schedule', () => {
    expect(store.load()).toBeNull();
    expect(store.save(savedSchedule())).toBe(true);

    expect(store.savedFor()).toBe('user-1');
    expect(store.load()?.events[0].id).toBe('sam-week');
  });

  it('keeps one parent’s schedule at a time on a device', () => {
    store.save(savedSchedule());
    store.save(savedSchedule({ accountId: 'user-2', familyName: 'Lee Family' }));

    expect(store.load()?.familyName).toBe('Lee Family');
    expect(Object.keys(localStorage).filter((k) => k.startsWith('parenthesis.offlineSchedule.'))).toHaveLength(2);
  });

  it('removes everything it saved when cleared, and leaves other settings alone', () => {
    localStorage.setItem('parenthesis.locale', 'en');
    store.save(savedSchedule());

    store.clear();

    expect(store.load()).toBeNull();
    expect(store.savedFor()).toBeNull();
    expect(localStorage.getItem('parenthesis.locale')).toBe('en');
  });

  it('ignores and removes a saved copy it can’t read', () => {
    localStorage.setItem('parenthesis.offlineSchedule.account', 'user-1');
    localStorage.setItem('parenthesis.offlineSchedule.v1:user-1', '{not json');

    expect(store.load()).toBeNull();
    expect(store.savedFor()).toBeNull();
  });

  it('never shows a copy saved for another account under this one', () => {
    localStorage.setItem('parenthesis.offlineSchedule.account', 'user-1');
    localStorage.setItem('parenthesis.offlineSchedule.v1:user-1', JSON.stringify(savedSchedule({ accountId: 'user-2' })));

    expect(store.load()).toBeNull();
  });

  it('preserves the previous copy when a same-account replacement exceeds the storage quota', () => {
    const previous = savedSchedule();
    expect(store.save(previous)).toBe(true);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    expect(store.save(savedSchedule({ events: [] }))).toBe(false);
    setItem.mockRestore();
    expect(store.load()).toEqual(previous);
  });

  it('reports a device that won’t keep it, and keeps nothing half-saved', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    expect(store.save(savedSchedule())).toBe(false);
    setItem.mockRestore();
    expect(store.load()).toBeNull();
  });
});
