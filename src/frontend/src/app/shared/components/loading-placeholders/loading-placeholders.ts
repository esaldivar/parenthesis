import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Rounded placeholder bars under a state panel's loading text (Figma "Loading placeholder" layers, e.g. What Helps
 * 882:3725, Emergency Contacts 729:15007, Shared Caregivers 635:3500). Decorative: the panel's status text is what's
 * announced, so the bars are hidden from assistive technology. Heights are in CSS pixels, one bar each.
 */
@Component({
  selector: 'app-loading-placeholders',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `@for (height of heights(); track $index) {<span class="bar" [style.block-size.px]="height"></span>}`,
  styles: `
    :host { display: grid; gap: var(--loading-placeholder-gap, 1rem); }
    .bar { display: block; border-radius: 0.5rem; background: var(--loading-placeholder-color, var(--color-state-inset)); }
    @media (forced-colors: active) {
      .bar { border: 1px solid CanvasText; }
    }
  `,
})
export class LoadingPlaceholders {
  readonly heights = input<readonly number[]>([44, 44]);
}
