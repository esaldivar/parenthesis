import { TestBed } from '@angular/core/testing';
import { Api, ChangeRequest } from '../../../../core/api/api';
import { fakeAuth } from '../../../../../testing/fake-auth';
import { ApprovalsPage } from './approvals-page.component';
import { LocaleService } from '../../../../core/i18n/locale.service';

// Synthetic family only. The API is faked: the page's own focus handling is what's under test.
const request = (overrides: Partial<ChangeRequest> = {}): ChangeRequest => ({
  id: 'request-1',
  type: 'CalendarCreate',
  targetType: 'calendar_event',
  targetId: 'event-1',
  summary: 'Pending school meeting',
  reason: null,
  status: 'Pending',
  proposerMembershipId: 'm-sam',
  createdAt: '2026-10-01T12:00:00Z',
  approvals: 1,
  requiredApprovals: 2,
  canDecide: true,
  proposedByYou: false,
  resolvedAt: null,
  decisions: [],
  ...overrides,
});

describe('approvals focus after Cancel and decisions (#279)', () => {
  let pending: ChangeRequest[];

  async function render() {
    const api = {
      approvals: vi.fn(async (_family: string, which?: string) => (which === 'history' ? [] : pending)),
      family: vi.fn(async () => ({ id: 'family-1', name: 'Rivera Family', timeZone: 'America/Chicago', createdAt: '', members: [] })),
      children: vi.fn(async () => []),
      approve: vi.fn(async () => {
        pending = [];
      }),
      reject: vi.fn(async () => {
        pending = [];
      }),
      withdraw: vi.fn(async () => {
        pending = [];
      }),
      maybe: vi.fn(async () => pending[0]),
    };
    TestBed.configureTestingModule({ providers: [fakeAuth(), { provide: Api, useValue: api }] });
    const fixture = TestBed.createComponent(ApprovalsPage);
    document.body.appendChild(fixture.nativeElement);
    await settle(fixture);
    return { fixture, api, page: fixture.nativeElement as HTMLElement };
  }

  async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
    for (let i = 0; i < 4; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
  }

  /** The decision reloads the list asynchronously; wait for that render and the focus move after it. */
  async function focused(fixture: { detectChanges(): void }, page: HTMLElement) {
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(document.activeElement).toBe(page.querySelector('#waiting-heading'));
    });
  }

  const button = (within: HTMLElement, label: string) => {
    const match = [...within.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === label);
    if (!match) {
      throw new Error(`No button "${label}"`);
    }
    return match;
  };

  beforeEach(() => {
    pending = [request()];
  });

  it('offers Maybe only on eligible invitations, and its form returns focus to Maybe when closed (#757)', async () => {
    pending = [
      request({ canMaybe: true, maybeDeadlineLimit: '2099-11-21T23:00:00Z' }),
      request({ id: 'request-2', targetId: 'event-2', type: 'CalendarCancel', canMaybe: false }),
    ];
    const { fixture, page } = await render();
    expect(page.querySelectorAll('[data-maybe]')).toHaveLength(1);

    page.querySelector<HTMLButtonElement>('[data-maybe="request-1"]')!.click();
    await settle(fixture);
    expect(document.activeElement).toBe(page.querySelector('#maybe-request-1-reason'));
    expect(page.textContent).toContain('If you don’t accept or decline by your deadline, it expires and isn’t confirmed.');

    button(page, 'Not now').click();
    await settle(fixture);
    expect(page.querySelector('app-maybe-form')).toBeNull();
    expect(document.activeElement).toBe(page.querySelector('[data-maybe="request-1"]'));
  });

  it('shows a Maybe’s reason and deadline while it waits, and an expired request as not confirmed (#757)', async () => {
    pending = [
      request({
        canMaybe: false,
        maybe: { membershipId: 'm-you', reason: 'I may be working.', deadline: '2026-11-19T23:00:00Z', answeredAt: '2026-11-15T12:00:00Z', reminderDue: true },
      }),
    ];
    const { page } = await render();
    expect(page.querySelector('.chip--maybe')!.textContent).toContain('Maybe · decide by Thu, Nov 19, 5:00 PM');
    expect(page.textContent).toContain('“I may be working.”');
    // Accept and Decline stay available until the deadline.
    expect(page.querySelector('[data-approve="request-1"]')).not.toBeNull();
    expect(page.querySelector('[data-maybe]')).toBeNull();
  });

  it('returns focus to the item’s Decline button when the decline form is cancelled', async () => {
    const { fixture, page } = await render();
    const decline = button(page, 'Decline');
    decline.focus();
    decline.click();
    await settle(fixture);
    expect(page.querySelector('textarea')).not.toBeNull();

    const cancel = button(page, 'Cancel');
    cancel.focus();
    cancel.click();
    await settle(fixture);

    expect(page.querySelector('textarea')).toBeNull();
    expect(document.activeElement).toBe(button(page, 'Decline'));
    expect(document.activeElement).not.toBe(document.body);
  });

  for (const [label, action] of [
    ['Approve', 'approve'],
    ['Decline', 'reject'],
  ] as const) {
    it(`moves focus to the Waiting heading after ${label}, since the item leaves the list`, async () => {
      const { fixture, page, api } = await render();
      if (label === 'Decline') {
        button(page, 'Decline').click();
        await settle(fixture);
      }
      const decide = button(page, label);
      decide.focus();
      decide.click();
      await settle(fixture);

      expect(api[action]).toHaveBeenCalled();
      await focused(fixture, page);
      expect(page.textContent).toContain('Nothing is waiting for either of you.');
    });
  }

  it('moves focus to the Waiting heading after Withdraw', async () => {
    pending = [request({ canDecide: false, proposedByYou: true, proposerMembershipId: 'm-alex' })];
    const { fixture, page, api } = await render();
    const withdraw = button(page, 'Withdraw');
    withdraw.focus();
    withdraw.click();
    await settle(fixture);

    expect(api.withdraw).toHaveBeenCalled();
    await focused(fixture, page);
  });

  for (const [label, action] of [
    ['Approve', 'approve'],
    ['Decline', 'reject'],
  ] as const) {
    it(`returns focus to ${label} when the decision fails, so it can be retried`, async () => {
      const { fixture, page, api } = await render();
      api[action].mockRejectedValueOnce(new Error('offline'));
      if (label === 'Decline') {
        button(page, 'Decline').click();
        await settle(fixture);
      }
      const decide = button(page, label);
      decide.focus();
      decide.click();
      await settle(fixture);

      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(page.querySelector('[role="alert"]')).not.toBeNull();
        expect(document.activeElement).toBe(button(page, label));
      });
    });
  }

  it('moves focus to the Waiting heading when a failed decision’s item has left the list', async () => {
    const { fixture, page, api } = await render();
    api.approve.mockImplementationOnce(async () => {
      pending = [];
      throw new Error('already decided');
    });
    const approve = button(page, 'Approve');
    approve.focus();
    approve.click();
    await settle(fixture);

    await focused(fixture, page);
  });
});

describe('approvals in Spanish (#534)', () => {
  it('shows statuses, the proposer and request summaries in Spanish, keeping the family’s titles', async () => {
    const resolved = request({
      id: 'request-2', status: 'Approved', proposedByYou: true, canDecide: false, resolvedAt: '2026-11-07T12:00:00Z',
      summary: 'Change Dinner with Sam', type: 'CalendarModify',
    });
    const waiting = request({ summary: 'Family event: Dinner, Dec 4', type: 'JointEventCreate' });
    const api = {
      approvals: vi.fn(async (_family: string, which?: string) => (which === 'history' ? [resolved] : [waiting])),
      family: vi.fn(async () => ({ id: 'family-1', name: 'Rivera Family', timeZone: 'America/Chicago', createdAt: '', members: [] })),
      children: vi.fn(async () => []),
    };
    TestBed.configureTestingModule({ providers: [fakeAuth(), { provide: Api, useValue: api }] });
    TestBed.inject(LocaleService).setLocale('es-419');
    const fixture = TestBed.createComponent(ApprovalsPage);
    for (let i = 0; i < 4; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    const text = (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
    expect(text).toMatch(/Evento familiar: Dinner, 4 dic/);
    expect(text).toContain('Cambiar Dinner with Sam');
    expect(text).toContain('Propuesto por ti');
    expect(text).toContain('Aprobada');
    expect(text).not.toMatch(/\b(Approved|Declined|Withdrawn|Family event|Change Dinner)\b|por you/);
    TestBed.inject(LocaleService).setLocale('en');
  });
});

describe('expired Maybe answers in the history (#757)', () => {
  for (const [locale, expired, declined] of [
    ['en', 'Expired — not confirmed', 'Declined'],
    ['es-419', 'Vencida — no confirmada', 'Rechazada'],
  ] as const) {
    it(`tells an expired request from a declined one (${locale})`, async () => {
      const maybe = { membershipId: 'm-sam', reason: 'Work', deadline: '2026-11-19T23:00:00Z', answeredAt: '2026-11-15T12:00:00Z', reminderDue: true };
      const history = [
        request({ id: 'expired', status: 'Expired', canDecide: false, resolvedAt: '2026-11-19T23:05:00Z', maybe }),
        request({ id: 'declined', status: 'Rejected', canDecide: false, resolvedAt: '2026-11-18T12:00:00Z', decisions: [{ deciderMembershipId: 'm-you', decision: 'Reject', comment: null, decidedAt: '2026-11-18T12:00:00Z' }] }),
      ];
      const api = {
        approvals: vi.fn(async (_family: string, which?: string) => (which === 'history' ? history : [])),
        family: vi.fn(async () => ({ id: 'family-1', name: 'Rivera Family', timeZone: 'America/Chicago', createdAt: '', members: [] })),
        children: vi.fn(async () => []),
      };
      TestBed.configureTestingModule({ providers: [fakeAuth(), { provide: Api, useValue: api }] });
      TestBed.inject(LocaleService).setLocale(locale);
      const fixture = TestBed.createComponent(ApprovalsPage);
      for (let i = 0; i < 4; i++) {
        fixture.detectChanges();
        await fixture.whenStable();
      }
      const page = fixture.nativeElement as HTMLElement;
      expect(page.querySelector('[data-request="expired"] .chip')!.textContent!.trim()).toBe(expired);
      expect(page.querySelector('[data-request="expired"] .chip')!.getAttribute('data-status')).toBe('Expired');
      expect(page.querySelector('[data-request="declined"] .chip')!.textContent!.trim()).toBe(declined);
      expect(page.querySelector('[data-request="expired"]')!.textContent).toContain('“Work”');
      TestBed.inject(LocaleService).setLocale('en');
    });
  }
});
