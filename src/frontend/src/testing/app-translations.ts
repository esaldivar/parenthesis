import { beforeEach } from 'vitest';
import { loadAppTranslations } from '../app/core/i18n/translations';

// Components rendered without their route still need the lazily loaded feature catalogs (#763).
// public-text.spec.ts unloads them on purpose and checks public pages render without them.
beforeEach(async () => {
  await loadAppTranslations();
});
