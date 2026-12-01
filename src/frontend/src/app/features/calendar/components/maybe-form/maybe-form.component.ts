import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { TranslatePipe, translate } from '../../../../core/i18n/translations';
import { dateTimeLabel, nowIn } from '../../../../core/dates/dates';
import { DateField } from '../date-field/date-field.component';
import { fromFamilyLocal, toFamilyLocal } from '../../../../core/dates/family-time';
import { providePlainDates } from '../../plain-dates';

/** Matches the API's limit (ChangeRequest.MaybeReasonMaxLength). */
export const MAYBE_REASON_MAX = 500;

/** What a Maybe answer sends (#757): the reason, and the deadline as an ISO instant. */
export interface MaybeSubmission {
  readonly reason: string;
  readonly deadline: string;
}

/**
 * Why the deadline can't be used, or null: it must be after now and before the event starts (#757). Wall-clock
 * times are the family's, as everywhere in the calendar; the server checks the same rule.
 */
export function deadlineIssue(local: string | null, nowLocal: string, limitLocal: string): 'required' | 'range' | null {
  if (!local) return 'required';
  return local > nowLocal && local < limitLocal ? null : 'range';
}

/**
 * Maybe with a decision deadline (#757): a required reason and the date and time the parent will decide by, after now
 * and before the event starts. It explains what happens next: the request keeps waiting, a reminder comes 24 hours
 * before the deadline when there's time, and unanswered by then it expires and isn't confirmed.
 */
@Component({
  selector: 'app-maybe-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, DateField],
  providers: [providePlainDates()],
  template: `
    <form class="maybe" [formGroup]="form" (ngSubmit)="send()" [attr.aria-labelledby]="idPrefix() + '-title'" novalidate>
      <p class="maybe__title" [id]="idPrefix() + '-title'">{{ 'maybe.title' | tr }}</p>
      <p class="maybe__explain" [id]="idPrefix() + '-explain'">{{ 'maybe.explain' | tr }}</p>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'maybe.reason.label' | tr }}</mat-label>
        <textarea
          matInput
          [id]="idPrefix() + '-reason'"
          formControlName="reason"
          rows="3"
          required
          [maxlength]="reasonMax"
          [attr.aria-invalid]="tried() && form.controls.reason.invalid"
          [attr.aria-describedby]="idPrefix() + '-explain' + (tried() && form.controls.reason.invalid ? ' ' + idPrefix() + '-reason-error' : '')"
        ></textarea>
        <mat-hint align="end">{{ form.controls.reason.value.length }} / {{ reasonMax }}</mat-hint>
      </mat-form-field>
      <!-- Plain text, not mat-error: it appears at once (no fade), so it's always read and measured at full contrast. -->
      @if (tried() && form.controls.reason.invalid) {
        <p class="maybe__error" role="alert" [id]="idPrefix() + '-reason-error'">{{ 'maybe.reason.required' | tr }}</p>
      }
      <fieldset class="maybe__when" [attr.aria-describedby]="idPrefix() + '-limit'">
        <legend>{{ 'maybe.deadline.label' | tr }}</legend>
        <div class="maybe__row">
          <app-date-field
            [label]="'maybe.deadline.date' | tr"
            name="maybeDate"
            [inputId]="idPrefix() + '-date'"
            [control]="form.controls.date"
            [dateFilter]="dayFilter"
            [startAt]="form.controls.date.value || null"
            [issue]="tried() && issue() ? ('maybe.deadline.invalid' | tr) : null"
          />
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'maybe.deadline.time' | tr }}</mat-label>
            <input
              matInput
              type="time"
              [id]="idPrefix() + '-time'"
              formControlName="time"
              required
              [attr.aria-invalid]="tried() && !!issue()"
            />
          </mat-form-field>
        </div>
        <p class="maybe__hint" [id]="idPrefix() + '-limit'">{{ 'maybe.deadline.hint' | tr: { date: limitLabel() } }}</p>
        @if (tried() && issue(); as issue) {
          <p class="maybe__error" role="alert">
            {{ issue === 'required' ? ('maybe.deadline.required' | tr) : ('maybe.deadline.invalid' | tr) }}
          </p>
        }
      </fieldset>
      <p class="maybe__hint">{{ reminderNote() }}</p>
      <div class="maybe__actions">
        <button mat-flat-button type="submit" [disabled]="busy()">
          {{ busy() ? ('maybe.sending' | tr) : ('maybe.send' | tr) }}
        </button>
        <button mat-button type="button" [disabled]="busy()" (click)="cancelled.emit()">{{ 'feature.not.now' | tr }}</button>
      </div>
    </form>
  `,
  styles: `
    .maybe {
      display: grid;
      gap: var(--space-3);
      padding: var(--space-4);
      background: var(--color-surface-soft);
      border: 1px dashed var(--color-outline);
      border-radius: var(--radius-control);
    }
    .maybe p {
      margin: 0;
    }
    .maybe__title {
      font-weight: 700;
    }
    .maybe__explain,
    .maybe__hint {
      color: var(--color-text-secondary);
      font-size: 0.875rem;
    }
    .maybe__error {
      color: var(--color-danger);
      font-size: 0.875rem;
    }
    .maybe__when {
      display: grid;
      gap: var(--space-2);
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .maybe__when legend {
      padding: 0;
      margin-block-end: var(--space-2);
      font-weight: 600;
    }
    /* Date and time side by side when there's room; stacked on a phone. */
    .maybe__row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
      gap: var(--space-2);
    }
    mat-form-field {
      width: 100%;
    }
    .maybe__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    button {
      min-height: var(--target-min);
    }
  `,
})
export class MaybeForm {
  private readonly locale = inject(LocaleService);

  /** The latest the deadline may be: when the event starts (an ISO instant from the API). */
  readonly limit = input.required<string>();
  readonly timeZone = input.required<string>();
  readonly busy = input(false);
  /** Keeps ids unique when more than one form could be on a page. */
  readonly idPrefix = input('maybe');
  readonly submitted = output<MaybeSubmission>();
  readonly cancelled = output();

  protected readonly reasonMax = MAYBE_REASON_MAX;
  protected readonly tried = signal(false);
  protected readonly form = new FormGroup({
    reason: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(MAYBE_REASON_MAX), (c) => (c.value.trim() ? null : { required: true })] }),
    date: new FormControl('', { nonNullable: true, validators: Validators.required }),
    time: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  private readonly values = signal(this.form.getRawValue());

  private readonly intl = computed(() => (this.locale.locale() === 'en' ? 'en-US' : this.locale.locale()));
  private readonly limitLocal = computed(() => toFamilyLocal(this.limit(), this.timeZone()));
  protected readonly limitLabel = computed(() => dateTimeLabel(this.limitLocal(), this.intl()));
  protected readonly issue = computed(() => {
    const { date, time } = this.values();
    return deadlineIssue(date && time ? `${date}T${time}` : null, nowIn(this.timeZone(), new Date()), this.limitLocal());
  });
  /** Whether the chosen deadline leaves a full day for the reminder. */
  protected readonly reminderNote = computed(() => {
    const { date, time } = this.values();
    const chosen = date && time ? Date.parse(fromFamilyLocal(`${date}T${time}`, this.timeZone())) : Number.NaN;
    return translate(Number.isFinite(chosen) && chosen - Date.now() < 24 * 3_600_000 ? 'maybe.noReminder' : 'maybe.reminder', this.locale.locale());
  });

  /** Days from today to the day the event starts. */
  protected readonly dayFilter = (day: string | null): boolean => {
    if (!day) return false;
    return day >= nowIn(this.timeZone(), new Date()).slice(0, 10) && day <= this.limitLocal().slice(0, 10);
  };

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.values.set(this.form.getRawValue()));
  }

  protected send(): void {
    this.tried.set(true);
    this.values.set(this.form.getRawValue());
    if (this.form.controls.reason.invalid || this.issue()) {
      return;
    }
    const { reason, date, time } = this.form.getRawValue();
    this.submitted.emit({ reason: reason.trim(), deadline: fromFamilyLocal(`${date}T${time}`, this.timeZone()) });
  }
}
