import { TestBed } from '@angular/core/testing';
import { PageContainer, PageWidth } from './page-container.component';

describe('PageContainer', () => {
  const widths: PageWidth[] = ['default', 'wide', 'form', 'reading', 'full'];

  it.each(widths)('selects the %s width', (width) => {
    const fixture = TestBed.createComponent(PageContainer);
    fixture.componentRef.setInput('width', width);
    fixture.detectChanges();
    expect(fixture.nativeElement.getAttribute('data-page-width')).toBe(width);
  });

  it('can defer gutters to the surrounding shell', () => {
    const fixture = TestBed.createComponent(PageContainer);
    fixture.detectChanges();
    expect(fixture.nativeElement.classList.contains('page-container--flush')).toBe(false);
    fixture.componentRef.setInput('gutters', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.classList.contains('page-container--flush')).toBe(true);
  });
});
