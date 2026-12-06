import { TestBed } from '@angular/core/testing';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { axeViolations } from '../../../../../testing/axe';
import { EXPLAINER_POSTER, EXPLAINER_VIDEO, ExplainerVideo } from './explainer-video.component';

describe('Explainer video (#804)', () => {
  let observed: ((entries: Partial<IntersectionObserverEntry>[]) => void) | null;
  let reducedMotion: boolean;
  let playResult: () => Promise<void>;
  let play: { mock: { calls: unknown[] } };

  beforeEach(() => {
    observed = null;
    reducedMotion = false;
    playResult = () => Promise.resolve();
    class FakeObserver {
      constructor(callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
        observed = callback;
      }
      observe() {
        // The test reports visibility itself.
      }
      disconnect() {
        // Nothing to release.
      }
    }
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: reducedMotion && query === '(prefers-reduced-motion: reduce)',
        }) as MediaQueryList,
    );
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      return playResult().then(() => {
        this.dispatchEvent(new Event('playing'));
      });
    });
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
      this: HTMLVideoElement,
    ) {
      this.dispatchEvent(new Event('pause'));
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function render() {
    const fixture = TestBed.createComponent(ExplainerVideo);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const scroll = async (ratio: number) => {
      observed!([{ isIntersecting: ratio > 0, intersectionRatio: ratio }]);
      await settle();
    };
    const button = (name: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent!.trim() === name || b.getAttribute('aria-label') === name,
      );
    return { fixture, el, settle, scroll, button, video: el.querySelector('video')! };
  }

  it('shows the poster first, with no video source until playback starts, silent and inline', async () => {
    const { el, video, button } = await render();

    expect(el.querySelector('img.poster')!.getAttribute('src')).toBe(EXPLAINER_POSTER);
    expect(video.hasAttribute('src')).toBe(false);
    expect(EXPLAINER_VIDEO).toMatch(/^\/video\/.+-v\d+-720p\.mp4$/);
    expect(video.muted).toBe(true);
    expect(video.hasAttribute('playsinline')).toBe(true);
    expect(video.getAttribute('preload')).toBe('none');
    expect(video.loop).toBe(false);
    expect(button('Watch explainer')).toBeDefined();
    expect(play).not.toHaveBeenCalled();
  });

  it('plays once when half of it is on screen, then the video itself pauses it (#855)', async () => {
    const { el, scroll, video } = await render();

    await scroll(0.2);
    expect(play).not.toHaveBeenCalled();
    expect(video.hasAttribute('src')).toBe(false);
    await scroll(0.6);

    expect(play).toHaveBeenCalledTimes(1);
    expect(video.getAttribute('src')).toBe(EXPLAINER_VIDEO);
    expect(el.getAttribute('data-state')).toBe('playing');
    expect(el.querySelector('img.poster')).toBeNull();
    const surface = el.querySelector<HTMLButtonElement>('button.surface')!;
    expect(surface.getAttribute('aria-label')).toBe('Pause the explainer video');
    expect(surface.textContent!.trim()).toBe('');
  });

  it('respects a visitor’s Pause, and plays again only when they select the video again', async () => {
    const { el, scroll, settle } = await render();
    await scroll(1);
    const surface = () => el.querySelector<HTMLButtonElement>('button.surface')!;

    surface().click();
    await settle();
    expect(el.getAttribute('data-state')).toBe('paused');
    expect(surface().getAttribute('aria-label')).toBe('Play the explainer video');
    await scroll(1);
    expect(play).toHaveBeenCalledTimes(1);

    surface().click();
    await settle();
    expect(play).toHaveBeenCalledTimes(2);
    expect(el.getAttribute('data-state')).toBe('playing');
  });

  it('doesn’t autoplay with reduced motion, but the visitor can still start it', async () => {
    reducedMotion = true;
    const { el, scroll, button, settle } = await render();

    await scroll(1);
    expect(play).not.toHaveBeenCalled();
    button('Watch explainer')!.click();
    await settle();
    expect(play).toHaveBeenCalledTimes(1);
    expect(el.getAttribute('data-state')).toBe('playing');
  });

  it('keeps the poster and a Watch button when the browser blocks autoplay', async () => {
    playResult = () => Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    const { el, scroll, button } = await render();

    await scroll(1);
    expect(el.getAttribute('data-state')).toBe('idle');
    expect(el.querySelector('img.poster')).not.toBeNull();
    expect(button('Watch explainer')).toBeDefined();
  });

  it('shows the poster again when it ends, without looping', async () => {
    const { el, scroll, video, settle, button } = await render();
    await scroll(1);

    video.dispatchEvent(new Event('pause'));
    video.dispatchEvent(new Event('ended'));
    await settle();
    expect(el.getAttribute('data-state')).toBe('ended');
    expect(el.querySelector('img.poster')).not.toBeNull();
    expect(button('Watch explainer')).toBeDefined();
  });

  it('keeps the poster and shows the text alternative if the video fails', async () => {
    const { el, video, settle } = await render();

    video.dispatchEvent(new Event('error'));
    await settle();
    expect(el.querySelector('img.poster')).not.toBeNull();
    expect(el.querySelector('[role="status"]')!.textContent).toContain('couldn’t load');
    expect(el.querySelector('#explainer-scenes')!.classList).not.toContain('visually-hidden');
    expect(el.querySelectorAll('button')).toHaveLength(0);
  });

  it('describes every scene in text, in English and Spanish, with no axe violations', async () => {
    const { el, fixture } = await render();
    const scenes = () =>
      [...el.querySelectorAll('#explainer-scenes li strong')].map((s) => s.textContent!.trim());

    expect(el.querySelector('video')!.getAttribute('aria-describedby')).toBe('explainer-scenes');
    // No visible "What the video shows" link: the text is there for screen readers (#855).
    expect(el.querySelector('details')).toBeNull();
    expect(el.querySelector('#explainer-scenes')!.classList).toContain('visually-hidden');
    expect(scenes()).toHaveLength(8);
    expect(scenes()[0]).toBe('Two homes. One family.');
    expect(await axeViolations(el)).toEqual([]);

    TestBed.inject(LocaleService).setLocale('es-419');
    fixture.detectChanges();
    expect(scenes()[0]).toBe('Dos casas. Una familia.');
    expect(el.querySelector('figcaption')!.textContent).toBe(
      'Cómo funciona Parenthesis · Video sin sonido',
    );
    TestBed.inject(LocaleService).setLocale('en');
  });
});
