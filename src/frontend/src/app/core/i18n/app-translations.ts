import { essentialsTranslations } from './essentials-translations';
import { featureTranslations } from './feature-translations';
import { googleTranslations } from './google-translations';
import { walkthroughTranslations } from './walkthrough-translations';
import { offlineTranslations } from './offline-translations';

/**
 * The feature catalogs, in their own lazy chunk (#763). Signed-out Sign in, Privacy and the landing page don't
 * download them; every other route loads them alongside its code. Text those public pages need is in
 * public-translations.ts, and a key must live in exactly one catalog.
 */
export const appTranslations = {
  ...featureTranslations,
  ...essentialsTranslations,
  ...googleTranslations,
  ...walkthroughTranslations,
  ...offlineTranslations,
} as const;

export type AppTranslations = typeof appTranslations;
