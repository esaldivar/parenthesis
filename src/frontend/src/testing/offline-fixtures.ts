import { OfflineSchedule } from '../app/core/offline/offline-schedule';
import { CHILDREN, MEMBERS, event } from './calendar-fixtures';

/** A saved offline schedule (#815). Synthetic family only: Sam's parenting time on Tuesday, October 20, 2026. */
export function savedSchedule(over: Partial<OfflineSchedule> = {}): OfflineSchedule {
  return {
    version: 1,
    accountId: 'user-1',
    familyId: 'family-1',
    familyName: 'Rivera Family',
    timeZone: 'America/Chicago',
    syncedAt: '2026-10-19T14:05:00Z',
    from: '2026-10-19',
    to: '2026-11-16',
    events: [event({ id: 'sam-week', title: 'Parenting time', category: 'ParentingTime', caregiverMembershipId: 'm-sam', ownerMembershipId: 'm-sam' })],
    members: MEMBERS,
    children: CHILDREN.map((c) => ({ id: c.id, firstName: c.firstName })),
    ...over,
  };
}

