import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../../../core/api/api';
import { generalMessage, toProblem } from '../../../../core/api/problem';
import { TranslatePipe } from '../../../../core/i18n/translations';
import { AUTH_PAGE_STYLES, FORM_STYLES } from '../../../../shared/styles/form-styles';

type State = 'working' | 'confirmed' | 'invalid' | 'error';

/** Opened from the confirmation email. Reads the one-time token, then removes it from the address bar. */
@Component({
  selector: 'app-confirm-email-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe],
  template: `
    <h1>{{ 'confirm.title' | tr }}</h1>
    <div aria-live="polite">
      @switch (state()) {
        @case ('working') {
          <p class="lead">{{ 'confirm.working' | tr }}</p>
        }
        @case ('confirmed') {
          <div class="status">{{ 'confirm.done' | tr }}</div>
          <div class="links"><a routerLink="/sign-in">{{ 'signIn.title' | tr }}</a></div>
        }
        @case ('invalid') {
          <div class="alert" role="alert">{{ 'reset.invalid' | tr }}</div>
          <p>{{ 'confirm.invalidHelp' | tr }}</p>
          <div class="links"><a routerLink="/sign-in">{{ 'signIn.title' | tr }}</a><a routerLink="/register">{{ 'signIn.register' | tr }}</a></div>
        }
        @case ('error') {
          <div class="alert" role="alert">{{ error() }}</div>
        }
      }
    </div>
  `,
  styles: [FORM_STYLES, AUTH_PAGE_STYLES],
})
export class ConfirmEmailPage implements OnInit {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  readonly userId = input<string>();
  readonly token = input<string>();

  protected readonly state = signal<State>('working');
  protected readonly error = signal('');

  ngOnInit(): void {
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    const userId = this.userId();
    const token = this.token();
    // Keep the one-time token out of browser history.
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });

    if (!userId || !token) {
      this.state.set('invalid');
      return;
    }
    try {
      await this.api.confirmEmail({ userId, token });
      this.state.set('confirmed');
    } catch (error) {
      const problem = toProblem(error);
      if (problem.status === 400) {
        this.state.set('invalid');
      } else {
        this.error.set(generalMessage(problem));
        this.state.set('error');
      }
    }
  }
}
