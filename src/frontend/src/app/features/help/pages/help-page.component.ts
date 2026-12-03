import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translations';

@Component({
  selector: 'app-help-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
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
      <h2 id="help-contact">{{ 'help.contact' | tr }}</h2>
      <p>{{ 'help.emailInstructions' | tr }}</p>
      <a [href]="'mailto:' + email" [attr.aria-label]="('help.contact' | tr) + ' (' + email + ')'">{{ email }}</a>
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
      display: inline-flex;
      align-items: center;
      min-block-size: var(--target-min);
      max-inline-size: 100%;
      overflow-wrap: anywhere;
    }
  `,
})
export class HelpPage {
  protected readonly topics = [
    { question: 'help.signInQuestion', answer: 'help.signInAnswer' },
    { question: 'help.inviteQuestion', answer: 'help.inviteAnswer' },
    { question: 'help.calendarQuestion', answer: 'help.calendarAnswer' },
  ] as const;
  protected readonly email = 'support@parenthesisfamily.com';
}
