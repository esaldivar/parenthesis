import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../i18n/translations';
import { Icon } from '../../shared/components/icon/icon';
import { Connectivity } from './connectivity';

/**
 * Shown at the top of the parent app while the browser has no connection (#815): changes can't be saved, and the saved
 * schedule is one link away. Announced politely once when it appears; nothing is hidden or disabled because of it, so
 * pages still explain their own failed requests.
 */
@Component({
  selector: 'app-offline-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, Icon],
  template: `
    <div role="status">
      @if (!connectivity.online()) {
        <p class="banner">
          <app-icon name="block" [size]="20" />
          <span>{{ 'offline.banner' | tr }}</span>
          <a routerLink="/offline">{{ 'offline.bannerLink' | tr }}</a>
        </p>
      }
    </div>
  `,
  styles: `
    .banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
      margin: 0 0 var(--space-4);
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--color-outline);
      border-radius: var(--radius-control);
      background: var(--color-surface-soft);
      color: var(--color-text);
    }
    .banner span {
      flex: 1 1 14rem;
    }
    a {
      color: var(--color-action);
      font-weight: 600;
      min-block-size: var(--target-min);
      display: inline-flex;
      align-items: center;
    }
  `,
})
export class OfflineBanner {
  protected readonly connectivity = inject(Connectivity);
}
