import { LocaleService } from '../../../../core/i18n/locale.service';
import { TranslatePipe, translate } from '../../../../core/i18n/translations';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, Reminder } from '../../../../core/api/api';
import { generalMessage, toProblem } from '../../../../core/api/problem';
import { AuthStore } from '../../../../core/auth/auth.store';
import { FORM_STYLES } from '../../../../shared/styles/form-styles';
import { ReminderForm } from '../../components/reminder-form/reminder-form.component';

/** Edit a reminder (#173): the whole series, at once, with no approval. */
@Component({
  selector: 'app-reminder-edit-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, ReminderForm],
  template: `
    <p class="back"><a routerLink="/calendar">{{ 'feature.calendar' | tr }}</a></p>
    <h1>{{ 'feature.edit.reminder' | tr }}</h1>
    @if (reminder(); as reminder) {
      <app-reminder-form [reminder]="reminder" />
    } @else if (error(); as message) {
      <div class="alert" role="alert">{{ message }}</div>
    } @else {
      <p role="status">{{ 'feature.loading' | tr }}</p>
    }
  `,
  styleUrl: '../add-event-page/add-event-page.component.scss',
  styles: [FORM_STYLES],
})
export class ReminderEditPage implements OnInit {
  private readonly copyLocale = inject(LocaleService);
  private readonly api = inject(Api);
  private readonly family = inject(AuthStore).currentFamily;

  /** The `:reminderId` route parameter. */
  readonly reminderId = input.required<string>();

  protected readonly reminder = signal<Reminder | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    const family = this.family();
    if (!family) {
      return;
    }
    try {
      this.reminder.set(await this.api.reminder(family.id, this.reminderId()));
    } catch (error) {
      const problem = toProblem(error);
      this.error.set(problem.status === 404 ? translate('calendar.reminder.missing', this.copyLocale.locale()) : generalMessage(problem));
    }
  }
}
