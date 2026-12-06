import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api, FamilySummary, Me, RecordEntry, SharedFund, SupportRecord } from '../../../../core/api/api';
import { AuthStore } from '../../../../core/auth/auth.store';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { SharedRecordsPage } from './shared-records-page.component';

describe('SharedRecordsPage', () => {
  const fund: SharedFund = {
    id: 'fund-1', approvalId: 'approval-1', title: 'School supplies', currency: 'USD',
    proposerId: 'co-parent', proposerShareMinor: 18000, coParentShareMinor: 12000,
    childIds: ['child-1'], status: 'AwaitingAgreement',
  };

  async function render(funds: SharedFund[] = [], support: SupportRecord[] = [], attachmentsReady = true, add?: string) {
    const user = signal<Me | null>({ id: 'user', displayName: 'Parent', email: 'parent@example.test' });
    const currentFamily = signal<FamilySummary | null>({ id: 'family', name: 'Family', timeZone: 'UTC', role: 'Parent' });
    const api = {
      family: vi.fn().mockResolvedValue({
        members: [
          { membershipId: 'parent', isYou: true, role: 'Parent' },
          { membershipId: 'co-parent', isYou: false, role: 'Parent' },
        ],
      }),
      children: vi.fn().mockResolvedValue([{ id: 'child-1', firstName: 'Jordan', status: 'Active' }]),
      sharedFunds: vi.fn().mockResolvedValue(funds),
      childSupport: vi.fn().mockResolvedValue(support),
      createChildSupport: vi.fn(),
      reportContribution: vi.fn(),
      reportSupportPayment: vi.fn(),
      respondToEntry: vi.fn(),
      sharedRecordsPdf: vi.fn(),
      sharedRecordsAttention: vi.fn().mockResolvedValue({ count: 0 }),
      sharedRecordsAttachmentStorage: vi.fn().mockResolvedValue({ ready: attachmentsReady }),
      entryAttachmentUrl: (familyId: string, id: string) => `/api/families/${familyId}/shared-records/entries/${id}/attachment`,
      proposeSharedFund: vi.fn().mockResolvedValue({ id: 'new', approvalId: 'new-approval', status: 'AwaitingAgreement' }),
      approve: vi.fn().mockResolvedValue({ status: 'Approved' }),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: api }, { provide: AuthStore, useValue: { user, currentFamily, status: () => 'signed-in' } }],
    });
    const fixture = TestBed.createComponent(SharedRecordsPage);
    fixture.componentRef.setInput('add', add);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.textContent).not.toContain('Loading shared records');
    });
    const button = (label: string) => Array.from(page.querySelectorAll('button')).find(item => item.textContent?.trim() === label);
    /** #721: the page opens on the overview; a record's card opens its page. */
    const open = (title: string) => {
      Array.from(page.querySelectorAll<HTMLButtonElement>('.record-card')).find(card => card.textContent!.includes(title))!.click();
      fixture.detectChanges();
    };
    return { api, button, currentFamily, fixture, open, page };
  }

  it('keeps the chosen range for a retry and drops a pending export on profile switch', async () => {
    const { api, currentFamily, fixture, page } = await render();
    const disclosure = page.querySelector<HTMLDetailsElement>('.records-export')!;
    disclosure.open = true;
    disclosure.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    const form = disclosure.querySelector('form')!;
    const from = form.querySelector<HTMLInputElement>('[name="exportFrom"]')!;
    const to = form.querySelector<HTMLInputElement>('[name="exportTo"]')!;
    from.value = '2026-11-07';
    to.value = '2026-11-06';
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(form.querySelector('[role="alert"]')?.textContent).toContain('in order');
    expect(api.sharedRecordsPdf).not.toHaveBeenCalled();

    to.value = '2026-11-09';
    api.sharedRecordsPdf.mockRejectedValueOnce(new HttpErrorResponse({ status: 422 }));
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(form.querySelector('[role="alert"]')?.textContent).toContain('no submissions');
    expect(from.value).toBe('2026-11-07');
    expect(to.value).toBe('2026-11-09');

    let resolve!: (blob: Blob) => void;
    api.sharedRecordsPdf.mockReturnValueOnce(new Promise<Blob>(done => { resolve = done; }));
    form.dispatchEvent(new Event('submit'));
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(form.querySelector('[role="status"]')?.textContent).toContain('Preparing');
    expect(api.sharedRecordsPdf).toHaveBeenCalledTimes(2);
    expect(api.sharedRecordsPdf).toHaveBeenLastCalledWith('family', '2026-11-07', '2026-11-09');

    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      currentFamily.set({ id: 'family', name: 'Family', timeZone: 'UTC', role: 'Child' });
      resolve(new Blob(['%PDF'], { type: 'application/pdf' }));
      await fixture.whenStable();
      fixture.detectChanges();
      expect(page.querySelector('.records-export')).toBeNull();
      expect(click).not.toHaveBeenCalled();
    } finally {
      click.mockRestore();
    }
  });

  it('opens the existing request form once when arriving from Quick Add', async () => {
    const { fixture, page } = await render([], [], true, '1');
    expect(page.querySelector('form')).not.toBeNull();
    page.querySelector<HTMLButtonElement>('button[aria-label="Back to shared records"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(page.querySelector('form')).toBeNull();
  });

  it('submits the approved form and shows that the co-parent still needs to agree', async () => {
    const { api, button, fixture, page } = await render();
    button('New request')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    for (const [name, value] of [['title', 'School supplies'], ['yourShare', '180'], ['coParentShare', '120']]) {
      const input = page.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    page.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    let complete!: (value: { id: string; approvalId: string; status: string }) => void;
    api.proposeSharedFund.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
    const form = page.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(page.querySelector('app-loading-indicator [role="status"]')?.textContent).toBe('Sending request…');
    // The branded indicator sits right above the submit button, so it's in view while the button is (#496).
    const indicator = form.querySelector('app-loading-indicator');
    expect(indicator?.querySelector('svg')).not.toBeNull();
    expect(indicator?.nextElementSibling?.matches('button[type="submit"]')).toBe(true);
    expect(page.querySelectorAll('app-loading-indicator')).toHaveLength(1);
    expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    form.dispatchEvent(new Event('submit'));
    expect(api.proposeSharedFund).toHaveBeenCalledTimes(1);
    complete({ id: 'new', approvalId: 'new-approval', status: 'AwaitingAgreement' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.proposeSharedFund).toHaveBeenCalledWith('family', {
      title: 'School supplies', currency: 'USD', childIds: ['child-1'],
      proposerShareMinor: 18000, coParentShareMinor: 12000,
    });
    expect(page.textContent).toContain('Awaiting agreement');
    expect(page.textContent).toContain('Waiting for your co-parent to agree.');
    expect(button('Agree to proposal')).toBeUndefined();
  });

  it('shows the viewer’s share and agrees to the exact request as the other parent', async () => {
    const { open, api, button, fixture, page } = await render([fund]);
    open('School supplies');
    expect(page.textContent).toContain('You $120.00');
    api.sharedRecordsAttention.mockClear();
    button('Agree to proposal')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.approve).toHaveBeenCalledWith('family', 'approval-1');
    // The navigation dot is read again at once: this proposal no longer waits on this parent.
    await vi.waitFor(() => expect(api.sharedRecordsAttention).toHaveBeenCalled());
    expect(page.textContent).toContain('Agreed split');
    expect(button('Agree to proposal')).toBeUndefined();
  });

  it('removes loaded fund details when switching to a child profile', async () => {
    const { api, currentFamily, fixture, page } = await render([fund]);
    expect(page.textContent).toContain('School supplies');

    currentFamily.set({ id: 'family', name: 'Family', timeZone: 'UTC', role: 'Child' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.textContent).not.toContain('School supplies');
    expect(page.textContent).not.toContain('Shared records');
    expect(api.sharedFunds).toHaveBeenCalledTimes(1);
  });

  const entry = (overrides: Partial<RecordEntry>): RecordEntry => ({
    id: 'entry', yours: false, amountMinor: 4000, paidOn: '2026-11-07', paidTo: 'Vendor', submittedAt: '2026-11-07T14:16:00Z',
    status: 'Pending', respondedAt: null, attachmentType: 'application/pdf', canRespond: false, ...overrides,
  });
  const openFund: SharedFund = {
    ...fund, status: 'Open', proposerId: 'parent',
    entries: [
      entry({ id: 'mine', yours: true, amountMinor: 4000 }),
      entry({ id: 'theirs', amountMinor: 16000, status: 'Acknowledged', respondedAt: '2026-11-06T12:00:00Z' }),
    ],
    totals: { acknowledgedMinor: 16000, pendingMinor: 4000, disputedMinor: 0 },
  };

  it('updates the fund status badges when the locale changes on the open page', async () => {
    const { button, fixture, open, page } = await render([
      fund,
      { ...openFund, id: 'open-fund', title: 'Soccer season' },
      { ...fund, id: 'ended-fund', title: 'Piano lessons', status: 'ProposalEnded' },
    ]);
    const locale = TestBed.inject(LocaleService);
    const badge = () => page.querySelector('.ledger .badges .badge:last-child')?.textContent?.trim();
    const back = () => { button(locale.locale() === 'en' ? 'All shared records' : 'Todos los registros compartidos')!.click(); fixture.detectChanges(); };

    open('School supplies');
    expect(badge()).toBe('Awaiting agreement');
    try {
      locale.setLocale('es-419');
      fixture.detectChanges();
      expect(badge()).toBe('Pendiente de acuerdo');

      back();
      open('Soccer season');
      expect(badge()).toBe('Aprobado');

      back();
      open('Piano lessons');
      expect(badge()).toBe('Propuesta finalizada');
    } finally {
      locale.setLocale('en');
    }
  });

  it('shows only acknowledged contributions as progress, with pending amounts in text', async () => {
    const { open, page } = await render([openFund]);
    open('School supplies');
    const progress = Array.from(page.querySelectorAll('app-record-progress p'), p => p.textContent!.trim()).join(' ');
    expect(progress).toContain('Acknowledged $160.00');
    expect(progress).toContain('of $300.00 agreed target');
    expect(progress).toContain('$40.00 awaiting acknowledgment');
    expect(progress).toContain('$140.00 to reach target');
    expect(page.querySelector('.thermometer')!.getAttribute('aria-hidden')).toBe('true');
    const history = page.querySelectorAll('app-record-history li');
    expect(history).toHaveLength(2);
    expect(history[0].textContent).toContain('Awaiting acknowledgment');
    expect(history[1].textContent).toContain('Acknowledged');
    // The response keeps its time, so two answers on the same day stay distinct.
    expect(history[1].textContent!.replace(/\s+/g, ' ')).toMatch(/Acknowledged Nov \d+, \d{1,2}:\d{2}\s?[AP]M/);
    expect(history[0].querySelector('a')!.getAttribute('href')).toBe('/api/families/family/shared-records/entries/mine/attachment');
    // The reporter can't answer their own report.
    expect(page.textContent).not.toContain('Acknowledge contribution');
  });

  it('lets the other parent confirm receipt or flag a mismatch, and a mismatch never counts', async () => {
    const pending = { ...openFund, entries: [entry({ id: 'transfer', paidTo: 'CoParent', canRespond: true })],
      totals: { acknowledgedMinor: 0, pendingMinor: 4000, disputedMinor: 0 } };
    const { api, button, fixture, open, page } = await render([pending]);
    // #721: the overview says this record waits on this parent before it's opened.
    expect(page.querySelector('.needs h2')!.textContent).toBe('1 thing needs your response');
    expect(page.querySelector('.record-card .cta')!.textContent!.trim()).toBe('Review report');
    open('School supplies');
    expect(button('Acknowledge contribution')).toBeUndefined();
    api.respondToEntry.mockResolvedValue(entry({ id: 'transfer', paidTo: 'CoParent', status: 'Disputed', respondedAt: '2026-11-07T15:00:00Z' }));
    Array.from(page.querySelectorAll('button')).find(b => b.textContent!.includes('Flag a mismatch'))!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.textContent).toContain('Mismatch flagged');
    });
    expect(api.respondToEntry).toHaveBeenCalledWith('family', 'transfer', 'dispute');
    const progress = Array.from(page.querySelectorAll('app-record-progress p'), p => p.textContent!.trim()).join(' ');
    expect(progress).toContain('Acknowledged $0.00');
    expect(progress).toContain('$40.00 flagged as a mismatch, not counted');
  });

  it('reads a chosen photo before clearing the picker, and sends that copy (#847)', async () => {
    const { open, api, button, fixture, page } = await render([openFund]);
    open('School supplies');
    button('Report contribution')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const amount = page.querySelector<HTMLInputElement>('input[name="amount"]')!;
    amount.value = '40';
    amount.dispatchEvent(new Event('input'));

    const picker = page.querySelector<HTMLInputElement>('input[type="file"]')!;
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2])], 'IMG_5677.jpeg', { type: 'image/jpeg' });
    let read!: (bytes: ArrayBuffer) => void;
    vi.spyOn(photo, 'arrayBuffer').mockReturnValue(new Promise((resolve) => { read = resolve; }));
    const cleared = vi.fn();
    Object.defineProperty(picker, 'files', { value: [photo], configurable: true });
    Object.defineProperty(picker, 'value', { get: () => '', set: cleared, configurable: true });
    picker.dispatchEvent(new Event('change'));
    await Promise.resolve();
    expect(cleared).not.toHaveBeenCalled();
    read(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]).buffer);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.textContent).toContain('IMG_5677.jpeg');
    });
    expect(cleared).toHaveBeenCalledWith('');

    api.reportContribution.mockResolvedValueOnce(entry({ id: 'new', yours: true, amountMinor: 4000 }));
    page.querySelector('app-report-form form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => expect(api.reportContribution).toHaveBeenCalled());
    const sent = api.reportContribution.mock.calls[0][2].file as File;
    expect(sent).not.toBe(photo);
    expect([...new Uint8Array(await sent.arrayBuffer())]).toEqual([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
  });

  it('lets only the latest choice clear the picker, so a slow photo cannot clear the next one', async () => {
    const { open, button, fixture, page } = await render([openFund]);
    open('School supplies');
    button('Report contribution')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const picker = page.querySelector<HTMLInputElement>('input[type="file"]')!;
    const cleared = vi.fn();
    Object.defineProperty(picker, 'value', { get: () => '', set: cleared, configurable: true });
    const jpeg = [0xff, 0xd8, 0xff, 0xe0, 1, 2];
    const slow = new File([new Uint8Array(jpeg)], 'IMG_0001.jpeg', { type: 'image/jpeg' });
    let read!: (bytes: ArrayBuffer) => void;
    vi.spyOn(slow, 'arrayBuffer').mockReturnValue(new Promise((resolve) => { read = resolve; }));
    const next = new File([new Uint8Array(jpeg)], 'IMG_0002.jpeg', { type: 'image/jpeg' });

    Object.defineProperty(picker, 'files', { value: [slow], configurable: true });
    picker.dispatchEvent(new Event('change'));
    Object.defineProperty(picker, 'files', { value: [next], configurable: true });
    picker.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.textContent).toContain('IMG_0002.jpeg');
    });
    expect(cleared).toHaveBeenCalledTimes(1);

    read(new Uint8Array(jpeg).buffer);
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(cleared).toHaveBeenCalledTimes(1);
    expect(page.textContent).toContain('IMG_0002.jpeg');
    expect(page.textContent).not.toContain('IMG_0001.jpeg');
  });

  it('keeps the report and its request id when sending fails, then records it on retry', async () => {
    const { open, api, button, fixture, page } = await render([openFund]);
    open('School supplies');
    button('Report contribution')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const amount = page.querySelector<HTMLInputElement>('input[name="amount"]')!;
    amount.value = '40';
    amount.dispatchEvent(new Event('input'));
    // No attachment: nothing is sent.
    page.querySelector('app-report-form form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(page.textContent).toContain('A report can’t be sent without one.');
    expect(api.reportContribution).not.toHaveBeenCalled();

    const picker = page.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(['%PDF-1.4'], 'soccer-payment.pdf', { type: 'application/pdf' });
    Object.defineProperty(picker, 'files', { value: [file], configurable: true });
    picker.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.textContent).toContain('soccer-payment.pdf');
    });

    let fail!: (reason: Error) => void;
    api.reportContribution.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    page.querySelector('app-report-form form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(page.querySelector('app-loading-indicator [role="status"]')?.textContent).toBe('Reporting contribution…');
    const reportIndicator = page.querySelector('app-report-form form app-loading-indicator');
    expect(reportIndicator?.querySelector('svg')).not.toBeNull();
    expect(reportIndicator?.nextElementSibling?.querySelector('button[type="submit"]')).not.toBeNull();
    fail(new Error('offline'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.textContent).toContain('Your entries are still here.');
    });
    expect(page.querySelector('app-loading-indicator svg')).toBeNull();
    expect(page.querySelector<HTMLInputElement>('input[name="amount"]')!.value).toBe('40');

    api.reportContribution.mockResolvedValueOnce(entry({ id: 'new', yours: true, amountMinor: 4000 }));
    page.querySelector('app-report-form form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.querySelector('app-report-form')).toBeNull();
    });
    const [first, second] = api.reportContribution.mock.calls;
    expect(first[2]).toMatchObject({ amountMinor: 4000, paidTo: 'Vendor', file });
    expect(second[2].requestId).toBe(first[2].requestId);
    expect(page.querySelectorAll('app-record-history li')).toHaveLength(3);
  });

  it('labels Child Support as its own record type, and only the paying parent reports payments', async () => {
    const record: SupportRecord = {
      id: 'support-1', title: 'November 2026', currency: 'USD', youPay: false, referenceMinor: 50000,
      createdAt: '2026-11-07T12:00:00Z', createdByYou: true,
      entries: [entry({ id: 'paid', paidTo: 'CoParent', amountMinor: 25000, status: 'Acknowledged', respondedAt: '2026-11-07T13:00:00Z' })],
      totals: { acknowledgedMinor: 25000, pendingMinor: 0, disputedMinor: 0 },
    };
    const { button, fixture, page } = await render([openFund], [record]);
    const support = Array.from(page.querySelectorAll<HTMLButtonElement>('.record-card')).find(b => b.textContent!.includes('November 2026'))!;
    expect(support.textContent).toContain('Child Support');
    support.click();
    fixture.detectChanges();
    expect(page.querySelector('.badge.support')!.textContent).toBe('Child Support');
    expect(page.textContent).toContain('Receipt confirmed');
    expect(page.textContent).toContain('of $500.00 reference amount');
    expect(page.textContent).toContain('Use your required payment channel.');
    expect(button('Report payment')).toBeUndefined();
  });

  it('creates a Child Support record from the request type picker', async () => {
    const { api, button, fixture, page } = await render([], []);
    button('New request')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    Array.from(page.querySelectorAll<HTMLButtonElement>('[role="radio"]')).find(b => b.textContent!.includes('Child Support'))!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const title = page.querySelector<HTMLInputElement>('input[name="supportTitle"]')!;
    title.value = 'November 2026';
    title.dispatchEvent(new Event('input'));
    page.querySelectorAll<HTMLInputElement>('input[name="youPay"]')[0].click();
    const reference = page.querySelector<HTMLInputElement>('input[name="reference"]')!;
    reference.value = '500';
    reference.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    api.createChildSupport.mockResolvedValue({
      id: 'support-2', title: 'November 2026', currency: 'USD', youPay: true, referenceMinor: 50000,
      createdAt: '2026-11-07T12:00:00Z', createdByYou: true, entries: [],
      totals: { acknowledgedMinor: 0, pendingMinor: 0, disputedMinor: 0 },
    });
    page.querySelector('app-support-form form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.textContent).toContain('No payments reported yet.');
    });
    expect(api.createChildSupport).toHaveBeenCalledWith('family', { title: 'November 2026', currency: 'USD', youPay: true, referenceMinor: 50000 });
    expect(button('Report payment')).toBeDefined();
  });

  it('says up front that reports can’t be sent while attachments can’t be saved', async () => {
    const { open, button, fixture, page } = await render([openFund], [], false);
    open('School supplies');
    button('Report contribution')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.querySelector('app-report-form [role="status"]')!.textContent).toContain(
      'Attachments can’t be saved yet, so contributions can’t be reported.');
    expect(page.querySelector('app-report-form input[type="file"]')).toBeNull();
    expect(button('Submit contribution')).toBeUndefined();
    button('Close')!.click();
    fixture.detectChanges();
    expect(page.querySelector('app-report-form')).toBeNull();
  });

  it('shows the "can’t be sent yet" state when the server says attachments can’t be saved', async () => {
    const { open, api, button, fixture, page } = await render([openFund]);
    open('School supplies');
    button('Report contribution')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const amount = page.querySelector<HTMLInputElement>('input[name="amount"]')!;
    amount.value = '150';
    amount.dispatchEvent(new Event('input'));
    const picker = page.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'image.jpg', { type: 'image/jpeg' });
    Object.defineProperty(picker, 'files', { value: [file], configurable: true });
    picker.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.textContent).toContain('image.jpg');
    });

    api.reportContribution.mockRejectedValueOnce(new HttpErrorResponse({
      status: 503, error: { title: 'Attachments can\'t be saved yet. Try again later.', reason: 'storage-off' },
    }));
    page.querySelector('app-report-form form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.querySelector('app-report-form [role="status"]')?.textContent).toContain('Attachments can’t be saved yet');
    });
    expect(page.textContent).not.toContain('couldn’t reach Parenthesis');
  });

  describe('overview cards (#721)', () => {
    it('groups records into cards, marks a proposal as not agreed, and returns focus to the card', async () => {
      const record: SupportRecord = {
        id: 'support-1', title: 'November 2026', currency: 'USD', youPay: true, referenceMinor: 50000,
        createdAt: '2026-11-07T12:00:00Z', createdByYou: true, entries: [],
        totals: { acknowledgedMinor: 25000, pendingMinor: 0, disputedMinor: 0 },
      };
      const { button, fixture, open, page } = await render([fund, { ...openFund, id: 'open-fund', title: 'Soccer season' }], [record]);
      expect(Array.from(page.querySelectorAll('.group__title'), h => h.textContent!.trim())).toEqual(['Shared Funds', 'Child Support']);
      expect(page.querySelector('article')).toBeNull();

      const cards = Array.from(page.querySelectorAll<HTMLButtonElement>('.record-card'));
      expect(cards.map(card => card.querySelector('.record-card__title')!.textContent)).toEqual(['School supplies', 'Soccer season', 'November 2026']);
      // The co-parent's proposal: dashed, no progress, nothing owed, and it's what needs this parent.
      expect(cards[0].classList).toContain('pending');
      expect(cards[0].querySelector('.bar')).toBeNull();
      expect(cards[0].textContent).toContain('Proposed target $300.00');
      expect(cards[0].textContent).toContain('Nothing is owed until you both agree.');
      expect(cards[0].querySelector('.cta')!.textContent!.trim()).toBe('Review proposal');
      expect(page.querySelector('.needs h2')!.textContent).toBe('1 thing needs your response');
      // Agreed fund and support: acknowledged amount against the target, with a bar.
      expect(cards[1].textContent!.replace(/\s+/g, ' ')).toContain('$160.00 acknowledged of $300.00');
      expect(parseFloat(cards[1].querySelector<HTMLElement>('.bar span')!.style.width)).toBeCloseTo(53.33, 1);
      expect(cards[2].textContent!.replace(/\s+/g, ' ')).toContain('$250.00 acknowledged of $500.00');
      expect(cards[2].querySelector('.cta')!.textContent!.trim()).toBe('Open record');

      expect(page.querySelector('.records')!.classList).not.toContain('has-record');
      open('Soccer season');
      expect(page.querySelector('.record-card')).toBeNull();
      expect(page.querySelector('.ledger h2')!.textContent).toBe('Soccer season');
      // On a phone the record page drops the overview hero and report (Figma 2060:1761); the styles key off this.
      expect(page.querySelector('.records')!.classList).toContain('has-record');
      button('All shared records')!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement?.textContent).toContain('Soccer season');
    });

    it('says when there are no shared records yet', async () => {
      const { page } = await render();
      expect(page.querySelector('.empty__title')!.textContent).toBe('No shared records yet.');
      expect(page.querySelector('.record-card, .needs')).toBeNull();
    });
  });
});
