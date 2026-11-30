import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Api, GoogleCalendarStatus, GooglePhotosStatus } from '../../../../core/api/api';
import { generalMessage, toProblem } from '../../../../core/api/problem';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { TranslatePipe, translate } from '../../../../core/i18n/translations';
import { Toasts } from '../../../../shared/components/toast/toasts';

/**
 * The one Google account a parent's Google integrations share (#642), at the top of Settings' Integrations. Each
 * service is still turned on below with its own consent. "Change account" and "Disconnect account" say what they do
 * first, then stop every service's sync with the old account without deleting anything in Google (the Parenthesis
 * calendar stays), so the parent can connect each service again with another account. Only this parent's own
 * connections change: never their sign-in, and never the co-parent's.
 */
@Component({
  selector: 'app-google-account-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, TranslatePipe],
  template: `
    @if (error(); as error) {
      <p class="alert" role="alert">{{ error }}</p>
    }
    @if (loaded()) {
      @if (!available()) {
        <p class="muted">{{ 'google.integrations.unavailable' | tr }}</p>
      } @else {
        @if (connected()) {
          <p class="account">
            @if (accountEmail(); as email) {
              {{ 'google.integrations.connectedAs' | tr: { email } }}
            } @else {
              {{ 'google.integrations.connectedUnknown' | tr }}
            }
          </p>
        } @else {
          <p>{{ 'google.integrations.none' | tr }}</p>
        }
        <p class="muted">{{ 'google.integrations.rules' | tr }}</p>

        @if (confirming(); as action) {
          <div class="panel" role="group" aria-labelledby="google-account-confirm-heading">
            <h4 id="google-account-confirm-heading" #confirmHeading tabindex="-1">
              {{ (action === 'change' ? 'google.integrations.changeHeading' : 'google.integrations.disconnectHeading') | tr }}
            </h4>
            <p>{{ 'google.integrations.effects' | tr: { email: accountEmail() ?? thatAccount() } }}</p>
            @if (action === 'change') {
              <p>{{ 'google.integrations.changeNext' | tr }}</p>
            }
            <p>{{ 'google.integrations.unaffected' | tr }}</p>
            <div class="actions">
              <button mat-flat-button type="button" [disabled]="busy()" (click)="disconnect(action)">
                {{
                  busy()
                    ? ('google.integrations.working' | tr)
                    : action === 'change'
                      ? ('google.integrations.change' | tr)
                      : ('google.integrations.disconnect' | tr)
                }}
              </button>
              <button mat-button type="button" [disabled]="busy()" (click)="confirming.set(null)">{{ 'feature.cancel' | tr }}</button>
            </div>
          </div>
        } @else if (connected()) {
          <div class="actions">
            <button mat-stroked-button type="button" (click)="ask('change')">{{ 'google.integrations.change' | tr }}</button>
            <button mat-stroked-button type="button" (click)="ask('disconnect')">{{ 'google.integrations.disconnect' | tr }}</button>
          </div>
        }
      }
    } @else if (!error()) {
      <p class="muted">{{ 'feature.loading' | tr }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
    }
    p,
    h4 {
      margin: 0;
    }
    h4 {
      font-size: var(--font-size-body);
    }
    .account {
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    button {
      min-height: var(--target-min);
    }
    .panel {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-3);
      border: 1px solid var(--color-divider);
      border-radius: var(--radius-control);
    }
    .muted {
      color: var(--color-text-secondary);
    }
    .alert {
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--color-danger);
      border-radius: var(--radius-control);
      background: var(--color-status-rejected-bg);
    }
  `,
})
export class GoogleAccountSettings implements OnInit {
  private readonly api = inject(Api);
  private readonly locale = inject(LocaleService);
  private readonly toasts = inject(Toasts);
  private readonly confirmHeading = viewChild<ElementRef<HTMLElement>>('confirmHeading');

  readonly familyId = input.required<string>();
  /** After the account changes, so the services below show their new state. */
  readonly changed = output();

  private readonly calendar = signal<GoogleCalendarStatus | null>(null);
  private readonly photos = signal<GooglePhotosStatus | null>(null);
  protected readonly loaded = signal(false);
  protected readonly busy = signal(false);
  protected readonly confirming = signal<'change' | 'disconnect' | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly available = computed(() => !!this.calendar()?.available || !!this.photos()?.available);
  protected readonly connected = computed(
    () => (this.calendar()?.state ?? 'NotConnected') !== 'NotConnected' || (this.photos()?.state ?? 'NotConnected') !== 'NotConnected',
  );
  protected readonly accountEmail = computed(() => this.calendar()?.accountEmail ?? this.photos()?.accountEmail ?? null);
  protected readonly thatAccount = computed(() => translate('google.integrations.thatAccount', this.locale.locale()));

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    // Each service answers on its own: one failing still shows the other.
    const [calendar, photos] = await Promise.allSettled([this.api.googleCalendar(this.familyId()), this.api.googlePhotos(this.familyId())]);
    this.calendar.set(calendar.status === 'fulfilled' ? calendar.value : null);
    this.photos.set(photos.status === 'fulfilled' ? photos.value : null);
    if (calendar.status === 'rejected' && photos.status === 'rejected') {
      this.error.set(generalMessage(toProblem(calendar.reason)));
      return;
    }
    this.loaded.set(true);
  }

  protected ask(action: 'change' | 'disconnect'): void {
    this.confirming.set(action);
    setTimeout(() => this.confirmHeading()?.nativeElement.focus());
  }

  /** Stops each connected service's sync with the old account. Nothing in Google is deleted. */
  protected async disconnect(action: 'change' | 'disconnect'): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    const family = this.familyId();
    try {
      const work: Promise<void>[] = [];
      if ((this.calendar()?.state ?? 'NotConnected') !== 'NotConnected') work.push(this.api.googleCalendarDisconnect(family, true));
      if ((this.photos()?.state ?? 'NotConnected') !== 'NotConnected') work.push(this.api.googlePhotosDisconnect(family));
      const results = await Promise.allSettled(work);
      await this.load();
      const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (failed) {
        this.error.set(generalMessage(toProblem(failed.reason)));
        return;
      }
      this.confirming.set(null);
      this.toasts.show(translate(action === 'change' ? 'google.integrations.changed' : 'google.integrations.disconnected', this.locale.locale()));
    } finally {
      this.busy.set(false);
      this.changed.emit();
    }
  }
}
