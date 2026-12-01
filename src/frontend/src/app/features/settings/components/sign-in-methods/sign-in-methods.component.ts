import { ChangeDetectionStrategy, Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Api, GoogleSignInStatus } from '../../../../core/api/api';
import { fullMessage, generalMessage, toProblem } from '../../../../core/api/problem';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { TranslatePipe, translate } from '../../../../core/i18n/translations';
import { OPEN_EXTERNAL } from '../../../../core/navigation/open-external';
import { Toasts } from '../../../../shared/components/toast/toasts';

/**
 * How this parent signs in (#642): email and password, and Google if it's linked. Linking goes through Google and then
 * the same proof and "Link Google" confirmation as at sign-in. Google can be unlinked only while a password remains, so
 * nobody is locked out; a Google-only parent can add a password here. Password recovery stays "Forgot your password?".
 * None of this touches the Google account their integrations use.
 */
@Component({
  selector: 'app-sign-in-methods',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  template: `
    <p class="muted">{{ 'google.methods.help' | tr }}</p>
    @if (error(); as error) {
      <p class="alert" role="alert">{{ error }}</p>
    }
    @if (status(); as status) {
      <dl class="methods">
        <div>
          <dt>{{ 'google.methods.password' | tr }}</dt>
          <dd>{{ (status.hasPassword ? 'google.methods.passwordSet' : 'google.methods.passwordNone') | tr }}</dd>
        </div>
        @if (status.available || status.linked) {
          <div>
            <dt>{{ 'google.methods.google' | tr }}</dt>
            <dd>
              @if (status.linked) {
                {{ 'google.methods.linkedAs' | tr: { email: status.email ?? '' } }}
              } @else {
                {{ 'google.methods.notLinked' | tr }}
              }
            </dd>
          </div>
        }
      </dl>

      @if (status.hasPassword) {
        <p class="muted">{{ 'google.methods.recovery' | tr }}</p>
      } @else {
        <form [formGroup]="form" (ngSubmit)="addPassword()" novalidate aria-labelledby="add-password-heading">
          <h3 id="add-password-heading">{{ 'google.methods.addPassword' | tr }}</h3>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'google.methods.newPassword' | tr }}</mat-label>
            <input matInput type="password" formControlName="password" autocomplete="new-password" required />
            <mat-hint>{{ 'google.methods.passwordHint' | tr }}</mat-hint>
          </mat-form-field>
          @if (passwordError(); as message) {
            <p class="error" role="alert">{{ message }}</p>
          }
          <div class="actions">
            <button mat-flat-button type="submit" [disabled]="busy()">
              {{ (busy() ? 'google.methods.saving' : 'google.methods.savePassword') | tr }}
            </button>
          </div>
        </form>
      }

      @if (confirming()) {
        <div class="panel" role="group" aria-labelledby="unlink-google-heading">
          <h3 id="unlink-google-heading" #confirmHeading tabindex="-1">{{ 'google.methods.unlinkHeading' | tr }}</h3>
          <p>{{ 'google.methods.unlinkBody' | tr }}</p>
          <div class="actions">
            <button mat-flat-button type="button" [disabled]="busy()" (click)="unlink()">
              {{ (busy() ? 'google.methods.unlinking' : 'google.methods.unlink') | tr }}
            </button>
            <button mat-button type="button" [disabled]="busy()" (click)="confirming.set(false)">{{ 'feature.cancel' | tr }}</button>
          </div>
        </div>
      } @else if (status.linked) {
        <div class="actions">
          <button
            mat-stroked-button
            type="button"
            [disabled]="busy() || !status.canUnlink"
            [attr.aria-describedby]="status.canUnlink ? null : 'unlink-blocked'"
            (click)="askToUnlink()"
          >
            {{ 'google.methods.unlink' | tr }}
          </button>
        </div>
        @if (!status.canUnlink) {
          <p class="muted" id="unlink-blocked">{{ 'google.methods.unlinkBlocked' | tr }}</p>
        }
      } @else if (status.available) {
        <div class="actions">
          <button mat-stroked-button type="button" [disabled]="busy()" (click)="link()">
            {{ (busy() ? 'google.signIn.opening' : 'google.methods.link') | tr }}
          </button>
        </div>
      }
    } @else if (!error()) {
      <p class="muted">{{ 'feature.loading' | tr }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
    }
    p,
    h3,
    dl,
    dd {
      margin: 0;
    }
    h3 {
      font-size: var(--font-size-body);
    }
    .methods {
      display: grid;
      gap: var(--space-2);
    }
    .methods div {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
    }
    dt {
      font-weight: 600;
    }
    dd {
      overflow-wrap: anywhere;
    }
    form {
      display: grid;
      gap: var(--space-2);
    }
    mat-form-field {
      width: 100%;
      max-width: 28rem;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    button {
      min-height: var(--target-min);
    }
    .panel {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-3);
      border: 1px solid var(--color-divider);
      border-radius: var(--radius-control);
    }
    .muted {
      color: var(--color-text-secondary);
    }
    .error {
      color: var(--color-danger);
    }
    .alert {
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--color-danger);
      border-radius: var(--radius-control);
      background: var(--color-status-rejected-bg);
    }
  `,
})
export class SignInMethods implements OnInit {
  private readonly api = inject(Api);
  private readonly locale = inject(LocaleService);
  private readonly toasts = inject(Toasts);
  private readonly openExternal = inject(OPEN_EXTERNAL);
  private readonly confirmHeading = viewChild<ElementRef<HTMLElement>>('confirmHeading');

  protected readonly status = signal<GoogleSignInStatus | null>(null);
  protected readonly busy = signal(false);
  protected readonly confirming = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly passwordError = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({ password: ['', Validators.required] });

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.status.set(await this.api.googleSignInStatus());
    } catch (error) {
      this.error.set(generalMessage(toProblem(error)));
    }
  }

  protected async link(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const { url } = await this.api.googleStart('Link', this.locale.locale());
      this.openExternal(url);
    } catch (error) {
      this.error.set(fullMessage(toProblem(error)));
      this.busy.set(false);
    }
  }

  protected askToUnlink(): void {
    this.confirming.set(true);
    setTimeout(() => this.confirmHeading()?.nativeElement.focus());
  }

  protected async unlink(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.googleUnlink();
      this.confirming.set(false);
      this.toasts.show(translate('google.methods.unlinked', this.locale.locale()));
      await this.load();
    } catch (error) {
      this.error.set(fullMessage(toProblem(error)));
    } finally {
      this.busy.set(false);
    }
  }

  protected async addPassword(): Promise<void> {
    if (this.form.invalid) {
      this.passwordError.set(translate('google.link.passwordRequired', this.locale.locale()));
      return;
    }
    this.busy.set(true);
    this.passwordError.set(null);
    try {
      await this.api.addPassword(this.form.getRawValue().password);
      this.form.reset();
      this.toasts.show(translate('google.methods.passwordAdded', this.locale.locale()));
      await this.load();
    } catch (error) {
      this.passwordError.set(fullMessage(toProblem(error)));
    } finally {
      this.busy.set(false);
    }
  }
}
