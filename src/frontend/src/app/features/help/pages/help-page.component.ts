import { Dialog } from '@angular/cdk/dialog';
import { MatButtonModule } from '@angular/material/button';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SupportDialog } from './support-dialog.component';
import { TranslatePipe } from '../../../core/i18n/translations';

@Component({
  selector: 'app-help-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, MatButtonModule],
  template: `
    <h1>{{ 'help.title' | tr }}</h1>

    <section aria-labelledby="help-faq">
      <h2 id="help-faq">{{ 'help.faq' | tr }}</h2>
      @for (topic of topics; track topic.question) {
        <details>
          <summary>{{ topic.question | tr }}</summary>
          <p>{{ topic.answer | tr }}</p>
        </details>
      }
    </section>

    <section aria-labelledby="help-contact">
      <h2 id="help-contact">{{ 'help.contactHeading' | tr }}</h2>
      <p>{{ 'help.emailInstructions' | tr }}</p>
      <button mat-flat-button type="button" (click)="openSupport()">{{ 'help.contact' | tr }}</button>
      <a [href]="'mailto:' + email">{{ email }}</a>
    </section>
  `,
  styles: `
    section + section {
      margin-block-start: var(--space-6);
    }
    details {
      border-block-end: 1px solid var(--color-divider);
    }
    summary {
      cursor: pointer;
      min-block-size: var(--target-min);
      padding-block: var(--space-2);
      font-weight: 600;
    }
    details p {
      margin-block: 0 var(--space-3);
    }
    a {
      display: flex;
      align-items: center;
      min-block-size: var(--target-min);
      max-inline-size: 100%;
      overflow-wrap: anywhere;
    }
  `,
})
export class HelpPage {
  private readonly dialog = inject(Dialog);
  protected readonly topics = [
    { question: 'help.signInQuestion', answer: 'help.signInAnswer' },
    { question: 'help.inviteQuestion', answer: 'help.inviteAnswer' },
    { question: 'help.calendarQuestion', answer: 'help.calendarAnswer' },
  ] as const;
  protected readonly email = 'support@parenthesisfamily.com';

  protected openSupport(): void {
    this.dialog.open(SupportDialog, {
      ariaLabelledBy: 'support-dialog-title',
      ariaModal: true,
      width: 'min(30rem, calc(100vw - 2rem))',
      maxHeight: 'calc(100dvh - 2rem)',
    });
  }
}
