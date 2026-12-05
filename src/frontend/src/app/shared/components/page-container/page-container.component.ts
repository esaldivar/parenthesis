import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type PageWidth = 'default' | 'wide' | 'form' | 'reading' | 'full';

@Component({
  // Keep the page's native landmark and its ARIA attributes on the layout host.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: '[appPageContainer]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  host: {
    '[attr.data-page-width]': 'width()',
    '[class.page-container--flush]': '!gutters()',
  },
  styles: `
    :host {
      box-sizing: border-box;
      display: block;
      inline-size: 100%;
      min-inline-size: 0;
      max-inline-size: var(--layout-default);
      margin-inline: auto;
      padding-inline: var(--space-4);
    }
    :host([data-page-width='wide']) { max-inline-size: var(--layout-wide); }
    :host([data-page-width='form']) { max-inline-size: var(--layout-form); }
    :host([data-page-width='reading']) { max-inline-size: var(--layout-reading); }
    :host([data-page-width='full']) { max-inline-size: none; }

    @media (min-width: 48rem) {
      :host { padding-inline: var(--space-6); }
    }
    @media (min-width: 64rem) {
      :host { padding-inline: var(--space-8); }
    }
    :host(.page-container--flush) { padding-inline: 0; }
  `,
})
export class PageContainer {
  readonly width = input<PageWidth>('default');
  readonly gutters = input(true);
}
