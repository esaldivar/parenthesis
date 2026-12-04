import type { TranslationKey } from '../i18n/translations';

/**
 * The website walkthrough's content (#817), kept free of Angular and the DOM so the future iOS and Android apps can use
 * the same stops, order and copy: each platform maps a stop's `target` to its own navigation item and renders the
 * spotlight its own way. Completion is shared through the parent's account (`walkthrough` on /api/me, set with
 * PUT /api/me/walkthrough), so a parent who finished or skipped it on one platform isn't shown it on another.
 */
export type WalkthroughTarget = 'calendar' | 'messages' | 'records' | 'essentials' | 'memories';

export interface WalkthroughStop {
  /** The destination it spotlights; the web app marks it with `data-tour="<target>"`. */
  readonly target: WalkthroughTarget;
  readonly title: TranslationKey;
  /** One short sentence; Calendar also has its three examples. */
  readonly body: TranslationKey;
  readonly examples?: readonly TranslationKey[];
}

/** In this order (#817): Calendar first, with one example each for events, reminders and tasks. */
export const WALKTHROUGH_STOPS: readonly WalkthroughStop[] = [
  {
    target: 'calendar',
    title: 'walkthrough.calendar.title',
    body: 'walkthrough.calendar.body',
    examples: ['walkthrough.calendar.event', 'walkthrough.calendar.reminder', 'walkthrough.calendar.task'],
  },
  { target: 'messages', title: 'walkthrough.messages.title', body: 'walkthrough.messages.body' },
  { target: 'records', title: 'walkthrough.records.title', body: 'walkthrough.records.body' },
  { target: 'essentials', title: 'walkthrough.essentials.title', body: 'walkthrough.essentials.body' },
  { target: 'memories', title: 'walkthrough.memories.title', body: 'walkthrough.memories.body' },
];

/** The stops a parent can see: one whose feature isn't available to them is left out, so the tour carries on. */
export function availableStops(isAvailable: (target: WalkthroughTarget) => boolean): readonly WalkthroughStop[] {
  return WALKTHROUGH_STOPS.filter((stop) => isAvailable(stop.target));
}
