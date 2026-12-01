import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GoogleCalendarStatus, GooglePhotosStatus } from '../../../../core/api/api';
import { axeViolations } from '../../../../../testing/axe';
import { GoogleAccountSettings } from './google-account-settings.component';

// Synthetic family only.
const CALENDAR = '/api/families/family-1/google-calendar';
const PHOTOS = '/api/families/family-1/memories/google-photos';
const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ');

const calendar = (overrides: Partial<GoogleCalendarStatus> = {}): GoogleCalendarStatus => ({
  available: true,
  state: 'NotConnected',
  problem: 'None',
  calendarName: 'Parenthesis Family',
  connectedAt: null,
  lastSyncedAt: null,
  copyTypes: ['ParentingTime'],
  accountEmail: null,
  ...overrides,
});
const photos = (overrides: Partial<GooglePhotosStatus> = {}): GooglePhotosStatus => ({
  available: true,
  state: 'NotConnected',
  problem: 'None',
  connectedAt: null,
  exportedCount: 0,
  albumCount: 0,
  waitingCount: 0,
  returnEventId: null,
  accountEmail: null,
  ...overrides,
});

function button(within: Element, label: string): HTMLButtonElement {
  const match = [...within.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === label);
  if (!match) throw new Error(`No button "${label}" in: ${text(within)}`);
  return match;
}

describe('Shared Google integration account (#642)', () => {
  let http: HttpTestingController;

  async function render(c: GoogleCalendarStatus, p: GooglePhotosStatus) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(GoogleAccountSettings);
    fixture.componentRef.setInput('familyId', 'family-1');
    fixture.detectChanges();
    http.expectOne(CALENDAR).flush(c);
    http.expectOne(PHOTOS).flush(p);
    await settle(fixture);
    return fixture;
  }

  async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
    for (let i = 0; i < 3; i++) {
      await fixture.whenStable();
      fixture.detectChanges();
    }
  }

  it('explains that nothing is connected yet, and that each service asks separately', async () => {
    const fixture = await render(calendar(), photos());
    const element: HTMLElement = fixture.nativeElement;
    expect(text(element)).toContain('No Google account is connected.');
    expect(text(element)).toContain('each one asks for its own permission');
    expect(element.querySelector('button')).toBeNull();
    expect(await axeViolations(element)).toEqual([]);
  });

  it('changes the account only after explaining it, keeping what’s already in Google', async () => {
    const fixture = await render(
      calendar({ state: 'Connected', accountEmail: 'alex.google@example.test' }),
      photos({ state: 'Connected', accountEmail: 'alex.google@example.test' }),
    );
    const element: HTMLElement = fixture.nativeElement;
    let changed = 0;
    fixture.componentInstance.changed.subscribe(() => changed++);
    expect(text(element)).toContain('Your Google services use alex.google@example.test.');

    button(element, 'Change account').click();
    await settle(fixture);
    const panel = element.querySelector('.panel')!;
    expect(text(panel)).toContain('Nothing already in that account is deleted');
    expect(text(panel)).toContain('connect each service again');
    expect(text(panel)).toContain('your co-parent’s connections don’t change');
    expect(await axeViolations(element)).toEqual([]);
    http.expectNone({ method: 'DELETE' });

    button(panel, 'Change account').click();
    // The calendar is kept in Google; Photos never deletes what was exported.
    http.expectOne((r) => r.method === 'DELETE' && r.url === CALENDAR && r.params.get('keepData') === 'true').flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne({ method: 'DELETE', url: PHOTOS }).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    http.expectOne(CALENDAR).flush(calendar());
    http.expectOne(PHOTOS).flush(photos());
    await settle(fixture);
    expect(text(element)).toContain('No Google account is connected.');
    expect(changed).toBe(1);
  });

  it('disconnects only the services that are connected', async () => {
    const fixture = await render(calendar(), photos({ state: 'NeedsReconnect', accountEmail: 'alex.google@example.test' }));
    const element: HTMLElement = fixture.nativeElement;
    button(element, 'Disconnect account').click();
    await settle(fixture);
    button(element.querySelector('.panel')!, 'Disconnect account').click();
    http.expectNone({ method: 'DELETE', url: CALENDAR });
    http.expectOne({ method: 'DELETE', url: PHOTOS }).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    http.expectOne(CALENDAR).flush(calendar());
    http.expectOne(PHOTOS).flush(photos());
    await settle(fixture);
    expect(text(element)).toContain('No Google account is connected.');
  });

  it('says when Google integrations aren’t set up on this site', async () => {
    const fixture = await render(calendar({ available: false }), photos({ available: false }));
    expect(text(fixture.nativeElement)).toContain('aren’t available on this site yet');
  });
});
