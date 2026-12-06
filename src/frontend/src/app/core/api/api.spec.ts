import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Api, REPORT_UPLOAD_TIMEOUT_MS } from './api';

describe('Api (Milestone 2 endpoints)', () => {
  let api: Api;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(Api);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  interface Case {
    readonly name: string;
    readonly call: (a: Api) => Promise<unknown>;
    readonly method: string;
    readonly url: string;
    readonly body?: unknown;
  }

  const cases: Case[] = [
    {
      name: 'invite',
      call: (a) => a.invite('f1', 'mom@example.test'),
      method: 'POST',
      url: '/api/families/f1/invitations',
      body: { email: 'mom@example.test' },
    },
    {
      name: 'accept',
      call: (a) => a.acceptInvitation('t0k3n'),
      method: 'POST',
      url: '/api/invitations/accept',
      body: { token: 't0k3n', confirmSeparateFamily: false },
    },
    { name: 'revoke', call: (a) => a.revokeInvitation('f1', 'i1'), method: 'DELETE', url: '/api/families/f1/invitations/i1' },
    {
      name: 'add child',
      call: (a) => a.addChild('f1', 'Kai'),
      method: 'POST',
      url: '/api/families/f1/children',
      body: { firstName: 'Kai' },
    },
    { name: 'approvals', call: (a) => a.approvals('f1'), method: 'GET', url: '/api/families/f1/approvals' },
    { name: 'approve', call: (a) => a.approve('f1', 'r1'), method: 'POST', url: '/api/families/f1/approvals/r1/approve' },
    { name: 'reject', call: (a) => a.reject('f1', 'r1'), method: 'POST', url: '/api/families/f1/approvals/r1/reject' },
    {
      name: 'set PIN',
      call: (a) => a.setChildPin('f1', 'c1', '2580'),
      method: 'PUT',
      url: '/api/families/f1/children/c1/pin',
      body: { pin: '2580' },
    },
    {
      name: 'pairing code',
      call: (a) => a.pairingCode('f1', 'c1'),
      method: 'POST',
      url: '/api/families/f1/children/c1/pairing-code',
    },
    {
      name: 'set up shared device',
      call: (a) => a.setUpSharedDevice('f1', 'Kitchen iPad', '583920'),
      method: 'POST',
      url: '/api/families/f1/devices/household',
      body: { name: 'Kitchen iPad', pin: '583920' },
    },
    { name: 'parent PIN status', call: (a) => a.parentPinStatus('f1'), method: 'GET', url: '/api/families/f1/parent-pin' },
    {
      name: 'set parent PIN',
      call: (a) => a.setParentPin('f1', 'secret password', '583920'),
      method: 'PUT',
      url: '/api/families/f1/parent-pin',
      body: { currentPassword: 'secret password', pin: '583920' },
    },
    {
      name: 'parent PIN sign-in',
      call: (a) => a.parentPinSignIn('m1', '583920'),
      method: 'POST',
      url: '/api/device/parent-session',
      body: { membershipId: 'm1', pin: '583920' },
    },
    { name: 'switch profile', call: (a) => a.switchProfile(), method: 'POST', url: '/api/device/switch' },
    { name: 'remove device', call: (a) => a.removeDevice('f1', 'd1'), method: 'DELETE', url: '/api/families/f1/devices/d1' },
    { name: 'profiles', call: (a) => a.deviceProfiles(), method: 'GET', url: '/api/device/profiles' },
    {
      name: 'child sign-in',
      call: (a) => a.childSignIn('c1', '2580'),
      method: 'POST',
      url: '/api/device/child-session',
      body: { childId: 'c1', pin: '2580' },
    },
    {
      name: 'pair',
      call: (a) => a.pairDevice('K7QM-3RXA', 'Tablet'),
      method: 'POST',
      url: '/api/device/pair',
      body: { code: 'K7QM-3RXA', deviceName: 'Tablet' },
    },
    { name: 'child session', call: (a) => a.childSession(), method: 'GET', url: '/api/session/child' },
    {
      name: 'create event',
      call: (a) => a.createEvent('f1', { category: 'Activity', title: 'Soccer', startsAt: 's', endsAt: 'e' }),
      method: 'POST',
      url: '/api/families/f1/calendar/events',
      body: { category: 'Activity', title: 'Soccer', startsAt: 's', endsAt: 'e' },
    },
    {
      name: 'swap',
      call: (a) => a.updateEvent('f1', 'e1', { caregiverMembershipId: 'm2' }),
      method: 'PATCH',
      url: '/api/families/f1/calendar/events/e1',
      body: { caregiverMembershipId: 'm2' },
    },
    { name: 'cancel event', call: (a) => a.cancelEvent('f1', 'e1'), method: 'DELETE', url: '/api/families/f1/calendar/events/e1' },
    // Notifications (#178) and Shared Records attachment storage (#477).
    { name: 'notifications', call: (a) => a.notifications('f1', 20), method: 'GET', url: '/api/families/f1/notifications?offset=20' },
    { name: 'notifications unseen', call: (a) => a.notificationsUnseen('f1'), method: 'GET', url: '/api/families/f1/notifications/unseen' },
    {
      name: 'mark notifications seen',
      call: (a) => a.markNotificationsSeen('f1', ['n1', 'n2']),
      method: 'POST',
      url: '/api/families/f1/notifications/seen',
      body: { ids: ['n1', 'n2'] },
    },
    {
      name: 'attachment storage',
      call: (a) => a.sharedRecordsAttachmentStorage('f1'),
      method: 'GET',
      url: '/api/families/f1/shared-records/attachment-storage',
    },
  ];

  for (const c of cases) {
    it(`${c.name}: ${c.method} ${c.url}`, async () => {
      const pending = c.call(api);
      const request = http.expectOne(c.url);

      expect(request.request.method).toBe(c.method);
      if (c.body !== undefined) {
        expect(request.request.body).toEqual(c.body);
      }
      request.flush(null);
      await pending;
    });
  }
});

describe('Api report uploads (#847)', () => {
  let api: Api;
  let http: HttpTestingController;
  const url = '/api/families/f1/shared-funds/fund1/contributions';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(Api);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  const draft = () => ({
    amountMinor: 20000, paidOn: '2026-12-06', paidTo: 'CoParent' as const, requestId: 'r1',
    file: new File([new Uint8Array([0xff, 0xd8, 0xff, 1])], 'IMG_5695.jpeg', { type: 'image/jpeg' }),
  });
  const pending = () => http.match((r) => r.url === url);

  it('sends the photo as plain bytes, not as a file, which iPhone Safari has sent empty or not at all', async () => {
    const sent = api.reportContribution('f1', 'fund1', draft());
    let request = pending()[0];
    await vi.waitFor(() => { request ??= pending()[0]; expect(request).toBeDefined(); });
    expect(request.request.body).toBeInstanceOf(ArrayBuffer);
    expect([...new Uint8Array(request.request.body as ArrayBuffer)]).toEqual([0xff, 0xd8, 0xff, 1]);
    expect(request.request.headers.get('Content-Type')).toBe('image/jpeg');
    expect(request.request.params.get('requestId')).toBe('r1');
    request.flush({ id: 'e1' });
    expect(await sent).toEqual({ id: 'e1' });
  });

  it('stops after two minutes with a connection problem instead of sending forever', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const sent = api.reportContribution('f1', 'fund1', draft());
    const failure = sent.catch((error: unknown) => error);
    let request = pending()[0];
    for (let i = 0; i < 50 && !request; i++) { await Promise.resolve(); request = pending()[0]; }
    expect(request).toBeDefined();
    await vi.advanceTimersByTimeAsync(REPORT_UPLOAD_TIMEOUT_MS);
    expect(request.cancelled).toBe(true);
    expect(await failure).toEqual(expect.objectContaining({ status: 0 }));
  });
});
