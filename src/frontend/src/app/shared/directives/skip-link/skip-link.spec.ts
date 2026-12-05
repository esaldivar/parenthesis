import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SkipLink } from './skip-link';

@Component({
  imports: [SkipLink],
  template: `
    <a appSkipLink href="#test-main">Skip to main content</a>
    <a appSkipLink href="#missing">Skip nowhere</a>
    <main id="test-main" tabindex="-1">Content</main>
  `,
})
class Host {}

describe('SkipLink (#803)', () => {
  it('focuses the main region without leaving the page', () => {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    try {
      const [link] = fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>;
      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      link.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement?.id).toBe('test-main');
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('leaves the browser default alone when the target is missing', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelectorAll('a')[1] as HTMLAnchorElement;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    event.preventDefault = vi.fn();
    link.dispatchEvent(event);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
