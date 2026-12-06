import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LocaleService, AppLocale } from '../../../../core/i18n/locale.service';
import { TranslatePipe } from '../../../../core/i18n/translations';
import { Logo } from '../../../../shared/components/brand/logo';
import { SkipLink } from '../../../../shared/directives/skip-link/skip-link';

/**
 * A calm, single-column frame for signing in, registering and setting up a family. Provisional layout from the
 * design system; it will follow approved mockups when they arrive (docs/design/PAGE_DESIGNS.md).
 */
@Component({
  selector: 'app-auth-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Logo, TranslatePipe, SkipLink],
  host: { '[class.document-layout]': 'documentLayout' },
  template: `
    <a class="skip-link" appSkipLink href="#auth-main">{{ 'auth.skip' | tr }}</a>
    <header class="auth-header">
      <a routerLink="/" aria-label="Parenthesis">
        <app-logo [decorative]="true" layout="responsive" />
      </a>
      <div class="language-picker">
        <label for="auth-language">{{ 'auth.language' | tr }}</label>
        <select id="auth-language" [value]="locale.locale()" (change)="changeLanguage($event)">
          <option value="en">English</option>
          <option value="es-419">Español</option>
        </select>
      </div>
    </header>
    <main id="auth-main" tabindex="-1">
      <div class="card" [class.wide]="wide" [class.bare]="bare">
        <router-outlet />
      </div>
    </main>
    @if (!documentLayout) {
    <footer class="auth-footer">
      <a
        routerLink="/privacy"
        routerLinkActive
        #privacy="routerLinkActive"
        [attr.aria-current]="privacy.isActive ? 'page' : null"
        >{{ 'feature.privacy' | tr }}</a
      >
    </footer>
    }
  `,
  styles: `
    :host {
      display: block;
      min-height: 100dvh;
      padding: var(--space-6) var(--space-4) var(--space-8);
    }
    /* Decorative botanical art behind the card on wider screens (Figma Request #1, #697). */
    @media (min-width: 768px) {
      :host {
        background: url('/art/auth/botanical-light.webp') center bottom / cover no-repeat;
      }
      :host-context(html[data-theme='dark']) {
        background-image: url('/art/auth/botanical-dark.webp');
      }
    }
    @media (min-width: 768px) and (prefers-color-scheme: dark) {
      :host-context(html:not([data-theme])) {
        background-image: url('/art/auth/botanical-dark.webp');
      }
    }
    @media (forced-colors: active), print {
      :host {
        background-image: none !important;
      }
    }
    .auth-header {
      display: flex;
      flex-wrap: wrap;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--space-2) var(--space-3);
      margin-bottom: var(--space-6);
      font-size: 1.125rem;
    }
    .language-picker {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: 0.875rem;
    }
    .language-picker select {
      min-height: var(--target-min);
      max-width: 9rem;
      background: var(--color-surface);
      color: inherit;
      border: 1px solid var(--color-divider);
      border-radius: 0.5rem;
      /* Room on the arrow side, so the native arrow doesn't sit on the border (#855). */
      padding-inline: var(--space-3);
    }
    .auth-header a {
      display: inline-flex;
      min-height: var(--target-min);
      align-items: center;
      text-decoration: none;
    }
    main:focus {
      outline: none;
    }
    /* Phones show the page straight on the canvas; from 480 px it sits in a card (Figma Request #1). */
    .card {
      width: 100%;
      max-width: 28rem;
      margin-inline: auto;
      padding: 0;
      border: 1px solid transparent;
      border-radius: var(--radius-card);
    }
    .card.wide {
      max-width: 48rem;
    }
    /* The profile picker: photo circles straight on the page at every width, no card. */
    .card.bare {
      max-width: 48rem;
    }
    .auth-footer {
      display: flex;
      justify-content: center;
      margin-top: var(--space-6);
    }
    .auth-footer a {
      display: inline-flex;
      min-height: var(--target-min);
      align-items: center;
      padding-inline: var(--space-2);
    }
    /* Desktop: the larger inline lockup of the Figma desktop frames (about 314 x 68 px, icon 68 px tall), centred,
       with the language picker in the top-right corner of the page (#697, #852). */
    @media (min-width: 768px) {
      .auth-header {
        gap: var(--space-2) var(--space-6);
      }
      .auth-header app-logo {
        font-size: 2.2rem;
      }
    }
    /* Desktop: the logo centred and the language picker in the top-right corner (#852), as three columns: an empty
       one, the logo, and the picker's. The side columns share what's left, so nothing overlaps or overflows. From
       768 px at the default text size; in em, so enlarged text keeps the picker beside the logo until both fit. */
    @media (min-width: 48em) {
      .auth-header {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto minmax(max-content, 1fr);
        align-items: start;
      }
      .auth-header > a {
        grid-column: 2;
      }
      .language-picker {
        grid-column: 3;
        justify-self: end;
      }
    }
    @media (min-width: 480px) {
      .auth-header {
        flex-direction: row;
      }
      .card:not(.bare) {
        padding: var(--space-8);
        background: var(--color-surface);
        border-color: var(--color-divider);
      }
    }
    :host(.document-layout) {
      background-image: none;
    }
    :host(.document-layout) .auth-header {
      gap: var(--space-3);
    }
    :host(.document-layout) .card {
      max-width: 46.5rem;
      padding: var(--space-6) var(--space-4);
      background: var(--color-surface);
      border-color: var(--color-divider);
    }
    @media (min-width: 768px) {
      :host(.document-layout) {
        padding-block-start: var(--space-8);
      }
      :host(.document-layout) .auth-header {
        gap: var(--space-6);
      }
      :host(.document-layout) .card {
        padding: var(--space-8);
      }
    }
  `,
})
export class AuthLayout {
  /**
   * The logo goes home ("/") on every page here (#852), which leads each visitor to their own start: the public landing
   * page when signed out, otherwise the profile picker, the parent app or the kids' space.
   */
  protected readonly locale = inject(LocaleService);

  protected changeLanguage(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'en' || value === 'es-419') this.locale.setLocale(value as AppLocale);
  }

  private readonly pageData = inject(ActivatedRoute).snapshot.data;
  protected readonly wide = this.pageData['wide'] === true;
  protected readonly documentLayout = this.pageData['documentLayout'] === true;
  /** Pages that draw their own layout straight on the page, without the card (the profile picker). */
  protected readonly bare = this.pageData['bare'] === true;
}
