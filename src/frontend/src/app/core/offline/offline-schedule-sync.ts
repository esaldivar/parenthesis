import { HttpInterceptorFn } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, finalize } from 'rxjs';
import { Api } from '../api/api';
import { AuthStore } from '../auth/auth.store';
import { addDays, todayIn } from '../dates/dates';
import { fromFamilyLocal } from '../dates/family-time';
import { Connectivity } from './connectivity';
import { OFFLINE_SCHEDULE_DAYS, OfflineScheduleStore, offlineEvents } from './offline-schedule';

/** A saved schedule younger than this isn't read again on navigation, unless something was changed since. */
export const OFFLINE_SYNC_INTERVAL_MS = 5 * 60 * 1000;
/**
 * After a failed read while the browser says it's online, read again after these waits. The `online` event can come
 * before requests get through, and without these the saved copy would wait for the next interval.
 */
export const OFFLINE_SYNC_RETRY_MS = [2_000, 5_000, 15_000] as const;

interface Target {
  readonly accountId: string;
  readonly familyId: string;
  readonly familyName: string;
  readonly timeZone: string;
}

/**
 * Keeps this device's offline schedule (#815) in step with the server: after sign-in, when the connection comes back,
 * when the tab returns, after any change sent to the server, and every few minutes of use. A refresh replaces the saved
 * schedule and its time only when every read succeeds; a failure keeps the last good copy.
 *
 * Saved only for a parent using their own browser: a registered shared family device or a child's tablet keeps nothing,
 * because offline there's no session or PIN to stop someone else from opening it.
 */
@Injectable({ providedIn: 'root' })
export class OfflineScheduleSync {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthStore);
  private readonly store = inject(OfflineScheduleStore);
  private readonly connectivity = inject(Connectivity);

  /** Set after a change is sent, so the next chance to refresh doesn't wait for the interval. */
  readonly stale = signal(false);
  private lastSync = 0;
  private running: Promise<boolean> | null = null;
  /** Retries used since the last successful read (OFFLINE_SYNC_RETRY_MS), and the pending one. */
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.retryTimer));
  }

  private readonly target = computed<Target | null>(() => {
    const user = this.auth.user();
    const family = this.auth.currentFamily();
    if (this.auth.status() !== 'signed-in' || !user || family?.role !== 'Parent' || !this.auth.deviceConfirmedUnregistered()) {
      return null;
    }
    return { accountId: user.id, familyId: family.id, familyName: family.name, timeZone: family.timeZone };
  });

  private started = false;

  /** Starts following the signed-in parent. Called once, when the app starts. */
  start(): void {
    if (this.started) return;
    this.started = true;
    effect(() => {
      const target = this.target();
      const signedIn = this.auth.status() === 'signed-in';
      const registered = this.auth.device() !== null;
      untracked(() => {
        this.lastSync = 0;
        if (target) {
          void this.sync();
        } else if (signedIn && registered) {
          this.store.clear(); // A shared device or child tablet never keeps one.
        }
      });
    });
    effect(() => {
      if (this.connectivity.online()) {
        untracked(() => {
          this.retries = 0;
          void this.sync(true);
        });
      }
    });
    effect(() => {
      if (this.stale()) untracked(() => void this.sync());
    });
    const destroyRef = inject(DestroyRef);
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed(destroyRef))
      .subscribe(() => void this.sync());
    const document = inject(DOCUMENT);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void this.sync();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    const timer = document.defaultView?.setInterval(refreshWhenVisible, OFFLINE_SYNC_INTERVAL_MS);
    destroyRef.onDestroy(() => {
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      document.defaultView?.clearInterval(timer);
    });
  }

  /**
   * Reads the upcoming schedule and saves it. Without `force`, skips while the saved copy is recent and nothing was
   * changed since. Resolves true when a fresh copy was saved.
   */
  sync(force = false, now = () => Date.now()): Promise<boolean> {
    const target = this.target();
    if (!target || !this.connectivity.online()) return Promise.resolve(false);
    if (!force && !this.stale() && now() - this.lastSync < OFFLINE_SYNC_INTERVAL_MS) return Promise.resolve(false);
    this.running ??= this.read(target, now).finally(() => {
      this.running = null;
      const current = this.target();
      if (current && (this.stale() || current.accountId !== target.accountId || current.familyId !== target.familyId)) {
        void this.sync(true, now);
      }
    });
    return this.running;
  }

  private async read(target: Target, now: () => number): Promise<boolean> {
    this.stale.set(false);
    const started = now();
    const from = todayIn(target.timeZone, new Date(started));
    const to = addDays(from, OFFLINE_SCHEDULE_DAYS);
    try {
      const [events, family, children] = await Promise.all([
        this.api.calendarEvents(target.familyId, fromFamilyLocal(`${from}T00:00`, target.timeZone), fromFamilyLocal(`${to}T00:00`, target.timeZone)),
        this.api.family(target.familyId),
        this.api.children(target.familyId),
      ]);
      // Signed out, switched or moved to another family while reading: this answer isn't theirs to keep.
      const current = this.target();
      if (current?.accountId !== target.accountId || current.familyId !== target.familyId) return false;
      const saved = this.store.save({
        version: 1,
        accountId: target.accountId,
        familyId: target.familyId,
        familyName: target.familyName,
        timeZone: target.timeZone,
        syncedAt: new Date(now()).toISOString(),
        from,
        to,
        events: offlineEvents(events),
        members: family.members,
        children: children.filter((c) => c.status === 'Active').map((c) => ({ id: c.id, firstName: c.firstName })),
      });
      if (saved) {
        this.lastSync = started;
        this.retries = 0;
      }
      return saved;
    } catch {
      this.retrySoon(now);
      return false; // Keep the last good copy and its time.
    }
  }

  /** A read failed while online: try again shortly, a few times, rather than wait for the next interval. */
  private retrySoon(now: () => number): void {
    if (!this.connectivity.online() || this.retries >= OFFLINE_SYNC_RETRY_MS.length) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => void this.sync(true, now), OFFLINE_SYNC_RETRY_MS[this.retries++]);
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Any change sent to the server marks the offline schedule for a refresh as soon as it finishes. */
export const refreshOfflineScheduleOnWrite: HttpInterceptorFn = (request, next) => {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return next(request);
  }
  const sync = inject(OfflineScheduleSync);
  return next(request).pipe(finalize(() => sync.stale.set(true)));
};
