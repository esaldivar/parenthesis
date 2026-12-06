import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../../../core/api/api';
import { AuthStore } from '../../../../core/auth/auth.store';
import { nowIn, todayIn } from '../../../../core/dates/dates';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { TranslatePipe } from '../../../../core/i18n/translations';
import { Connectivity } from '../../../../core/offline/connectivity';
import { OfflineScheduleStore } from '../../../../core/offline/offline-schedule';
import { OFFLINE_SYNC_RETRY_MS } from '../../../../core/offline/offline-schedule-sync';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { AUTH_PAGE_STYLES, FORM_STYLES } from '../../../../shared/styles/form-styles';
import { CalendarList } from '../../../calendar/components/calendar-list/calendar-list.component';
import { toItems } from '../../../calendar/calendar-items';

type Check = 'idle' | 'checking' | 'still-offline';

/**
 * The offline screen (#815): the upcoming parenting time last saved on this device, read-only, with when it was last
 * synced and a reminder that it may have changed. With nothing saved, it only says the app is offline. When the
 * connection comes back it checks the server and returns to the app; the saved copy is only replaced by a successful
 * refresh. Built from existing components (owner decision, December 4, 2026: no Figma design yet).
 */
@Component({
  selector: 'app-offline-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, RouterLink, TranslatePipe, EmptyState, CalendarList],
  template: `
    <h1>{{ 'offline.title' | tr }}</h1>
    @if (view(); as view) {
      <p class="lead">{{ 'offline.savedLead' | tr }}</p>
      <p class="status synced">
        {{ 'offline.lastSynced' | tr: view.synced }}
      </p>
      <h2>{{ 'offline.upcoming' | tr }}</h2>
      @if (view.items.length) {
        <app-calendar-list [readOnly]="true" [onceEach]="true" [from]="view.from" [to]="view.to" [today]="view.today" [items]="view.items" />
      } @else {
        <p>{{ 'offline.noneUpcoming' | tr }}</p>
      }
      <p class="note">{{ 'offline.readOnly' | tr }}</p>
    } @else {
      <app-empty-state icon="calendar" [title]="'offline.nothingSaved' | tr" [body]="'offline.nothingSavedBody' | tr" />
    }

    <div aria-live="polite" class="check">
      @switch (check()) {
        @case ('checking') {
          <p>{{ 'offline.checking' | tr }}</p>
        }
        @case ('still-offline') {
          <p>{{ 'offline.stillOffline' | tr }}</p>
        }
      }
    </div>

    <div class="actions">
      <button mat-flat-button type="button" (click)="retry()" [disabled]="check() === 'checking'">{{ 'offline.tryAgain' | tr }}</button>
    </div>
    @if (signedIn()) {
      <div class="links">
        <a routerLink="/calendar">{{ 'offline.backToCalendar' | tr }}</a>
      </div>
    }
  `,
  styles: [
    FORM_STYLES,
    AUTH_PAGE_STYLES,
    `
      h2 {
        font-size: var(--font-size-h3, 1.125rem);
        margin: var(--space-4) 0 var(--space-2);
      }
      .synced {
        text-align: center;
      }
      .note {
        color: var(--color-text-secondary);
        margin-top: var(--space-4);
      }
      .check p {
        text-align: center;
        margin: var(--space-3) 0 0;
      }
      .actions {
        display: flex;
        justify-content: center;
        margin-top: var(--space-4);
      }
    `,
  ],
})
export class OfflinePage {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly locale = inject(LocaleService);
  private readonly connectivity = inject(Connectivity);
  private readonly schedule = signal(inject(OfflineScheduleStore).load());
  private readonly destroyed = signal(false);

  protected readonly check = signal<Check>('idle');
  protected readonly signedIn = computed(() => this.auth.status() === 'signed-in');

  /** The saved schedule's parenting time still to come, as the calendar shows it, in the family's time zone. */
  protected readonly view = computed(() => {
    const saved = this.schedule();
    if (!saved) return null;
    const now = new Date();
    const today = todayIn(saved.timeZone, now);
    const nowLocal = nowIn(saved.timeZone, now);
    const items = toItems(saved.events, saved.members, saved.children, saved.timeZone, this.locale.locale()).filter((item) => item.end > nowLocal);
    // When it was synced, in the family's time zone like the schedule itself.
    const synced = new Date(saved.syncedAt);
    const locale = this.locale.locale();
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: saved.timeZone }).format(synced);
    const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: saved.timeZone }).format(synced);
    return { synced: { date, time }, from: today < saved.from ? saved.from : today, to: saved.to, today, items };
  });

  /** Automatic checks used since the connection came back (OFFLINE_SYNC_RETRY_MS), and the pending one. */
  private rechecks = 0;
  private recheckTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed.set(true);
      clearTimeout(this.recheckTimer);
    });
    // The connection came back: check the server and carry on.
    effect(() => {
      const online = this.connectivity.online();
      untracked(() => {
        clearTimeout(this.recheckTimer);
        this.rechecks = 0;
        if (online) void this.retry(true);
      });
    });
  }

  /** Checks the server. Reachable, the app carries on from "/"; otherwise the saved schedule stays on screen. */
  protected async retry(automatic = false): Promise<void> {
    if (this.check() === 'checking') return;
    if (!this.connectivity.online() && automatic) return;
    this.check.set('checking');
    const status = this.auth.status();
    if (status === 'signed-in' || status === 'child') {
      if (this.connectivity.online()) {
        try {
          const reachable = status === 'child' ? !!(await this.api.childSession()).childId : !!(await this.api.me()).id;
          if (reachable) {
            this.check.set('idle');
            if (!this.destroyed()) await this.router.navigateByUrl('/');
            return;
          }
        } catch (error) {
          // A session can expire while the screen is open. Recheck it only after the API answers.
          if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
            await this.auth.initialize();
            if (!this.auth.unreachable() && !this.destroyed()) {
              this.check.set('idle');
              await this.router.navigateByUrl('/');
              return;
            }
          }
        }
      }
    } else {
      await this.auth.initialize();
      if (!this.auth.unreachable()) {
        this.check.set('idle');
        if (!this.destroyed()) await this.router.navigateByUrl('/');
        return;
      }
    }
    this.check.set(automatic ? 'idle' : 'still-offline');
    // The `online` event can come before the server is reachable: check again shortly, a few times.
    if (automatic && this.connectivity.online() && !this.destroyed() && this.rechecks < OFFLINE_SYNC_RETRY_MS.length) {
      this.recheckTimer = setTimeout(() => void this.retry(true), OFFLINE_SYNC_RETRY_MS[this.rechecks++]);
    }
  }
}
