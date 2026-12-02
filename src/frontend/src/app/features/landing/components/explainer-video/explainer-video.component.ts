import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { VIDEO_COPY, VIDEO_SCENES, pick } from '../../landing-copy';

/** Versioned: static files are cached as immutable, so a new cut of the video gets a new name (#804). */
export const EXPLAINER_VIDEO = '/video/parenthesis-explainer-v1-720p.mp4';
export const EXPLAINER_POSTER = '/art/landing/explainer-poster-v1-1280.webp';
const POSTER_SRCSET =
  '/art/landing/explainer-poster-v1-640.webp 640w, /art/landing/explainer-poster-v1-1280.webp 1280w';

/**
 * Where playback stands. `idle`: the poster, before anything played (autoplay not tried yet, blocked, or reduced
 * motion). `playing` and `paused` follow the video. `ended` shows the poster again. `failed`: the video couldn't load,
 * so the poster stays and the text alternative carries the content.
 */
export type ExplainerState = 'idle' | 'playing' | 'paused' | 'ended' | 'failed';

/**
 * The silent explainer in the hero's 16:9 slot (Figma "Explainer video · autoplay inline, Pause / Play").
 *
 * The poster is a plain image, so it paints immediately and nothing of the video downloads until playback starts.
 * Playback starts once, muted and inline, when at least half the slot is on screen and the visitor hasn't asked for
 * reduced motion. A visitor's Pause is final: the page never restarts it. If the browser blocks autoplay, the poster's
 * "Watch explainer" button starts it. It never loops. Every caption and scene is also available as text below.
 */
@Component({
  selector: 'app-explainer-video',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './explainer-video.component.html',
  styleUrl: './explainer-video.component.scss',
  host: { '[attr.data-state]': 'state()' },
})
export class ExplainerVideo {
  private readonly locale = inject(LocaleService);
  private readonly document = inject(DOCUMENT);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly slot = viewChild.required<ElementRef<HTMLElement>>('slot');

  private readonly src = EXPLAINER_VIDEO;
  protected readonly poster = EXPLAINER_POSTER;
  protected readonly posterSrcset = POSTER_SRCSET;
  protected readonly state = signal<ExplainerState>('idle');
  /** The video has a frame to show (so the poster image can step aside). */
  protected readonly started = signal(false);
  protected readonly t = computed(() => {
    const locale = this.locale.locale();
    return Object.fromEntries(
      Object.entries(VIDEO_COPY).map(([key, value]) => [key, pick(value, locale)]),
    ) as Record<keyof typeof VIDEO_COPY, string>;
  });
  protected readonly scenes = computed(() => {
    const locale = this.locale.locale();
    return Object.values(VIDEO_SCENES).map((scene) => ({
      heading: pick(scene.heading, locale),
      text: pick(scene.text, locale),
      shows: pick(scene.shows, locale),
    }));
  });
  protected readonly showPoster = computed(
    () => !this.started() || this.state() === 'ended' || this.state() === 'failed',
  );

  /** Set by the visitor's own Pause, so nothing (autoplay, scrolling back) starts the video again. */
  private pausedByVisitor = false;
  private autoplayTried = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const view = this.document.defaultView;
      if (!view || typeof view.IntersectionObserver !== 'function') return;
      const observer = new view.IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) {
            observer.disconnect();
            this.tryAutoplay();
          }
        },
        { threshold: [0, 0.5] },
      );
      observer.observe(this.slot().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /** The poster's "Watch explainer" button and the Play control. */
  protected play(): void {
    this.pausedByVisitor = false;
    const video = this.video().nativeElement;
    if (this.state() === 'ended') video.currentTime = 0;
    void this.start(video);
  }

  protected pause(): void {
    this.pausedByVisitor = true;
    this.video().nativeElement.pause();
  }

  protected toggle(): void {
    if (this.state() === 'playing') this.pause();
    else this.play();
  }

  protected onPlaying(): void {
    this.started.set(true);
    this.state.set('playing');
  }

  protected onPause(): void {
    // The video fires "pause" right before "ended"; keep the ended state.
    if (this.state() !== 'ended' && this.state() !== 'failed') this.state.set('paused');
  }

  protected onEnded(): void {
    this.state.set('ended');
  }

  protected onError(): void {
    this.state.set('failed');
  }

  private tryAutoplay(): void {
    if (this.autoplayTried || this.pausedByVisitor || this.state() !== 'idle') return;
    this.autoplayTried = true;
    if (this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    void this.start(this.video().nativeElement, true);
  }

  private async start(video: HTMLVideoElement, automatic = false): Promise<void> {
    video.muted = true; // Silent, and required for autoplay.
    // The source is set only now: some browsers (WebKit) fetch a video with a src even with preload="none".
    if (!video.getAttribute('src')) video.src = this.src;
    try {
      await video.play();
    } catch (error) {
      // NotAllowedError: the browser blocked autoplay. The poster's button stays, so the visitor can start it.
      if (automatic || (error instanceof DOMException && error.name === 'NotAllowedError')) {
        if (this.state() !== 'failed') this.state.set(this.started() ? 'paused' : 'idle');
      } else if (!(error instanceof DOMException && error.name === 'AbortError')) {
        this.state.set('failed');
      }
    }
  }
}
