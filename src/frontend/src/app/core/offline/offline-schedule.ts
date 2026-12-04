import { Injectable } from '@angular/core';
import { CalendarCategory, CalendarEvent, Child, FamilyMember } from '../api/api';
import { PlainDate } from '../dates/plain-date';

/**
 * The categories saved for offline use (#815): pickups and drop-offs happen where one parent's time ends and the
 * other's starts, so the offline schedule is the family's confirmed parenting time (holiday time included).
 */
export const OFFLINE_CATEGORIES: readonly CalendarCategory[] = ['ParentingTime', 'Holiday'];

/** How far ahead the saved schedule reaches, from today in the family's time zone. */
export const OFFLINE_SCHEDULE_DAYS = 28;

/** Bumped when the saved shape changes; anything saved in another shape is ignored and removed. */
const VERSION = 1;
const PREFIX = 'parenthesis.offlineSchedule.';
const ACCOUNT_KEY = `${PREFIX}account`;
const scheduleKey = (accountId: string) => `${PREFIX}v${VERSION}:${accountId}`;

/** The upcoming parenting time last read from the server for one signed-in parent, kept on this device (#815). */
export interface OfflineSchedule {
  readonly version: typeof VERSION;
  readonly accountId: string;
  readonly familyId: string;
  readonly familyName: string;
  readonly timeZone: string;
  /** When the server answered, as an ISO instant. Only a successful refresh replaces it. */
  readonly syncedAt: string;
  /** First date covered and the date after the last, in the family's time zone. */
  readonly from: PlainDate;
  readonly to: PlainDate;
  readonly events: readonly CalendarEvent[];
  readonly members: readonly FamilyMember[];
  readonly children: readonly Pick<Child, 'id' | 'firstName'>[];
}

/**
 * Only what the offline schedule shows: confirmed parenting time (a confirmed event with a change waiting keeps its
 * "change pending" label). Proposals waiting for the other parent, declined and cancelled events are never saved, so
 * a pending proposal can't look like a confirmed change offline. Notes, proposed values and conflict warnings stay on the server.
 */
export function offlineEvents(events: readonly CalendarEvent[]): CalendarEvent[] {
  return events
    .filter((event) => OFFLINE_CATEGORIES.includes(event.category) && event.status === 'Confirmed' && !event.expiredUnconfirmed)
    .map((event) => ({ ...event, notes: null, warnings: [], maybe: null, proposed: null }));
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // Storage blocked (private mode, site data off): nothing is saved, and offline says so.
  }
}

function isSchedule(value: unknown, accountId: string): value is OfflineSchedule {
  const schedule = value as Partial<OfflineSchedule> | null;
  return (
    !!schedule &&
    schedule.version === VERSION &&
    schedule.accountId === accountId &&
    typeof schedule.syncedAt === 'string' &&
    typeof schedule.timeZone === 'string' &&
    Array.isArray(schedule.events) &&
    Array.isArray(schedule.members) &&
    Array.isArray(schedule.children)
  );
}

/**
 * The saved schedule on this device. One parent's at a time: saving for an account removes any other account's, and
 * signing out (or switching profile) removes it. It is a convenience copy, never a source of truth: everything that
 * changes the calendar still goes to the server.
 */
@Injectable({ providedIn: 'root' })
export class OfflineScheduleStore {
  /** The schedule saved for the parent last signed in on this device, or null. */
  load(): OfflineSchedule | null {
    const store = storage();
    try {
      const accountId = store?.getItem(ACCOUNT_KEY);
      if (!store || !accountId) {
        return null;
      }
      const raw = store.getItem(scheduleKey(accountId));
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (isSchedule(parsed, accountId)) {
        if (parsed.events.some((event) => event.proposed != null)) {
          const sanitized = { ...parsed, events: offlineEvents(parsed.events) };
          if (this.save(sanitized)) return sanitized;
        } else {
          return parsed;
        }
      }
    } catch {
      // Unreadable: treated as nothing saved, and removed below.
    }
    this.clear();
    return null;
  }

  /** Whose schedule is saved on this device, if anyone's. */
  savedFor(): string | null {
    try {
      return storage()?.getItem(ACCOUNT_KEY) ?? null;
    } catch {
      return null;
    }
  }

  /** Replaces the saved schedule. Returns false if the device wouldn't keep it (storage full or blocked). */
  save(schedule: OfflineSchedule): boolean {
    const store = storage();
    if (!store) {
      return false;
    }
    const key = scheduleKey(schedule.accountId);
    try {
      const serialized = JSON.stringify(schedule);
      if (store.getItem(ACCOUNT_KEY) === schedule.accountId) {
        // A failed setItem leaves the previous value intact.
        store.setItem(key, serialized);
        return true;
      }

      this.removeAll(store);
      store.setItem(key, serialized);
      try {
        store.setItem(ACCOUNT_KEY, schedule.accountId);
      } catch {
        store.removeItem(key);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  /** Removes every saved schedule from this device. */
  clear(): void {
    const store = storage();
    if (store) {
      try {
        this.removeAll(store);
      } catch {
        // Nothing more can be done; a later load ignores anything it can't read.
      }
    }
  }

  private removeAll(store: Storage, keep?: string): void {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key?.startsWith(PREFIX) && key !== keep) {
        keys.push(key);
      }
    }
    keys.forEach((key) => store.removeItem(key));
  }
}
