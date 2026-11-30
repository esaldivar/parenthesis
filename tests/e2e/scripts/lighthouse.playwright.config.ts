import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: 'lighthouse-seed.ts',
  retries: 0,
  reporter: 'dot',
});
