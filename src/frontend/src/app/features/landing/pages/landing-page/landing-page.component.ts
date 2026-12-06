import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
} from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { AuthStore } from '../../../../core/auth/auth.store';
import { AppLocale, LocaleService } from '../../../../core/i18n/locale.service';
import { AppearanceService } from '../../../../core/theme/appearance.service';
import { Logo } from '../../../../shared/components/brand/logo';
import { ExplainerVideo } from '../../components/explainer-video/explainer-video.component';
import { LANDING_COPY, PREVIEWS, pick } from '../../landing-copy';
import { SkipLink } from '../../../../shared/directives/skip-link/skip-link';

/**
 * The public home page at "/" for signed-out visitors in a browser (#804), from the approved Figma frames on
 * 17 · Account · Login & Sign Up › Public landing page. It says what Parenthesis does, links to sign-in, registration
 * and the Privacy Notice, and calls no API. Signed-in parents, children, registered devices and the installed app never
 * see it: the `landingPage` guard sends them to their usual start.
 */
@Component({
  selector: 'app-landing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatButton, Logo, ExplainerVideo, SkipLink],
  templateUrl: './landing-page.component.html',
  styleUrl: './landing-page.component.scss',
})
export class LandingPage {
  protected readonly locale = inject(LocaleService);
  private readonly auth = inject(AuthStore);
  /** A shared family device whose picker this visitor may use: the header links to it (#854). */
  protected readonly sharedDevice = computed(() => this.auth.device()?.deviceKind === 'Household' && this.auth.pickerOffered());
  private readonly appearance = inject(AppearanceService);
  private readonly meta = inject(Meta);

  protected readonly t = computed(() => {
    const locale = this.locale.locale();
    return Object.fromEntries(
      Object.entries(LANDING_COPY).map(([key, value]) => [key, pick(value, locale)]),
    ) as Record<keyof typeof LANDING_COPY, string>;
  });

  /** Light and dark screens come from the matching Figma frames; they follow the visitor's system theme. */
  protected readonly previews = computed(() => {
    const locale = this.locale.locale();
    const theme = this.appearance.effectiveTheme();
    return Object.entries(PREVIEWS).map(([id, preview]) => ({
      id,
      heading: pick(preview.heading, locale),
      example: pick(preview.example, locale),
      alt: pick(preview.alt, locale),
      src: `/art/landing/${preview.image}-${theme}-v1.webp`,
      width: preview.width,
      height: preview.height,
    }));
  });

  constructor() {
    const original = this.meta.getTag('name="description"')?.content ?? null;
    effect(() => this.meta.updateTag({ name: 'description', content: this.t().metaDescription }));
    inject(DestroyRef).onDestroy(() => {
      if (original !== null) this.meta.updateTag({ name: 'description', content: original });
    });
  }

  protected changeLanguage(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'en' || value === 'es-419') this.locale.setLocale(value as AppLocale);
  }
}
