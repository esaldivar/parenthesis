import { DOCUMENT } from '@angular/common';
import { Directive, inject } from '@angular/core';

/**
 * Makes a "Skip to main content" link move focus to the main region on every page (#803). The app sets
 * `<base href="/">`, so a bare `href="#main"` resolves to `/#main`: on any page other than the home page, following
 * it left the page and loaded the home page instead. The link keeps its `href` (for screen readers and the browser's
 * own link handling) and focuses the target itself. The target needs `tabindex="-1"`.
 */
@Directive({
  selector: 'a[appSkipLink]',
  host: { '(click)': 'skip($event)' },
})
export class SkipLink {
  private readonly document = inject(DOCUMENT);

  protected skip(event: MouseEvent): void {
    const href = (event.currentTarget as HTMLAnchorElement | null)?.getAttribute('href') ?? '';
    const target = href.startsWith('#') ? this.document.getElementById(href.slice(1)) : null;
    if (!target) return;
    event.preventDefault();
    target.focus();
    target.scrollIntoView?.({ block: 'start' });
  }
}
