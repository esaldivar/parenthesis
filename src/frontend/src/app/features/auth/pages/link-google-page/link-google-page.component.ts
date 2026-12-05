import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../../../core/api/api';
import { fullMessage, toProblem } from '../../../../core/api/problem';
import { TranslatePipe } from '../../../../core/i18n/translations';
import { AUTH_PAGE_STYLES, FORM_STYLES } from '../../../../shared/styles/form-styles';

/**
 * Opened from the "Link Google" email (#642): says which Google account would be linked, and links it only when the
 * person chooses "Link Google". It doesn't sign anyone in; they sign in with Google (or their password) afterwards.
 * The token leaves the address bar first.
 */
@Component({
  selector: 'app-link-google-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatButtonModule, TranslatePipe],
  template: `
    <h1>{{ 'google.link.emailTitle' | tr }}</h1>
    @switch (step()) {
      @case ('loading') {
        <p class="lead" role="status">{{ 'google.link.emailLoading' | tr }}</p>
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
          <a mat-button routerLink="/sign-in">{{ 'google.link.cancel' | tr }}</a>
        </div>
      }
      @case ('done') {
        <div class="status" role="status">{{ 'google.link.emailDone' | tr }}</div>
        <div class="links">
          <a routerLink="/sign-in">{{ 'google.link.signInNow' | tr }}</a>
        </div>
      }
      @case ('failed') {
        <div class="alert" role="alert">{{ error() }}</div>
        <div class="links">
          <a routerLink="/sign-in">{{ 'google.callback.back' | tr }}</a>
        </div>
      }
    }
  `,
  styles: [
    FORM_STYLES,
    AUTH_PAGE_STYLES,
    `
      .actions a {
        min-height: var(--target-min);
      }
    `,
  ],
})
export class LinkGooglePage implements OnInit {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  readonly token = input<string>();

  protected readonly step = signal<'loading' | 'confirm' | 'done' | 'failed'>('loading');
  protected readonly email = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private secret = '';

  ngOnInit(): void {
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    this.secret = this.token() ?? '';
    await this.router.navigate([], { queryParams: {}, replaceUrl: true });
    try {
      const details = await this.api.googleEmailLinkDetails(this.secret);
      this.email.set(details.email ?? '');
      this.step.set('confirm');
    } catch (error) {
      this.error.set(fullMessage(toProblem(error)));
      this.step.set('failed');
    }
  }

  protected async confirm(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.googleConfirmEmailLink(this.secret);
      this.step.set('done');
    } catch (error) {
      this.error.set(fullMessage(toProblem(error)));
    } finally {
      this.busy.set(false);
    }
  }
}
