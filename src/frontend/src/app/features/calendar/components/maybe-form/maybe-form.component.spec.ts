import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { CalendarItem } from '../../calendar-items';
import { statusText, statusWord } from '../item-text/item-text.component';
import { MaybeForm, MaybeSubmission, deadlineIssue } from './maybe-form.component';

// Synthetic family only (#757). The family is in Chicago; times are its wall-clock times.
const ZONE = 'America/Chicago';

describe('Maybe deadline rule (#757)', () => {
  it('needs a deadline after now and before the event starts', () => {
    expect(deadlineIssue(null, '2026-11-19T09:00', '2026-11-21T17:00')).toBe('required');
    expect(deadlineIssue('2026-11-19T08:59', '2026-11-19T09:00', '2026-11-21T17:00')).toBe('range');
    expect(deadlineIssue('2026-11-19T09:00', '2026-11-19T09:00', '2026-11-21T17:00')).toBe('range');
    expect(deadlineIssue('2026-11-21T17:00', '2026-11-19T09:00', '2026-11-21T17:00')).toBe('range');
    expect(deadlineIssue('2026-11-19T17:00', '2026-11-19T09:00', '2026-11-21T17:00')).toBeNull();
  });
});

describe('MaybeForm (#757)', () => {
  // Far ahead of the real clock: the event starts in about three weeks.
  const start = new Date(Date.now() + 21 * 86_400_000);
  start.setUTCMinutes(0, 0, 0);

  function render() {
    
    const fixture = TestBed.createComponent(MaybeForm);
    fixture.componentRef.setInput('limit', start.toISOString());
    fixture.componentRef.setInput('timeZone', ZONE);
    const sent: MaybeSubmission[] = [];
    fixture.componentInstance.submitted.subscribe((s) => sent.push(s));
    fixture.detectChanges();
    const form = (fixture.componentInstance as unknown as { form: FormGroup }).form;
    const page = fixture.nativeElement as HTMLElement;
    const submit = () => {
      page.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      fixture.detectChanges();
    };
    return { fixture, form, page, sent, submit };
  }

  const localDay = (date: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

  it('requires a reason and a deadline, and says so without sending anything', () => {
    const { page, sent, submit } = render();
    submit();

    expect(sent).toEqual([]);
    expect(page.textContent).toContain('Say why you can’t answer yet.');
    expect(page.querySelector('#maybe-reason-error')!.textContent).toContain('Say why you can’t answer yet.');
    expect(page.querySelector('textarea')!.getAttribute('aria-describedby')).toContain('maybe-reason-error');
    expect(page.querySelector('textarea')!.getAttribute('aria-invalid')).toBe('true');
    expect([...page.querySelectorAll('[role="alert"]')].map((a) => a.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('Choose the date and time you’ll decide by.')]),
    );
  });

  it('refuses a reason of only spaces and a deadline at or after the start', () => {
    const { form, page, sent, submit } = render();
    form.setValue({ reason: '   ', date: localDay(start), time: '23:59' });
    submit();

    expect(sent).toEqual([]);
    expect(page.textContent).toContain('Say why you can’t answer yet.');
    expect([...page.querySelectorAll('[role="alert"]')].map((a) => a.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('Choose a time after now and before the event starts.')]),
    );
  });

  it('sends the trimmed reason and the deadline as an instant in the family’s time zone', () => {
    const { form, page, sent, submit } = render();
    const day = new Date(Date.now() + 7 * 86_400_000);
    form.setValue({ reason: '  I may be working.  ', date: localDay(day), time: '17:00' });
    submit();

    expect(sent).toHaveLength(1);
    expect(sent[0].reason).toBe('I may be working.');
    expect(new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(sent[0].deadline))).toBe('17:00');
    expect(page.textContent).toContain('We’ll remind you 24 hours before your deadline.');
  });

  it('says there’s no reminder when the deadline is less than a day away', () => {
    const { form, page, fixture } = render();
    const soon = new Date(Date.now() + 3 * 3_600_000);
    const time = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(soon);
    form.setValue({ reason: 'Checking with work', date: localDay(soon), time });
    fixture.detectChanges();

    expect(page.textContent).toContain('Your deadline is less than 24 hours away, so there’s no reminder.');
  });

  it('labels its fields and ties the reason to the explanation', () => {
    const { page } = render();
    const reason = page.querySelector('textarea')!;
    expect(reason.required).toBe(true);
    expect(reason.getAttribute('aria-describedby')).toContain('maybe-explain');
    expect(page.querySelector('legend')!.textContent).toContain('I’ll decide by');
    expect(page.querySelector('input[type="time"]')!.id).toBe('maybe-time');
  });
});

describe('Maybe and Expired in words (#757)', () => {
  const item = (over: Partial<CalendarItem>): CalendarItem =>
    ({
      id: 'dinner',
      title: 'Saturday dinner',
      kind: 'family',
      category: 'Joint',
      categoryLabel: 'Family event',
      status: 'pending',
      pendingChange: 'None',
      ...over,
    }) as CalendarItem;

  it('reads a Maybe as still waiting, with its deadline, and an expired one as not confirmed', () => {
    const maybe = item({ maybe: { reason: 'Work', deadline: '2026-11-19T17:00' } });
    expect(statusText(maybe)).toBe('Maybe — decision due Thu, Nov 19, 5:00 PM');
    expect(statusWord(maybe)).toBe('Maybe');
    expect(statusText(maybe, 'es-419')).toContain('Tal vez — decisión antes del');
    expect(statusText(item({ status: 'change-pending', pendingChange: 'Modify', maybe: { reason: 'Travel', deadline: '2026-11-19T17:00' } }))).toBe(
      'Change pending · Maybe',
    );

    const expired = item({ status: 'declined', expired: true });
    expect(statusText(expired)).toBe('Expired — not confirmed');
    expect(statusWord(expired)).toBe('Expired');
    expect(statusText(expired, 'es-419')).toBe('Vencido — no confirmado');
    // A parent's Decline still reads as declined.
    expect(statusText(item({ status: 'declined' }))).toBe('Declined');
    expect(statusText(item({}))).toBe('Pending approval');
  });
});
