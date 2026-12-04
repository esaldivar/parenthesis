import { DOCUMENT } from '@angular/common';
import { Injectable, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api, WalkthroughOutcome } from '../api/api';
import { AuthStore } from '../auth/auth.store';
import { WalkthroughStop, WalkthroughTarget, availableStops } from './walkthrough-stops';

/** The element the web app spotlights for a stop: the first visible one marked `data-tour~="<target>"`. */
export function tourTarget(document: Document, target: WalkthroughTarget): HTMLElement | null {
  for (const element of Array.from(document.querySelectorAll<HTMLElement>(`[data-tour~="${target}"]`))) {
    const box = element.getBoundingClientRect();
    if (box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden') return element;
  }
  return null;
}

/**
 * The parents' website walkthrough (#817): five short stops that start by themselves once the signed-in home page is
 * ready on a parent's first sign-in, and can be replayed from Help at any time. Finishing or skipping is saved on the
 * parent's account, so it doesn't start again on this or any other device. A stop whose destination isn't on screen for
 * this parent (a feature they can't use) is left out, so the tour carries on.
 */
@Injectable({ providedIn: 'root' })
export class Walkthrough {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  /** The stops this run shows; empty when the tour isn't open. */
  readonly stops = signal<readonly WalkthroughStop[]>([]);
  readonly index = signal(0);
  readonly active = computed(() => this.stops().length > 0);
  readonly stop = computed(() => this.stops()[this.index()] ?? null);
  readonly last = computed(() => this.index() === this.stops().length - 1);
  /** "Invite a co-parent" is offered at the end only while the parent has no co-parent in the family. */
  readonly offerInvite = signal(false);

  /** Started (or answered) already in this page's lifetime, so a failed save never brings it back until a reload. */
  private shown = false;
  private replayRequested = false;
  private returnFocus: HTMLElement | null = null;

  /**
   * The signed-in home page has finished loading. Starts the tour when this parent hasn't finished or skipped it on any
   * device, or when a replay from Help is waiting for the home page.
   */
  homeReady(): void {
    const user = this.auth.user();
    if (!user || this.auth.status() !== 'signed-in' || this.active()) return;
    if (this.replayRequested || (!this.shown && !user.walkthrough)) {
      this.replayRequested = false;
      void this.start();
    }
  }

  /** Help → Website walkthrough: always available, finished or skipped. The tour runs on the home page. */
  async replay(): Promise<void> {
    if (this.active()) return;
    this.replayRequested = true;
    const onHome = this.router.url.split(/[?#]/)[0] === '/';
    if (onHome) {
      this.homeReady();
    } else {
      await this.router.navigateByUrl('/');
    }
  }

  next(): void {
    if (this.last()) {
      this.close('Completed');
    } else {
      this.index.update((i) => i + 1);
    }
  }

  skip(): void {
    this.close('Skipped');
  }

  finish(): void {
    this.close('Completed');
  }

  /** "Invite a co-parent" on the last stop: the tour is complete, and Settings opens at the co-parent section. */
  async invite(): Promise<void> {
    this.close('Completed', false);
    await this.router.navigate(['/settings'], { fragment: 'co-parent' });
  }

  private async start(): Promise<void> {
    this.shown = true;
    const stops = availableStops((target) => tourTarget(this.document, target) !== null);
    if (!stops.length) return;
    const active = this.document.activeElement;
    this.returnFocus = active instanceof HTMLElement && active !== this.document.body ? active : null;
    this.offerInvite.set(false);
    this.index.set(0);
    this.stops.set(stops);
    this.offerInvite.set(await this.hasNoCoParent());
  }

  private async hasNoCoParent(): Promise<boolean> {
    const family = this.auth.currentFamily();
    if (family?.role !== 'Parent') return false;
    try {
      const details = await this.api.family(family.id);
      return details.members.filter((m) => m.role === 'Parent').length < 2;
    } catch {
      return false; // Unknown: don't offer something that may not apply.
    }
  }

  private close(outcome: WalkthroughOutcome, restoreFocus = true): void {
    if (!this.active()) return;
    this.stops.set([]);
    this.index.set(0);
    if (restoreFocus) this.restoreFocus();
    const user = this.auth.user();
    if (!user) return;
    // Closed at once, saved in the background: a failed save only means it may start again after a reload or on
    // another device.
    this.auth.user.set({ ...user, walkthrough: outcome });
    this.api.setWalkthrough(outcome).catch(() => undefined);
  }

  /** Back where it was, once the page is no longer inert behind the tour (that's removed on the next render). */
  private restoreFocus(): void {
    const target = this.returnFocus;
    this.returnFocus = null;
    afterNextRender(() => {
      if (target?.isConnected) {
        target.focus();
      } else {
        this.document.getElementById('main-content')?.focus();
      }
    }, { injector: this.injector });
  }
}
