import { LiveAnnouncer } from '@angular/cdk/a11y';
import { A11yModule } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { LocaleService } from '../../core/i18n/locale.service';
import { TranslatePipe, translate } from '../../core/i18n/translations';
import { Box, NARROW_WIDTH, SPOTLIGHT_PADDING, arrowPlacement, dialogMode } from '../../core/walkthrough/walkthrough-placement';
import { Walkthrough, tourTarget } from '../../core/walkthrough/walkthrough.service';

/** The crayon arrow's tip in its own 96 × 48 drawing, where it's placed and turned. */
const ARROW_TIP = { x: 88, y: 22 };

/**
 * The website walkthrough's spotlight (#817). The page is dimmed and blurred around one destination at a time, a small
 * crayon arrow points to it, and a centred dialog explains it; on a phone the dialog becomes a sheet when it would cover
 * the destination. Skip is always there, Next moves on and Finish ends; Escape skips. Focus stays in the dialog and goes
 * back where it was when the tour closes.
 */
@Component({
  selector: 'app-walkthrough-tour',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [A11yModule, MatButtonModule, TranslatePipe],
  template: `
    @if (tour.stop(); as stop) {
      <div class="tour" [class.tour--center]="mode() === 'center'" [class.tour--sheet-bottom]="mode() === 'sheet-bottom'" [class.tour--sheet-top]="mode() === 'sheet-top'">
        <!-- Dimmed and blurred around the destination, which stays clear; nothing behind it can be clicked. -->
        @if (hole(); as hole) {
          <div class="tour__shade" [style.inset]="'0 0 auto 0'" [style.height.px]="hole.top"></div>
          <div class="tour__shade" [style.top.px]="hole.top + hole.height" [style.inset-inline]="0" [style.bottom]="0"></div>
          <div class="tour__shade" [style.top.px]="hole.top" [style.left]="0" [style.width.px]="hole.left" [style.height.px]="hole.height"></div>
          <div class="tour__shade" [style.top.px]="hole.top" [style.left.px]="hole.left + hole.width" [style.right]="0" [style.height.px]="hole.height"></div>
          <div class="tour__ring" [style.top.px]="hole.top" [style.left.px]="hole.left" [style.width.px]="hole.width" [style.height.px]="hole.height"></div>
        } @else {
          <div class="tour__shade" [style.inset]="0"></div>
        }

        @if (arrow(); as arrow) {
          <svg
            class="tour__arrow"
            viewBox="0 0 96 48"
            width="96"
            height="48"
            aria-hidden="true"
            focusable="false"
            [style.left.px]="arrow.x - tip.x"
            [style.top.px]="arrow.y - tip.y"
            [style.transform-origin]="tip.x + 'px ' + tip.y + 'px'"
            [style.transform]="'rotate(' + arrow.angle + 'deg)'"
          >
            <defs>
              <filter id="tour-crayon" x="-10%" y="-30%" width="120%" height="160%">
                <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" />
                <feDisplacementMap in="SourceGraphic" scale="2.4" />
              </filter>
            </defs>
            <g filter="url(#tour-crayon)" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <path d="M6 36 C 22 14, 50 8, 86 22" stroke-width="4" />
              <path d="M8 38 C 25 17, 52 11, 84 24" stroke-width="1.6" opacity="0.55" />
              <path d="M70 9 L 88 22 L 69 33" stroke-width="4" />
            </g>
          </svg>
        }

        <section
          #dialog
          class="tour__dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-title"
          aria-describedby="tour-body"
          cdkTrapFocus
          (keydown.escape)="tour.skip()"
        >
          @if (showDoodle()) {
            <!-- Decorative, in the arrow's crayon style. Left out when space is tight. -->
            <svg class="tour__doodle" viewBox="0 0 64 64" width="56" height="56" aria-hidden="true" focusable="false">
              <defs>
                <filter id="tour-crayon-doodle">
                  <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="3" />
                  <feDisplacementMap in="SourceGraphic" scale="2" />
                </filter>
              </defs>
              <g filter="url(#tour-crayon-doodle)" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <path d="M32 18 c 8 0 14 6 14 14 s -6 14 -14 14 s -14 -6 -14 -14 s 6 -14 14 -14" stroke-width="3.2" />
                <path d="M26 30 q 2 -3 4 0 M34 30 q 2 -3 4 0 M26 37 q 6 5 12 0" stroke-width="2.4" />
                <path d="M32 6 v 6 M32 52 v 6 M6 32 h 6 M52 32 h 6 M13 13 l 4 4 M47 47 l 4 4 M51 13 l -4 4 M17 47 l -4 4" stroke-width="2.8" />
              </g>
            </svg>
          }
          <p class="tour__step">{{ 'walkthrough.step' | tr: { current: tour.index() + 1, total: tour.stops().length } }}</p>
          <h2 id="tour-title" #heading tabindex="-1">{{ stop.title | tr }}</h2>
          <div id="tour-body" class="tour__body">
            <p>{{ stop.body | tr }}</p>
            @if (stop.examples) {
              <ul>
                @for (example of stop.examples; track example) {
                  <li>{{ example | tr }}</li>
                }
              </ul>
            }
            @if (underMore()) {
              <p class="tour__hint">{{ 'walkthrough.underMore' | tr }}</p>
            }
            @if (tour.last()) {
              <p class="tour__hint">{{ 'walkthrough.replay' | tr }}</p>
            }
          </div>
          <div class="tour__actions">
            <button mat-button type="button" class="tour__skip" (click)="tour.skip()">{{ 'walkthrough.skip' | tr }}</button>
            <span class="tour__forward">
              @if (tour.last() && tour.offerInvite()) {
                <button mat-stroked-button type="button" (click)="tour.invite()">{{ 'walkthrough.invite' | tr }}</button>
              }
              <button mat-flat-button type="button" (click)="tour.next()">
                {{ (tour.last() ? 'walkthrough.finish' : 'walkthrough.next') | tr }}
              </button>
            </span>
          </div>
        </section>
      </div>
    }
  `,
  styleUrl: './walkthrough-tour.component.scss',
})
export class WalkthroughTour {
  protected readonly tour = inject(Walkthrough);
  private readonly document = inject(DOCUMENT);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly locale = inject(LocaleService);
  private readonly dialog = viewChild<ElementRef<HTMLElement>>('dialog');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly tip = ARROW_TIP;
  private readonly target = signal<HTMLElement | null>(null);
  private readonly targetBox = signal<Box | null>(null);
  private readonly dialogBox = signal<Box | null>(null);
  private readonly viewport = signal({ width: 0, height: 0 });
  /** Bumped when anything moves, so the boxes are measured again. */
  private readonly tick = signal(0);

  /** The spotlight: the destination with a little room around it, kept on screen (the ring is 3px wide). */
  protected readonly hole = computed<Box | null>(() => {
    const box = this.targetBox();
    if (!box) return null;
    const { width, height } = this.viewport();
    const edge = 3;
    const top = Math.max(edge, box.top - SPOTLIGHT_PADDING);
    const left = Math.max(edge, box.left - SPOTLIGHT_PADDING);
    const bottom = Math.min(height - edge, box.top + box.height + SPOTLIGHT_PADDING);
    const right = Math.min(width - edge, box.left + box.width + SPOTLIGHT_PADDING);
    return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  });

  protected readonly mode = computed(() => {
    const dialog = this.dialogBox();
    return dialogMode(this.viewport(), { width: dialog?.width ?? 0, height: dialog?.height ?? 0 }, this.targetBox());
  });

  protected readonly arrow = computed(() => {
    const target = this.targetBox();
    const dialog = this.dialogBox();
    return target && dialog ? arrowPlacement(target, dialog) : null;
  });

  /**
   * The doodle only when there's room: never on a narrow screen (where the sheet decision is made, so the doodle can't
   * change it) or a short one.
   */
  protected readonly showDoodle = computed(() => {
    const { width, height } = this.viewport();
    return width >= NARROW_WIDTH && height >= 620;
  });

  /** A destination reached through More on a phone (its target marks several stops). */
  protected readonly underMore = computed(() => (this.target()?.dataset['tour'] ?? '').trim().split(/\s+/).length > 1);

  constructor() {
    const view = this.document.defaultView;
    let frame = 0;
    const schedule = () => {
      if (!frame && view) frame = view.requestAnimationFrame(() => {
        frame = 0;
        this.tick.update((n) => n + 1);
      });
    };
    view?.addEventListener('resize', schedule);
    this.document.addEventListener('scroll', schedule, { capture: true, passive: true });
    inject(DestroyRef).onDestroy(() => {
      if (frame) view?.cancelAnimationFrame(frame);
      view?.removeEventListener('resize', schedule);
      this.document.removeEventListener('scroll', schedule, { capture: true });
    });

    // Each stop: find its destination, bring it into view, then move focus to the explanation and announce the step.
    effect(() => {
      const stop = this.tour.stop();
      untracked(() => {
        const target = stop ? tourTarget(this.document, stop.target) : null;
        this.target.set(target);
        // Only when it's off screen: the page behind stays where the parent left it.
        const box = target?.getBoundingClientRect();
        const view = this.document.defaultView;
        if (target && box && view && (box.top < 0 || box.left < 0 || box.bottom > view.innerHeight || box.right > view.innerWidth)) {
          target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
        if (stop) {
          const step = translate('walkthrough.step', this.locale.locale(), { current: this.tour.index() + 1, total: this.tour.stops().length });
          void this.announcer.announce(`${step}: ${translate(stop.title, this.locale.locale())}`, 'polite');
        }
        schedule();
      });
    });

    afterRenderEffect({
      read: () => {
        this.tick();
        this.mode(); // A sheet moves the dialog: measure it again where it now is.
        const stop = this.tour.stop();
        if (!stop || !view) return;
        this.viewport.set({ width: view.innerWidth, height: view.innerHeight });
        const target = this.target();
        this.targetBox.set(target?.isConnected ? toBox(target.getBoundingClientRect()) : null);
        const dialog = this.dialog()?.nativeElement;
        this.dialogBox.set(dialog ? toBox(dialog.getBoundingClientRect()) : null);
      },
    });

    // Focus the new step's heading once it's on screen, so keyboard and screen-reader users start at the explanation.
    let focused: unknown = null;
    afterRenderEffect(() => {
      const stop = this.tour.stop();
      const heading = this.heading()?.nativeElement;
      if (stop && heading && focused !== stop) {
        focused = stop;
        heading.focus();
      }
      if (!stop) focused = null;
    });
  }
}

function toBox(rect: DOMRect): Box {
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}
