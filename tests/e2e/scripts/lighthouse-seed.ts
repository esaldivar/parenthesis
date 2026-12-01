import { appendFile } from 'node:fs/promises';
import { test } from '@playwright/test';
import { PASSWORD } from '../support/data';
import { soloParent } from '../support/family';

test('seed the isolated Lighthouse account', async () => {
  const envFile = process.env['GITHUB_ENV'];
  if (!envFile || process.env['LIGHTHOUSE_MODE'] !== 'candidate' || process.env['E2E_BASE_URL']) {
    throw new Error('Run this fixture only against the isolated GitHub Actions candidate');
  }
  const { dad } = await soloParent('Lighthouse Audit Parent');
  try {
    await appendFile(envFile, `LIGHTHOUSE_EMAIL=${dad.email}\nLIGHTHOUSE_PASSWORD=${PASSWORD}\n`);
  } finally {
    await dad.dispose();
  }
});
