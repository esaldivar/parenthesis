import { ChangeDetectionStrategy, Component, OnInit, WritableSignal, computed, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api, GoogleSignInResult } from '../../../../core/api/api';
import { fullMessage, toProblem } from '../../../../core/api/problem';
import { AuthStore } from '../../../../core/auth/auth.store';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { TranslatePipe, translate } from '../../../../core/i18n/translations';
import { PendingInvitation } from '../../../../core/invitations/pending-invitation';
import { TermsAgreement } from '../../../../shared/components/terms-agreement/terms-agreement';
import { Toasts } from '../../../../shared/components/toast/toasts';
import { AUTH_PAGE_STYLES, FORM_STYLES } from '../../../../shared/styles/form-styles';

/**
 * Where Google sends a person back after signing in (#642). The code and state leave the address bar first. The server
 * decides what happens: a linked account signs in; a new verified email starts a new account, which then goes through
 * the same family and co-parent onboarding as an email sign-up; an existing account with that email must be proven
 * (its password, or a link emailed to it) and then the person confirms "Link Google". Nothing links without that "Yes".
 * A new account needs the current Terms of Service agreed to (#878): when that didn't happen on the sign-up page (or
 * the terms changed meanwhile), this page asks for it, and nothing is created until the person agrees.
 */
@Component({
  selector: 'app-google-callback-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, TranslatePipe, TermsAgreement],
  template: `
    <h1>{{ heading() | tr }}</h1>

    @switch (step()) {
      @case ('working') {
        <p class="lead" role="status">{{ 'google.callback.working' | tr }}</p>
      }
      @case ('failed') {
        <div class="alert" role="alert">{{ error() }}</div>
        <div class="links">
          @if (signedIn) {
            <a routerLink="/settings">{{ 'google.callback.backSettings' | tr }}</a>
          } @else {
            <a routerLink="/sign-in">{{ 'google.callback.back' | tr }}</a>
          }
        </div>
      }
      @case ('prove') {
        <p class="lead">{{ (signedIn ? 'google.link.signedIn' : 'google.link.existing') | tr: { email: email() } }}</p>
        <p class="note">{{ 'google.link.nothingYet' | tr }}</p>
        @if (error(); as error) {
          <div class="alert" role="alert">{{ error }}</div>
        }
        @if (emailSent()) {
          <div class="status" role="status">{{ 'google.link.emailSent' | tr }}</div>
        } @else {
          @if (hasPassword()) {
            <form [formGroup]="form" (ngSubmit)="usePassword()" novalidate>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>{{ 'google.link.password' | tr }}</mat-label>
                <input matInput type="password" formControlName="password" autocomplete="current-password" required />
                @if (form.controls.password.hasError('required')) {
                  <mat-error>{{ 'google.link.passwordRequired' | tr }}</mat-error>
                }
              </mat-form-field>
              <div class="actions">
                <button mat-flat-button type="submit" [disabled]="busy()">
                  {{ (busy() ? 'google.link.checking' : 'google.link.usePassword') | tr }}
                </button>
              </div>
            </form>
            <p class="note">{{ 'google.link.orEmail' | tr }}</p>
          } @else {
            <p class="note">{{ 'google.link.emailOnly' | tr }}</p>
          }
          <div class="actions">
            <button mat-stroked-button type="button" [disabled]="busy()" (click)="sendEmail()">
              {{ (sending() ? 'google.link.sending' : 'google.link.sendEmail') | tr }}
            </button>
          </div>
        }
        <div class="links">
          <a [routerLink]="signedIn ? '/settings' : '/sign-in'">{{ 'google.link.cancel' | tr }}</a>
        </div>
      }
      @case ('terms') {
        <p class="lead">{{ 'google.terms.lead' | tr: { email: email() } }}</p>
        @if (error(); as error) {
          <div class="alert" role="alert">{{ error }}</div>
        }
        <app-terms-agreement [(agreed)]="agreed" [error]="termsError()" [changedOnArrival]="termsChanged()" />
        <div class="actions">
          <button mat-flat-button type="button" [disabled]="busy()" (click)="acceptTerms()">
            {{ (busy() ? 'register.creating' : 'register.create') | tr }}
          </button>
        </div>
        <div class="links">
          <a routerLink="/sign-in">{{ 'google.terms.cancel' | tr }}</a>
        </div>
      }
      @case ('confirm') {
        <p class="lead">{{ 'google.link.confirmBody' | tr: { email: email() } }}</p>
        @if (error(); as error) {
          <div class="alert" role="alert">{{ error }}</div>
        }
        <div class="actions">
          <button mat-flat-button type="button" [disabled]="busy()" (click)="confirm()">
            {{ (busy() ? 'google.link.linking' : 'google.link.confirm') | tr }}
          </button>
          <a mat-button [routerLink]="signedIn ? '/settings' : '/sign-in'">{{ 'google.link.cancel' | tr }}</a>
        </div>
      }
    }
  `,
  styles: [
    FORM_STYLES,
    AUTH_PAGE_STYLES,
    `
      .note {
        color: var(--color-text-secondary);
        margin: 0 0 var(--space-3);
      }
      .actions {
        margin-bottom: var(--space-3);
      }
      .actions a {
        min-height: var(--target-min);
      }
    `,
  ],
})
export class GoogleCallbackPage implements OnInit {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthStore);
  private readonly locale = inject(LocaleService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly pending = inject(PendingInvitation);

  /** A signed-in parent linking Google from Settings, rather than someone signing in. */
  protected readonly signedIn = this.auth.status() === 'signed-in';
  protected readonly step = signal<'working' | 'failed' | 'prove' | 'confirm' | 'terms'>('working');
  /** The Terms of Service agreement for a new account (#878); it starts unchecked. */
  protected readonly agreed = signal(false);
  protected readonly termsError = signal<string | null>(null);
  protected readonly termsChanged = signal(false);
  private readonly terms = viewChild(TermsAgreement);
  protected readonly email = signal('');
  protected readonly hasPassword = signal(true);
  protected readonly busy = signal(false);
  protected readonly sending = signal(false);
  protected readonly emailSent = signal(false);
  protected readonly error = signal<string | null>(null);
  private linkToken = '';

  protected readonly heading = computed(() => {
    const step = this.step();
    if (step === 'terms') return 'google.terms.title';
    return step === 'prove' || step === 'confirm' ? 'google.link.title' : 'google.callback.title';
  });
  protected readonly form = inject(NonNullableFormBuilder).group({ password: ['', Validators.required] });

  ngOnInit(): void {
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const [code, state, denied] = [params.get('code'), params.get('state'), params.get('error')];
    // Drop the one-time code from the address bar and history before anything else.
    await this.router.navigate([], { queryParams: {}, replaceUrl: true });
    if (denied || !code || !state) {
      this.fail(translate(denied === 'access_denied' ? 'google.callback.denied' : 'google.callback.failed', this.locale.locale()));
      return;
    }
    try {
      await this.handle(await this.api.googleComplete(code, state));
    } catch (error) {
      this.fail(fullMessage(toProblem(error)));
    }
  }

  protected async usePassword(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    await this.run(this.busy, async () => this.handle(await this.api.googleLinkWithPassword(this.linkToken, this.form.getRawValue().password)));
  }

  protected async sendEmail(): Promise<void> {
    await this.run(this.sending, async () => {
      await this.api.googleLinkByEmail(this.linkToken);
      this.emailSent.set(true);
    });
  }

  protected async confirm(): Promise<void> {
    await this.run(this.busy, async () => this.handle(await this.api.googleConfirmLink(this.linkToken)));
  }

  /** "Create account" on the terms step: makes the account with the agreement and signs in. */
  protected async acceptTerms(): Promise<void> {
    const terms = this.terms();
    if (!terms) return;
    this.busy.set(true);
    this.error.set(null);
    this.termsError.set(null);
    try {
      const version = await terms.confirm();
      if (version) await this.handle(await this.api.googleAcceptTerms(this.linkToken, version));
    } catch (error) {
      const problem = toProblem(error);
      if (problem.status === 409 && problem.reason === 'terms-changed') {
        await terms.termsChanged();
      } else if (problem.status === 400 && problem.errors['terms']) {
        this.termsError.set(fullMessage(problem));
        terms.focus();
      } else if (problem.status === 400) {
        // The ten-minute sign-in expired or belongs to another browser: only starting again helps.
        this.fail(fullMessage(problem));
      } else {
        this.error.set(fullMessage(problem));
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async run(flag: WritableSignal<boolean>, action: () => Promise<void>): Promise<void> {
    flag.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      const problem = toProblem(error);
      this.error.set(fullMessage(problem));
      if (problem.status === 400) {
        // The ten-minute flow expired or belongs to another browser: only starting again helps.
        this.fail(fullMessage(problem));
      }
    } finally {
      flag.set(false);
    }
  }

  private async handle(result: GoogleSignInResult): Promise<void> {
    this.email.set(result.email ?? '');
    switch (result.outcome) {
      case 'LinkRequired':
        this.linkToken = result.linkToken ?? '';
        this.hasPassword.set(result.hasPassword !== false);
        this.step.set('prove');
        return;
      case 'TermsRequired':
        this.linkToken = result.linkToken ?? '';
        this.step.set('terms');
        // Agreed on the sign-up page, but the terms changed before Google sent the person back.
        this.termsChanged.set(result.termsChanged === true);
        return;
      case 'ConfirmLink':
        this.linkToken = result.linkToken ?? '';
        this.step.set('confirm');
        return;
      case 'Linked':
        if (this.signedIn) {
          // Linking rotated the account's security stamp; this browser's session is renewed below.
          await this.auth.adoptSignIn();
          this.toasts.show(translate('google.link.done', this.locale.locale()));
          await this.router.navigateByUrl('/settings', { replaceUrl: true });
          return;
        }
        this.toasts.show(translate('google.link.done', this.locale.locale()));
        await this.afterSignIn();
        return;
      case 'SignedIn':
      case 'Created':
        await this.afterSignIn();
        return;
    }
  }

  /** As after a password sign-in: an invitation first, then the shared-device question, then the app's own guards. */
  private async afterSignIn(): Promise<void> {
    await this.auth.adoptSignIn();
    if (this.pending.peek()) {
      await this.router.navigateByUrl('/invitations/accept', { replaceUrl: true });
    } else if (await this.auth.shouldOfferSharedSetup()) {
      await this.router.navigateByUrl('/shared-device/setup', { replaceUrl: true });
    } else {
      await this.router.navigateByUrl('/', { replaceUrl: true });
    }
  }

  private fail(message: string): void {
    this.error.set(message);
    this.step.set('failed');
  }
}
