import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Api } from '../../../../core/api/api';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { TranslatePipe, translate } from '../../../../core/i18n/translations';
import { OPEN_EXTERNAL } from '../../../../core/navigation/open-external';
import type { TermsAgreement } from '../../../../shared/components/terms-agreement/terms-agreement';
import { NativeApp } from '../../../../core/native/native-app';

/**
 * "Continue with Google" beside email and password (#642), on the sign-in and registration pages. Shown only when the
 * server has sign-in with Google set up; otherwise nothing is rendered. New and existing parents use the same button:
 * the server decides whether that signs them in, starts a new account, or asks them to prove an existing one first.
 * On the sign-up page the Terms of Service agreement (#878) must be ticked first, and its version goes with the start.
 * From the sign-in page there's no box: a new Google account is asked to agree on the way back (#878).
 */
@Component({
  selector: 'app-google-sign-in-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, TranslatePipe],
  template: `
    @if (available()) {
      <div class="google">
        <p class="divider" aria-hidden="true"><span>{{ 'google.signIn.or' | tr }}</span></p>
        @if (error(); as error) {
          <p class="alert" role="alert">{{ error }}</p>
        }
        <button mat-stroked-button type="button" [disabled]="busy()" (click)="start()" aria-describedby="google-sign-in-scopes">
          <svg class="mark" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
            <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
            <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
            <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
            <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
          </svg>
          {{ (busy() ? 'google.signIn.opening' : 'google.signIn.continue') | tr }}
        </button>
        <p class="note" id="google-sign-in-scopes">{{ 'google.signIn.scopes' | tr }}</p>
      </div>
    }
  `,
  styles: `
    .google {
      display: grid;
      gap: var(--space-3);
      margin-top: var(--space-4);
    }
    p {
      margin: 0;
    }
    .divider {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      color: var(--color-text-secondary);
    }
    .divider::before,
    .divider::after {
      content: '';
      flex: 1;
      border-top: 1px solid var(--color-divider);
    }
    button {
      min-height: var(--target-min);
      width: 100%;
    }
    .mark {
      width: 1.125rem;
      height: 1.125rem;
      margin-inline-end: var(--space-2);
      vertical-align: -0.2em;
    }
    .note {
      color: var(--color-text-secondary);
      font-size: 0.875rem;
    }
    .alert {
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--color-danger);
      border-radius: var(--radius-control);
      background: var(--color-status-rejected-bg);
    }
  `,
})
export class GoogleSignInButton implements OnInit {
  private readonly api = inject(Api);
  private readonly locale = inject(LocaleService);
  private readonly openExternal = inject(OPEN_EXTERNAL);
  private readonly native = inject(NativeApp);

  protected readonly available = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The sign-up page's Terms of Service agreement (#878). Without one (the sign-in page), nothing is agreed here. */
  readonly terms = input<TermsAgreement | null>(null);

  ngOnInit(): void {
    // The installed app can't use Google yet: it needs the system sign-in sheet, the proof of concept's second step
    // (ADR-0011). Email and password still work there.
    if (this.native.isNative) return;
    // Unknown or unreachable means not offered: email and password still work.
    this.api.googleAvailable().then(
      (result) => this.available.set(result.available),
      () => this.available.set(false),
    );
  }

  protected async start(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const terms = this.terms();
      const termsVersion = terms ? await terms.confirm() : null;
      if (terms && !termsVersion) {
        this.busy.set(false);
        return;
      }
      const { url } = await this.api.googleStart('SignIn', this.locale.locale(), termsVersion);
      this.openExternal(url);
    } catch {
      this.error.set(translate('google.signIn.startError', this.locale.locale()));
      this.busy.set(false);
    }
  }
}
