import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../../../core/api/api';
import { fullMessage, generalMessage, toProblem } from '../../../../core/api/problem';
import { PendingInvitation } from '../../../../core/invitations/pending-invitation';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { GoogleSignInButton } from '../../components/google-sign-in-button/google-sign-in-button.component';
import { TranslatePipe } from '../../../../core/i18n/translations';
import { TermsAgreement } from '../../../../shared/components/terms-agreement/terms-agreement';
import { AUTH_PAGE_STYLES, FORM_STYLES } from '../../../../shared/styles/form-styles';

const MIN_PASSWORD = 12; // Matches the API's policy (NIST 800-63B: length, not composition rules).

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const { password, confirmPassword } = group.value as { password: string; confirmPassword: string };
  return confirmPassword && password !== confirmPassword ? { mismatch: true } : null;
}

@Component({
  selector: 'app-register-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, TranslatePipe, GoogleSignInButton, TermsAgreement],
  template: `
    <h1>{{ 'register.title' | tr }}</h1>
    @if (invited()) {
      <p class="lead">
        {{ 'register.invited' | tr }}
      </p>
    } @else {
      <p class="lead">{{ 'register.lead' | tr }}</p>
    }

    @if (error(); as error) {
      <div class="alert" role="alert">{{ error }}</div>
    }

    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'register.name' | tr }}</mat-label>
        <input matInput formControlName="displayName" autocomplete="name" required maxlength="80" />
        <mat-hint>{{ 'register.nameHint' | tr }}</mat-hint>
        @if (form.controls.displayName.invalid) {
          <mat-error>{{ serverErrors()['displayName'] ?? ('register.nameRequired' | tr) }}</mat-error>
        }
      </mat-form-field>

      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'signIn.email' | tr }}</mat-label>
        <input matInput type="email" formControlName="email" autocomplete="email" required />
        @if (form.controls.email.invalid) {
          <mat-error>{{ serverErrors()['email'] ?? ('signIn.emailInvalid' | tr) }}</mat-error>
        }
      </mat-form-field>

      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'signIn.password' | tr }}</mat-label>
        <input matInput type="password" formControlName="password" autocomplete="new-password" required />
        <mat-hint>{{ 'register.passwordHint' | tr }}</mat-hint>
        @if (form.controls.password.invalid) {
          <mat-error>{{ serverErrors()['password'] ?? ('reset.validation' | tr) }}</mat-error>
        }
      </mat-form-field>

      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'register.confirmPassword' | tr }}</mat-label>
        <input
          matInput
          type="password"
          formControlName="confirmPassword"
          autocomplete="new-password"
          required
          [attr.aria-invalid]="mismatch() ? 'true' : null"
          aria-describedby="password-mismatch"
        />
        @if (form.controls.confirmPassword.hasError('required') && form.controls.confirmPassword.touched) {
          <mat-error>{{ 'register.confirmRequired' | tr }}</mat-error>
        }
      </mat-form-field>
      <p id="password-mismatch" class="field-error" aria-live="polite">
        @if (mismatch()) {
          {{ 'register.mismatch' | tr }}
        }
      </p>

      <app-terms-agreement #agreement [(agreed)]="agreed" [error]="termsError()" />

      <div class="actions">
        <button mat-flat-button type="submit" [disabled]="busy()">{{ (busy() ? 'register.creating' : 'register.create') | tr }}</button>
      </div>
    </form>

    <!-- The same agreement covers "Continue with Google" here (#878). -->
    <app-google-sign-in-button [terms]="agreement" />

    <div class="links">
      <a routerLink="/sign-in">{{ 'register.already' | tr }}</a>
    </div>
  `,
  styles: [
    FORM_STYLES,
    AUTH_PAGE_STYLES,
    `
      .field-error {
        margin: 0;
        min-height: 0;
        color: var(--color-danger);
        font-size: 0.875rem;
      }
    `,
  ],
})
export class RegisterPage implements OnInit {
  private readonly api = inject(Api);
  private readonly locale = inject(LocaleService);
  private readonly router = inject(Router);
  private readonly pending = inject(PendingInvitation);

  /** Present when opened from a "Sign up to join" invitation email. */
  readonly token = input<string>();
  protected readonly invited = signal(false);

  protected readonly minPassword = MIN_PASSWORD;
  protected readonly form = inject(NonNullableFormBuilder).group({
    displayName: ['', [Validators.required, Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(MIN_PASSWORD)]],
    confirmPassword: ['', Validators.required],
  }, { validators: passwordsMatch });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly serverErrors = signal<Record<string, string>>({});
  /** The Terms of Service agreement (#878); it starts unchecked. */
  protected readonly agreed = signal(false);
  protected readonly termsError = signal<string | null>(null);
  protected readonly terms = viewChild.required(TermsAgreement);

  ngOnInit(): void {
    const token = this.token();
    if (token) {
      this.pending.save(token);
      // Keep the one-time token out of browser history.
      void this.router.navigate([], { queryParams: {}, replaceUrl: true });
    }
    this.invited.set(this.pending.peek() !== null);
  }

  protected mismatch(): boolean {
    return this.form.hasError('mismatch') && this.form.controls.confirmPassword.touched;
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      if (!this.agreed()) await this.terms().confirm().catch(() => null);
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.termsError.set(null);
    this.serverErrors.set({});
    const { displayName, email, password } = this.form.getRawValue();
    try {
      const termsVersion = await this.terms().confirm();
      if (!termsVersion) return;
      await this.api.register({ displayName: displayName.trim(), email: email.trim(), password, language: this.locale.locale(), termsVersion });
      // The email travels in navigation state, not the URL, so it stays out of history and logs.
      await this.router.navigateByUrl('/check-email', { state: { email: email.trim() } });
    } catch (error) {
      const problem = toProblem(error);
      const fields = Object.entries(problem.errors).filter(([field]) => field in this.form.controls);
      if (problem.status === 409 && problem.reason === 'terms-changed') {
        // The terms changed while this page was open: the person reviews them and agrees again.
        await this.terms().termsChanged();
      } else if (problem.status === 400 && problem.errors['terms']) {
        this.termsError.set(fullMessage(problem));
        this.terms().focus();
      } else if (problem.status === 400 && fields.length > 0) {
        this.serverErrors.set(Object.fromEntries(fields.map(([field, messages]) => [field, messages.join(' ')])));
        for (const [field] of fields) {
          this.form.get(field)!.setErrors({ server: true });
        }
        this.form.markAllAsTouched();
      } else if ((problem.status === 403 || problem.status === 503) && problem.title) {
        // 403: an invite-only site (the development site): say so, and who to ask.
        // 503: the agreement couldn't be saved, so no account was made; trying again is safe.
        this.error.set([problem.title, problem.detail].filter(Boolean).join(' '));
      } else {
        this.error.set(generalMessage(problem));
      }
    } finally {
      this.busy.set(false);
    }
  }
}
