import { PageArt } from '../page-art';
import { ChangeDetectionStrategy, Component, ElementRef, Type, computed, effect, inject, input, isDevMode, untracked, viewChild } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { IsActiveMatchOptions, NavigationEnd, PRIMARY_OUTLET, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { TranslatePipe } from '../../i18n/translations';
import { AuthStore } from '../../auth/auth.store';
import { ChatStore } from '../../chat/chat.store';
import { ProfilePhotos } from '../../profile-photos/profile-photos';
import { Avatar } from '../../../shared/components/avatar/avatar';
import { Logo } from '../../../shared/components/brand/logo';
import { Leaves } from '../../../shared/components/decor/leaves';
import { Icon } from '../../../shared/components/icon/icon';
import { focusMainOnNavigation } from '../focus-main-on-navigation';
import { PARENT_MOBILE_NAV, PARENT_MORE_NAV, PARENT_NAV } from '../navigation';
import { EssentialsUpdatesStore } from '../../essentials/essentials-updates.store';
import { NotificationsStore } from '../../notifications/notifications.store';
import { SAMPLE_UNREAD } from '../sample-counts';
import { ToastHost } from '../../../shared/components/toast/toast-host';
import { BottomNav } from '../../../shared/directives/overlay/bottom-nav-clearance';
import { SharedRecordsAttentionStore } from '../../shared-records/shared-records-attention.store';

import { Feedback } from '../../feedback/feedback';
import { SkipLink } from '../../../shared/directives/skip-link/skip-link';
import { OfflineBanner } from '../../offline/offline-banner';
import { NativeApp } from '../../native/native-app';

/** Where the website walkthrough (#817) points for each destination; More on a phone holds the last three. */
const TOUR_TARGETS: Readonly<Record<string, string>> = {
  '/calendar': 'calendar',
  '/messages': 'messages',
  '/shared-records': 'records',
  '/child-essentials': 'essentials',
  '/memories': 'memories',
  '/more': 'records essentials memories',
};

const IGNORE_QUERY = { queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' } as const;
const HOME_ACTIVE: IsActiveMatchOptions = { paths: 'exact', ...IGNORE_QUERY };
const SECTION_ACTIVE: IsActiveMatchOptions = { paths: 'subset', ...IGNORE_QUERY };

/**
 * The parent shell from the approved dashboard: a calm left sidebar (brand, navigation in the approved order,
 * leaves and tagline) on wide screens, with the account menu in the top bar; a top bar and bottom navigation on phones.
 */
@Component({
  selector: 'app-parent-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatButtonModule, MatMenuModule, Icon, Logo, Leaves, Avatar, ToastHost, BottomNav, NgComponentOutlet, TranslatePipe, SkipLink, OfflineBanner],
  templateUrl: './parent-shell.html',
  styleUrl: './parent-shell.scss',
})
export class ParentShell {
  /** Feature UI docked bottom right (the Messages dock), supplied by the app's composition (ADR-0009). */
  readonly dock = input<Type<unknown> | null>(null);
  protected readonly nav = PARENT_NAV;
  protected readonly mobileNav = PARENT_MOBILE_NAV;
  /** Home is active only on "/" itself, other items on their sections too; queries (`?week=`, `?sample=1`) never matter. */
  protected activeOptions(path: string): IsActiveMatchOptions {
    return path === '/' ? HOME_ACTIVE : SECTION_ACTIVE;
  }
  protected readonly feedback = inject(Feedback);
  protected tourTarget(path: string): string | null {
    return TOUR_TARGETS[path] ?? null;
  }
  protected readonly auth = inject(AuthStore);
  private readonly native = inject(NativeApp);
  /** The account corner shows the parent's own photo on every screen size (#388). */
  protected readonly photos = inject(ProfilePhotos);
  private readonly router = inject(Router);
  private readonly main = viewChild<ElementRef<HTMLElement>>('main');
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  private readonly section = computed(() => {
    const path = this.router.parseUrl(this.url()).root.children[PRIMARY_OUTLET]?.segments[0]?.path;
    return path ? `/${path}` : '/';
  });

  protected mobileCurrent(path: string): 'page' | 'location' | null {
    const section = this.section();
    if (section === path) return 'page';
    return path === '/more' && PARENT_MORE_NAV.some((item) => item.path === section) ? 'location' : null;
  }

  /** The development-only sample preview (`?sample=1`), the only place placeholder counts appear. */
  protected readonly sample = computed(
    () => isDevMode() && new URLSearchParams(this.url().split('?')[1] ?? '').get('sample') === '1',
  );
  protected readonly pageArt = inject(PageArt);
  protected readonly notifications = inject(NotificationsStore);

  /** The parents' conversation: its connection lives as long as the shell, for the unread dot (#125). */
  protected readonly chat = inject(ChatStore);

  /** The co-parent's Child Essentials saves this parent hasn't opened yet (#128). */
  protected readonly essentials = inject(EssentialsUpdatesStore);
  protected readonly records = inject(SharedRecordsAttentionStore);

  /** Messages fill the screen on phones, as in the M4 mockups: no top bar or bottom navigation there. */
  protected readonly onMessages = computed(() => /^\/messages(\/|$)/.test(this.url().split(/[?#]/)[0]));
  /** Shared records fill the screen on phones too; on desktop they keep the top bar and the chat bar. */
  protected readonly usesPageContainerGutters = computed(() => {
    const page = this.router.parseUrl(this.url()).root.children[PRIMARY_OUTLET]?.segments[0]?.path;
    return page === 'child-essentials' || page === 'notifications';
  });

  protected readonly fullScreen = computed(() => this.onMessages() || this.url().split(/[?#]/)[0] === '/shared-records');

  /** PLACEHOLDER: sample-only unread count for a navigation item; always 0 for real data (no unread API yet). */
  protected unread(path: string): number {
    return this.sample() ? (SAMPLE_UNREAD[path] ?? 0) : 0;
  }

  protected readonly firstName = computed(() => this.auth.user()?.displayName.split(/\s+/)[0] ?? 'there');

  constructor() {
    focusMainOnNavigation(() => this.main());
    // Desktop scroll belongs to the main pane (#676), so a new section must start at its top.
    effect(() => {
      this.section();
      const main = this.main()?.nativeElement;
      if (main) main.scrollTop = 0;
    });
    // The compact chat (#125): Minimize on Messages returns to the last other page; opening Messages folds the
    // compact chat back to its bar, since it's the same conversation.
    effect(() => {
      const url = this.url();
      untracked(() => {
        if (this.onMessages()) {
          if (this.chat.dock() === 'open') this.chat.dock.set('minimized');
        } else {
          this.chat.returnUrl.set(url);
        }
      });
    });
  }

  /** This browser is the signed-in parent's own shared family device (#153). */
  protected readonly sharedDevice = computed(() => this.auth.device()?.deviceKind === 'Household' && this.auth.device()?.isYours === true);

  /** Ends the parent's session and keeps the picker. Back can't return to the parent's pages: the session is gone. */
  protected async switchProfile(): Promise<void> {
    await this.auth.switchProfile();
    await this.router.navigateByUrl(this.auth.pickerOffered() ? '/profiles' : '/sign-in', { replaceUrl: true });
  }

  /**
   * Sign out goes to the home page, signed out (#854). A shared device stays shared, and the home page links to its
   * picker; "Switch profile" goes to the picker directly, and "Stop sharing this device" in Settings ends sharing.
   * In the installed web app (PWA), "/" leads on to the picker or sign-in. In the iOS and Android apps, sign out goes
   * straight to sign-in (owner decision, December 14, 2026, ADR-0011).
   */
  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    // Signing out from Home is already at "/": navigate again anyway, so the routes are matched afresh, signed out.
    await this.router.navigateByUrl(this.native.isNative ? '/sign-in' : '/', { replaceUrl: true, onSameUrlNavigation: 'reload' });
  }
}
