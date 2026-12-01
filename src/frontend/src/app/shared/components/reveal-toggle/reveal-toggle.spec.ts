import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RevealToggle } from './reveal-toggle';

@Component({
  imports: [RevealToggle],
  template: `<input #pin type="password" value="1234" /><app-reveal-toggle [input]="pin" />`,
})
class Host {}

describe('RevealToggle', () => {
  it('shows and hides the field, saying which in its name and pressed state', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector('input')!;
    const button = host.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('Show PIN');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(button.getAttribute('aria-label')).toBe('Hide PIN');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    fixture.detectChanges();
    expect(input.type).toBe('password');
  });
});
