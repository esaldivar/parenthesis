import { LocaleService } from '../../../../core/i18n/locale.service';
import { TranslatePipe, translate } from '../../../../core/i18n/translations';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { generalMessage, toProblem } from '../../../../core/api/problem';
import { AuthStore } from '../../../../core/auth/auth.store';
import { AUTH_PAGE_STYLES, FORM_STYLES } from '../../../../shared/styles/form-styles';

/**
 * Password sign-in from the picker: for a parent without a parent PIN yet, and for recovering a forgotten, paused or
 * locked PIN (#153). Then, like any password sign-in, the parent may be asked whether this is a shared device.
 */
@Component({
  selector: 'app-parent-password-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule],
  template: `
    <h1>{{ 'feature.hi' | tr }} {{ name() }}</h1>
    <p class="lead">
      {{ 'feature.enter.your.email.and.password.to.continue' | tr }}
    </p>

    @if (error(); as error) {
      <div class="alert" role="alert">{{ error }}</div>
    }

    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'feature.email' | tr }}</mat-label>
        <input matInput type="email" formControlName="email" autocomplete="username" required />
        @if (form.controls.email.hasError('required')) {
          <mat-error>{{ 'feature.enter.your.email.address' | tr }}</mat-error>
        } @else if (form.controls.email.hasError('email')) {
          <mat-error>{{ 'feature.enter.a.valid.email.address' | tr }}</mat-error>
        }
      </mat-form-field>

      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'feature.password' | tr }}</mat-label>
        <input matInput type="password" formControlName="password" autocomplete="current-password" required />
        @if (form.controls.password.hasError('required')) {
          <mat-error>{{ 'feature.enter.your.password' | tr }}</mat-error>
        }
      </mat-form-field>

      <div class="actions">
        <button mat-flat-button type="submit" [disabled]="busy()">{{ busy() ? ('feature.signing.in' | tr) : ('feature.continue' | tr) }}</button>
      </div>
    </form>

    <div class="links">
      <a routerLink="/profiles">{{ 'feature.back.to.profiles' | tr }}</a>
      <a routerLink="/forgot-password">{{ 'feature.forgot.your.password' | tr }}</a>
    </div>
  `,
  styles: [FORM_STYLES, AUTH_PAGE_STYLES],
})
export class ParentPasswordPage {
  private readonly copyLocale = inject(LocaleService);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  /** The parent's membership id, from the route. */
  readonly id = input.required<string>();

  protected readonly name = computed(
    () => this.auth.device()?.profiles.find((p) => p.kind === 'parent' && p.id === this.id())?.name ?? 'there',
  );
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const { email, password } = this.form.getRawValue();
      await this.auth.signIn(email.trim(), password);
      if (await this.auth.shouldOfferSharedSetup()) {
        await this.router.navigate(['/shared-device/setup'], { replaceUrl: true });
      } else {
        await this.router.navigateByUrl('/', { replaceUrl: true });
      }
    } catch (error) {
      const problem = toProblem(error);
      this.error.set(
        problem.status === 401 ? translate('profile.password.invalid', this.copyLocale.locale()) : generalMessage(problem),
      );
    } finally {
      this.busy.set(false);
    }
  }
}
