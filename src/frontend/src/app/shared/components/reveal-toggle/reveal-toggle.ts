import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translations';
import { Icon } from '../icon/icon';

/**
 * The eye button inside a secret field (Figma "Show password" in the Request #1 text field, #697): shows or hides
 * what was typed. Place it as the field's suffix: `<app-reveal-toggle matSuffix [input]="pin" />`.
 */
@Component({
  selector: 'app-reveal-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Icon],
  template: `
    <button type="button" class="reveal" [attr.aria-pressed]="shown()" (click)="toggle()"
      [attr.aria-label]="(shown() ? 'feature.hide.pin' : 'feature.show.pin') | tr">
      <app-icon [name]="shown() ? 'eye-off' : 'eye'" [size]="24" />
    </button>
  `,
  styles: `
    :host { display: inline-flex; }
    .reveal {
      display: inline-grid;
      place-items: center;
      inline-size: var(--target-min, 44px);
      block-size: var(--target-min, 44px);
      margin-inline-end: 4px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--color-text-secondary);
      cursor: pointer;
    }
    .reveal:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
    .reveal:focus-visible { outline: 3px solid var(--color-focus); outline-offset: 0; }
  `,
})
export class RevealToggle {
  /** The secret field this button reveals. */
  readonly input = input.required<HTMLInputElement>();
  protected readonly shown = signal(false);

  protected toggle(): void {
    const shown = !this.shown();
    this.shown.set(shown);
    this.input().type = shown ? 'text' : 'password';
  }
}
