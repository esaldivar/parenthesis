import { LocaleService } from '../../../../core/i18n/locale.service';
import { TranslatePipe, translate } from '../../../../core/i18n/translations';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { ProfileTile } from '../../../../core/api/api';
import { generalMessage, toProblem } from '../../../../core/api/problem';
import { AuthStore } from '../../../../core/auth/auth.store';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { AUTH_PAGE_STYLES, FORM_STYLES } from '../../../../shared/styles/form-styles';

/**
 * "Who's using Parenthesis?" on a registered device (ADR-0006, #153). Names, and each person's own photo or initial
 * (#388): a child's tile shows the photo the child chose, or else the one their parents share (#653). No ages or other
 * family data. A shared device shows only the parent who set it up and the family's approved children; a
 * child's tablet shows only that child. A parent tile asks for that parent's PIN (or password if they have no PIN);
 * a child tile asks for the child's PIN. If the picker can't be loaded, no earlier profile data is shown.
 */
@Component({
  selector: 'app-profile-picker-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, MatButtonModule, Avatar],
  template: `
    <h1>{{ 'feature.who.s.using.parenthesis' | tr }}</h1>
    @if (loadFailed()) {
      <div class="alert" role="alert">{{ error() }}</div>
      <div class="actions">
        <button mat-flat-button type="button" [disabled]="loading()" (click)="load()">
          {{ loading() ? ('feature.trying.again' | tr) : ('feature.try.again' | tr) }}
        </button>
      </div>
      <div class="links">
        <a routerLink="/sign-in">{{ 'feature.sign.in.with.email.and.password' | tr }}</a>
      </div>
    } @else if (auth.device(); as device) {
      <p class="lead">{{ device.familyName }}</p>

      <ul class="tiles" aria-label="{{ 'feature.profiles' | tr }}">
        @for (tile of device.profiles; track tile.id) {
          <li>
            @if (tile.kind === 'parent' || tile.canSignIn) {
              <a class="tile" [routerLink]="link(tile)">
                <app-avatar [name]="tile.name" [kind]="tile.kind" [size]="72" [src]="tile.photoUrl" />
                <span class="tile__name">{{ tile.name }}</span>
                @if (tile.locked) {
                  <span class="chip">{{ 'feature.pin.locked' | tr }}</span>
                } @else if (tile.pausedUntil) {
                  <span class="chip">{{ 'feature.pin.paused' | tr }}</span>
                }
              </a>
            } @else {
              <!-- Not a link: there's nothing to do here until a parent sets a PIN. -->
              <div class="tile tile--off" [attr.aria-describedby]="'off-' + tile.id">
                <app-avatar [name]="tile.name" [size]="72" [src]="tile.photoUrl" />
                <span class="tile__name">{{ tile.name }}</span>
                <span class="tile__note" [id]="'off-' + tile.id">{{ 'feature.a.parent.needs.to.set.up.a' | tr }}</span>
              </div>
            }
          </li>
        }
      </ul>

      @if (device.deviceKind === 'Household') {
        <div class="links">
          <a routerLink="/sign-in">{{ 'feature.sign.in.with.another.account' | tr }}</a>
        </div>
      }
    } @else {
      <!-- Removed, expired after 30 days, or signed out: no picker until a parent sets it up again. -->
      <p class="lead">
        {{ 'feature.this.device.isn.t.set.up.for' | tr }}
      </p>
      <div class="links">
        <a routerLink="/sign-in">{{ 'feature.sign.in' | tr }}</a>
        <a routerLink="/pair">{{ 'feature.pair.a.child.s.tablet' | tr }}</a>
      </div>
    }
  `,
  styles: [
    FORM_STYLES,
    AUTH_PAGE_STYLES,
    `
      h1 {
        text-align: center;
      }
      .lead {
        text-align: center;
      }
      /* Two to a row on phones, with an odd last profile centered under them (Figma 1723:318); one row of up to
         three on wider screens (1716:268). */
      .tiles {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: var(--space-4);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .tiles > li {
        flex: 0 0 calc((100% - var(--space-4)) / 2);
        min-width: 0;
      }
      /* Photo circles with names, no tile box (Figma Request #1, owner's choice, #697). */
      .tile {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-2);
        min-height: 9.5rem;
        padding: var(--space-4) var(--space-2);
        border: 1px solid transparent;
        border-radius: var(--radius-card);
        color: var(--color-text);
        text-align: center;
        text-decoration: none;
      }
      a.tile:hover .tile__name {
        text-decoration: underline;
      }
      .tile__name {
        font-weight: 600;
        overflow-wrap: anywhere;
      }
      @media (min-width: 768px) {
        .tiles {
          gap: var(--space-4) 2.5rem;
        }
        .tiles > li {
          flex: 0 1 14rem;
        }
        .tile app-avatar {
          /* Overrides the 72 px phone size set on the element: 152 px photos at 1280 that grow with the window, as in
             the Figma desktop frame (about 173 px at 1440). */
          --size: clamp(152px, 11.875vw, 176px) !important;
        }
        .tile__name {
          font-family: var(--font-family-heading);
          font-size: var(--font-size-h2);
          font-weight: 700;
        }
      }
      .tile--off {
        color: var(--color-text-secondary);
      }
      .tile__note {
        font-size: 0.875rem;
      }
      .chip {
        padding: 0 var(--space-2);
        border: 1px solid var(--color-outline);
        border-radius: 999px;
        font-size: 0.875rem;
      }
      .links {
        justify-content: center;
      }
      .actions {
        display: grid;
      }
      .actions button {
        min-height: var(--target-min);
      }
    `,
  ],
})
export class ProfilePickerPage implements OnInit {
  private readonly copyLocale = inject(LocaleService);
  protected readonly auth = inject(AuthStore);
  protected readonly error = signal<string | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly loading = signal(false);
  private readonly router = inject(Router);

  ngOnInit(): void {
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    await this.load();
    // A child's own tablet has one profile: go straight to its PIN (owner decision, October 28, 2026).
    const device = this.auth.device();
    const only = device?.deviceKind === 'ChildPaired' && device.profiles.length === 1 ? device.profiles[0] : null;
    if (!this.loadFailed() && only?.kind === 'child' && only.canSignIn) {
      await this.router.navigate(['/profiles', 'child', only.id], { replaceUrl: true });
    }
  }

  /** Refresh, so the picker reflects current permissions and PIN states. On failure, show nothing stale. */
  protected async load(): Promise<void> {
    this.loading.set(true);
    try {
      await this.auth.loadDevice();
      this.loadFailed.set(false);
      this.error.set(null);
    } catch (error) {
      this.loadFailed.set(true);
      this.error.set(translate('profile.picker.loadError', this.copyLocale.locale(), { reason: generalMessage(toProblem(error)) }));
    } finally {
      this.loading.set(false);
    }
  }

  protected link(tile: ProfileTile): string[] {
    return tile.kind === 'parent' && !tile.canSignIn ? ['/profiles', 'parent', tile.id, 'password'] : ['/profiles', tile.kind, tile.id];
  }
}
