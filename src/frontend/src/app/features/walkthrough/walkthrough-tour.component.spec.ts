import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Walkthrough } from '../../core/walkthrough/walkthrough.service';
import { axeViolations } from '../../../testing/axe';
import { fakeAuth } from '../../../testing/fake-auth';
import { WalkthroughTour } from './walkthrough-tour.component';

// Synthetic family only.
const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ');

function button(within: Element, label: string): HTMLButtonElement {
  const match = [...within.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === label);
  if (!match) throw new Error(`No button "${label}" in: ${text(within)}`);
  return match;
}

describe('Website walkthrough (#817)', () => {
  let http: HttpTestingController;

  async function render(parents = 1) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), fakeAuth()] });
    http = TestBed.inject(HttpTestingController);
    for (const target of ['calendar', 'messages', 'records essentials memories']) {
      const link = document.createElement('a');
      link.href = '#';
      link.dataset['tour'] = target;
      link.scrollIntoView = () => undefined;
      link.getBoundingClientRect = () => ({ top: 790, left: 10, width: 90, height: 54, right: 100, bottom: 844, x: 10, y: 790, toJSON: () => ({}) }) as DOMRect;
      document.body.append(link);
    }
    const fixture = TestBed.createComponent(WalkthroughTour);
    fixture.autoDetectChanges();
    const tour = TestBed.inject(Walkthrough);
    tour.homeReady();
    await Promise.resolve();
    http.expectOne('/api/families/family-1').flush({
      id: 'family-1',
      name: 'Rivera Family',
      timeZone: 'America/Chicago',
      createdAt: '2026-11-01T00:00:00Z',
      members: Array.from({ length: parents }, (_, i) => ({ membershipId: `m${i}`, displayName: i ? 'Sam' : 'Alex', role: 'Parent', joinedAt: '2026-11-01T00:00:00Z', isYou: i === 0 })),
    });
    await fixture.whenStable();
    return { element: fixture.nativeElement as HTMLElement, fixture, tour };
  }

  afterEach(() => document.querySelectorAll('[data-tour]').forEach((e) => e.remove()));

  it('explains Calendar with an event, a reminder and a task, in an accessible dialog with Skip and Next', async () => {
    const { element } = await render();
    const dialog = element.querySelector('[role=dialog]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('tour-title');
    expect(text(dialog)).toContain('Step 1 of 5');
    expect(text(dialog)).toContain('Calendar');
    expect(text(dialog)).toContain('An event goes on the schedule, like Friday pickup.');
    expect(text(dialog)).toContain('A reminder nudges you at a set time, like packing the soccer bag.');
    expect(text(dialog)).toContain('A task is something to check off, like signing a permission slip.');
    expect(button(dialog, 'Skip')).toBeTruthy();
    expect(button(dialog, 'Next')).toBeTruthy();
    expect(document.activeElement?.id).toBe('tour-title');
    expect(await axeViolations(element)).toEqual([]);
  });

  it('says where a phone keeps a destination, and ends with Finish, the replay hint and the invitation', async () => {
    const { element, fixture, tour } = await render(1);
    tour.next();
    tour.next();
    await fixture.whenStable();
    expect(text(element)).toContain('Shared records');
    expect(text(element)).toContain('On a phone, you’ll find it under More.');
    tour.next();
    tour.next();
    await fixture.whenStable();
    const dialog = element.querySelector('[role=dialog]')!;
    expect(text(dialog)).toContain('Step 5 of 5');
    expect(text(dialog)).toContain('Family Memories');
    expect(text(dialog)).toContain('replay this tour any time from Help → Website walkthrough');
    expect(button(dialog, 'Skip')).toBeTruthy();
    expect(button(dialog, 'Invite a co-parent')).toBeTruthy();
    button(dialog, 'Finish').click();
    await fixture.whenStable();
    expect(element.querySelector('[role=dialog]')).toBeNull();
    expect(http.expectOne('/api/me/walkthrough').request.body).toEqual({ outcome: 'Completed' });
  });

  it('doesn’t offer the invitation when a co-parent is connected', async () => {
    const { element, fixture, tour } = await render(2);
    for (let i = 0; i < 4; i++) tour.next();
    await fixture.whenStable();
    expect(() => button(element, 'Invite a co-parent')).toThrow();
  });

  it('Escape skips the tour', async () => {
    const { element, fixture } = await render();
    element.querySelector('[role=dialog]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(element.querySelector('[role=dialog]')).toBeNull();
    expect(http.expectOne('/api/me/walkthrough').request.body).toEqual({ outcome: 'Skipped' });
  });
});
