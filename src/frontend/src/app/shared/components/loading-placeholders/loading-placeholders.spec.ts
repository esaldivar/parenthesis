import { TestBed } from '@angular/core/testing';
import { LoadingPlaceholders } from './loading-placeholders';

describe('LoadingPlaceholders', () => {
  it('draws one hidden bar per height', () => {
    const fixture = TestBed.createComponent(LoadingPlaceholders);
    fixture.componentRef.setInput('heights', [24, 44, 44]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.getAttribute('aria-hidden')).toBe('true');
    const bars = [...host.querySelectorAll<HTMLElement>('.bar')];
    expect(bars.map(bar => bar.style.blockSize)).toEqual(['24px', '44px', '44px']);
  });

  it('defaults to two 44px bars', () => {
    const fixture = TestBed.createComponent(LoadingPlaceholders);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.bar').length).toBe(2);
  });
});
