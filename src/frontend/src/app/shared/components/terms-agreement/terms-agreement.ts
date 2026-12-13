import { ChangeDetectionStrategy, Component, ElementRef, OnInit, inject, input, model, signal, viewChild } from '@angular/core';
import { Api } from '../../../core/api/api';
import { TranslatePipe } from '../../../core/i18n/translations';

let nextId = 0;

/**
 * "I agree to the Terms of Service." on the sign-up pages (#878, Figma page 17, section "#878 · Terms of Service
 * agreement at sign-up"). The box starts unchecked; the link opens the public /terms page in a new tab, so nothing typed
 * is lost. The page asks {@link confirm} before signing up: it returns the version agreed to, or shows the error and
 * moves focus to the box. The server checks the version again; if the terms changed meanwhile, the page calls
 * {@link termsChanged} and the person is asked to agree again.
 */
@Component({
  selector: 'app-terms-agreement',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    @if (changed()) {
      <div class="notice" role="status">
        <p class="notice-title">{{ 'terms.agree.changedTitle' | tr }}</p>
        <p>{{ 'terms.agree.changedBody' | tr }}</p>
      </div>
    }
    <div class="row">
      <input
        #box
        type="checkbox"
        [id]="id"
        [checked]="agreed()"
        (change)="toggle(box.checked)"
        [attr.aria-invalid]="invalid() ? 'true' : null"
        [attr.aria-describedby]="invalid() ? id + '-error' : null"
      />
      <label [for]="id">
        {{ 'terms.agree.before' | tr }}<a href="/terms" target="_blank" rel="noopener">{{ 'terms.agree.link' | tr }}<span class="visually-hidden"> {{ 'terms.agree.newTab' | tr }}</span></a>{{ 'terms.agree.after' | tr }}
      </label>
    </div>
    @if (missing()) {
      <p class="error" [id]="id + '-error'" role="alert">{{ 'terms.agree.required' | tr }}</p>
    } @else if (error(); as error) {
      <p class="error" [id]="id + '-error'" role="alert">{{ error }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-1);
    }
    p {
      margin: 0;
    }
    .row {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      min-height: var(--target-min);
      padding-block: var(--space-3);
    }
    input {
      appearance: none;
      flex: none;
      inline-size: 1.5rem;
      block-size: 1.5rem;
      margin: 0;
      border: 2px solid var(--color-outline);
      border-radius: 6px;
      background: transparent;
      cursor: pointer;
      display: grid;
      place-content: center;
    }
    input[aria-invalid='true'] {
      border-color: var(--color-danger);
    }
    input:checked {
      border-color: var(--color-action);
      background: var(--color-action);
    }
    input:checked::after {
      content: '';
      inline-size: 0.4rem;
      block-size: 0.75rem;
      border: solid var(--color-on-action);
      border-width: 0 2.25px 2.25px 0;
      transform: translateY(-1px) rotate(45deg);
    }
    label {
      flex: 1;
      min-inline-size: 0;
      color: var(--color-text);
      line-height: 1.5;
      cursor: pointer;
    }
    a {
      color: var(--color-action);
      font-weight: 600;
      text-decoration: underline;
    }
    .error {
      color: var(--color-danger);
      font-size: 0.875rem;
    }
    .notice {
      display: grid;
      gap: var(--space-1);
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--color-outline);
      border-radius: var(--radius-control);
      background: var(--color-surface-soft);
      color: var(--color-text);
    }
    .notice-title {
      font-weight: 600;
    }
    .notice p:not(.notice-title) {
      font-size: 0.875rem;
    }
  `,
})
export class TermsAgreement implements OnInit {
  private readonly api = inject(Api);
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  /** Whether the box is ticked. Starts unchecked. */
  readonly agreed = model(false);
  /** A message from the server about the agreement, shown under the box. */
  readonly error = input<string | null>(null);
  /** The person agreed to an older version earlier in this sign-up: say the terms changed from the start. */
  readonly changedOnArrival = input(false);

  protected readonly id = `terms-agreement-${nextId++}`;
  protected readonly changed = signal(false);
  protected readonly missing = signal(false);
  private version: string | null = null;

  protected invalid(): boolean {
    return this.missing() || !!this.error();
  }

  ngOnInit(): void {
    if (this.changedOnArrival()) this.changed.set(true);
    // Read ahead, so signing up doesn't wait for it. A failure here is retried by confirm().
    this.api.termsVersion().then(
      ({ version }) => (this.version ??= version),
      () => undefined,
    );
  }

  /**
   * The version agreed to, ready to send with the sign-up; or null, after showing the error and moving focus to the
   * box, when it isn't ticked. Rejects, like any API call, when the version can't be read.
   */
  async confirm(): Promise<string | null> {
    if (!this.agreed()) {
      this.missing.set(true);
      this.focus();
      return null;
    }
    this.version ??= (await this.api.termsVersion()).version;
    return this.version;
  }

  /** The server says the terms changed during sign-up: clear the box, say so, and use the current version. */
  async termsChanged(): Promise<void> {
    this.agreed.set(false);
    this.missing.set(false);
    this.changed.set(true);
    this.version = null;
    this.focus();
    this.version = (await this.api.termsVersion().catch(() => null))?.version ?? null;
  }

  focus(): void {
    this.box().nativeElement.focus();
  }

  protected toggle(checked: boolean): void {
    this.agreed.set(checked);
    if (checked) this.missing.set(false);
  }
}
