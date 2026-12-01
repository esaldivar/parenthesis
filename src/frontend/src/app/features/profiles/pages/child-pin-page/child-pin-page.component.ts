import { AppDatePipe } from '../../../../core/i18n/locale-formatting';
import { TranslatePipe } from '../../../../core/i18n/translations';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormGroupDirective, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { generalMessage, toProblem } from '../../../../core/api/problem';
import { AuthStore } from '../../../../core/auth/auth.store';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { RevealToggle } from '../../../../shared/components/reveal-toggle/reveal-toggle';
import { AUTH_PAGE_STYLES, FORM_STYLES } from '../../../../shared/styles/form-styles';

/** A PIN is 4 to 6 digits; the parent chose its length when setting it (owner decision, October 18, 2026). */
export const PIN_PATTERN = /^\d{4,6}$/;

/**
 * A child enters their profile with their PIN (ADR-0006, #153). Three wrong tries pause it for ten minutes, with a
 * friendly on-screen message and no email; three more lock it until a parent chooses a new PIN, and the API emails
 * the parents. The page only says parents were told when the email was actually sent. The wording stays calm and
 * never mentions what parents decide between themselves. Variable-length PINs need the explicit Go button.
 */
@Component({
  selector: 'app-child-pin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, AppDatePipe, ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, Avatar, Icon, RevealToggle],
  template: `
    <div class="who">
      <app-avatar [name]="name()" [size]="72" [src]="tile()?.photoUrl" />
      <h1>{{ 'feature.hi' | tr }} {{ name() }}</h1>
    </div>

    @if (state() === 'locked') {
      <div class="status" role="status">
        <p class="status__title">{{ 'feature.your.pin.is.locked' | tr }}</p>
        <p>{{ 'feature.ask.a.parent.to.help.you.choose' | tr }}</p>
        @if (notified() === true) {
          <p>{{ 'feature.we.ve.let.your.parents.know' | tr }}</p>
        }
      </div>
    } @else if (state() === 'paused') {
      <div class="status" role="status">
        <p class="status__title">{{ 'feature.let.s.take.a.short.break' | tr }}</p>
        <p>
          {{ 'feature.that.was.a.few.wrong.tries.ask' | tr }}
          {{ retryAt() | appDate: 'shortTime' }}.
        </p>
        <div class="actions">
          <button type="button" class="secondary" (click)="tryAgain()">{{ 'feature.try.again' | tr }}</button>
        </div>
      </div>
    } @else {
      <p class="lead">{{ 'feature.type.your.pin' | tr }}</p>

      @if (error(); as error) {
        <!-- Figma 1729:918: the danger outline with the alert icon. -->
        <div class="alert" role="alert"><app-icon name="alert" [size]="24" /><span>{{ error }}</span></div>
      }

      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>PIN</mat-label>
          <input
            #pinInput
            matInput
            type="password"
            inputmode="numeric"
            autocomplete="off"
            maxlength="6"
            formControlName="pin"
            required
          />
          <app-reveal-toggle matSuffix [input]="pinInput" />
          <mat-hint>{{ 'feature.4.to.6.numbers' | tr }}</mat-hint>
          @if (form.controls.pin.hasError('required')) {
            <mat-error>{{ 'feature.type.your.pin' | tr }}</mat-error>
          } @else if (form.controls.pin.hasError('pattern')) {
            <mat-error>{{ 'feature.your.pin.is.4.to.6.numbers' | tr }}</mat-error>
          }
        </mat-form-field>

        <div class="actions">
          <button mat-flat-button type="submit" [disabled]="busy()">{{ busy() ? ('feature.checking' | tr) : ('pin.go' | tr) }}</button>
        </div>
      </form>
    }

    <div class="links">
      @if (!pairedTablet()) {
        <a routerLink="/profiles" [replaceUrl]="true">{{ 'feature.back.to.profiles' | tr }}</a>
      }
    </div>
  `,
  styles: [
    FORM_STYLES,
    AUTH_PAGE_STYLES,
    `
      .who {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-2);
        text-align: center;
      }
      .lead {
        text-align: center;
      }
      .alert {
        display: flex;
        align-items: flex-start;
        gap: 10px;
      }
      .alert app-icon {
        flex: none;
      }
      /* Paused and locked (Figma 1729:961, 1729:993): a soft sage panel with no outline, and a small left-aligned
         secondary Try again. */
      .status {
        display: grid;
        gap: var(--space-4);
        padding: var(--space-4);
        border: 0;
        background: var(--color-surface-soft);
      }
      .status p + p {
        margin-top: 0;
      }
      .status .actions {
        display: flex;
        margin: 0;
      }
      .secondary {
        min-block-size: 56px;
        padding: 0 var(--space-6);
        border: 1px solid var(--color-outline);
        border-radius: var(--radius-control);
        background: var(--color-surface);
        color: var(--color-action);
        font: 600 1rem / 1.5rem var(--font-family-body);
        cursor: pointer;
      }
      .secondary:hover {
        background: var(--color-surface-soft);
      }
      .secondary:focus-visible {
        outline: 3px solid var(--color-focus);
        outline-offset: 2px;
      }
      .status__title {
        font-weight: 600;
      }
      .status p {
        margin: 0;
      }
      .status p + p {
        margin-top: var(--space-1);
      }
    `,
  ],
})
export class ChildPinPage {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  /** The child's id, from the route. */
  readonly id = input.required<string>();

  protected readonly tile = computed(() => this.auth.device()?.profiles.find((p) => p.kind === 'child' && p.id === this.id()));
  protected readonly name = computed(() => this.tile()?.name ?? 'there');
  /** A child's own tablet opens straight to this page, so there are no other profiles to go back to. */
  protected readonly pairedTablet = computed(() => this.auth.device()?.deviceKind === 'ChildPaired');
  private readonly answer = signal<{ state: 'paused' | 'locked'; retryAt?: string; notified?: boolean } | null>(null);
  /** Set by "Try again": show the form again. Only the server decides whether the break is over. */
  private readonly retrying = signal(false);
  protected readonly state = computed(() => {
    const answer = this.answer();
    if (answer) {
      return answer.state;
    }
    const tile = this.tile();
    return tile?.locked ? 'locked' : tile?.pausedUntil && Date.parse(tile.pausedUntil) > Date.now() && !this.retrying() ? 'paused' : null;
  });
  protected readonly retryAt = computed(() => this.answer()?.retryAt ?? this.tile()?.pausedUntil ?? null);
  protected readonly notified = computed(() => this.answer()?.notified);

  protected readonly form = inject(NonNullableFormBuilder).group({
    pin: ['', [Validators.required, Validators.pattern(PIN_PATTERN)]],
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly formDirective = viewChild(FormGroupDirective);

  protected tryAgain(): void {
    this.answer.set(null);
    this.retrying.set(true);
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.childSignIn(this.id(), this.form.getRawValue().pin);
      // Replace the PIN page in history: Back from the child's space never returns to the picker or a parent page.
      await this.router.navigateByUrl('/kid', { replaceUrl: true });
    } catch (error) {
      const problem = toProblem(error);
      // A clean, empty box for the next try, without an "enter your PIN" error on top of the real message.
      this.formDirective()?.resetForm();
      if (problem.status === 423) {
        this.answer.set({ state: problem.state === 'paused' ? 'paused' : 'locked', retryAt: problem.retryAt, notified: problem.notified });
      } else if (problem.status === 409) {
        this.error.set('We couldn’t check that PIN. Please try again.');
      } else if (problem.status === 401) {
        const left = problem.triesLeft;
        this.error.set(`That PIN didn’t work.${left ? ` ${left === 1 ? '1 try' : `${left} tries`} left.` : ''}`);
      } else if (problem.status === 403) {
        this.error.set('This profile can’t sign in on this device. Ask a parent to set it up.');
      } else {
        this.error.set(generalMessage(problem));
      }
    } finally {
      this.busy.set(false);
    }
  }
}
