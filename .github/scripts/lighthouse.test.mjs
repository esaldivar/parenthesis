import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { baselineDeltas, summarize } from './lighthouse-audit.mjs';
import { message } from './lighthouse-discord.mjs';

const path = '/sign-in';
const target = 'https://dev.parenthesisfamily.com' + path;
const samples = [0.8, 0.9, 0.7].map(score => ({
  finalDisplayedUrl: target,
  lighthouseVersion: '13.6.0',
  environment: { hostUserAgent: 'HeadlessChrome/150.0.0.0' },
  categories: Object.fromEntries(['performance', 'accessibility', 'best-practices', 'seo']
    .map(key => [key, { score }])),
  audits: {
    'http-status-code': { score: 1 },
    'largest-contentful-paint': { numericValue: score * 1_000 },
    'resource-summary': { details: { items: [{ resourceType: 'script', transferSize: 9402 }] } },
    'image-delivery-insight': { metricSavings: { LCP: 200 }, details: { url: 'PRIVATE_VALUE' } },
    'color-contrast': { score: 0 },
    'screenshot-thumbnails': { details: { data: 'PRIVATE_VALUE' } },
  },
}));
const result = { path, profile: 'mobile', ...summarize(samples, target) };
const baseline = { environment: 'synthetic notification test', platform: 'fixture', cases: [result] };

if (process.argv.includes('--write-report')) {
  await mkdir('lighthouse-sanitized', { recursive: true });
  await writeFile('lighthouse-sanitized/audit.json', JSON.stringify(baseline, null, 2) + '\n');
} else {
  test('reports three-run distributions and discards page details', () => {
    assert.deepEqual(result.scores.performance, { min: 0.7, median: 0.8, max: 0.9 });
    assert.equal(result.measurements['script-transfer-bytes'].median, 9402);
    assert.equal(result.measurements['image-transfer-bytes'], null);
    assert.deepEqual(result.findings, [{ id: 'image-delivery-insight', estimatedMs: 200 }]);
    assert.deepEqual(result.qualityChecks, ['color-contrast']);
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE_VALUE/);
  });

  test('rejects incomplete samples, error responses and redirected routes', () => {
    assert.throws(() => summarize(samples.slice(1), target), /three runs/);
    assert.throws(() => summarize(samples, target + '?unexpected'), /expected route/);
    const failed = structuredClone(samples);
    failed[0].audits['http-status-code'].score = 0;
    assert.throws(() => summarize(failed, target), /expected route/);
  });

  test('compares route, profile, environment, platform and browser/tool versions', () => {
    assert.equal(baselineDeltas(baseline, baseline, result).performance, 0);
    assert.equal(baselineDeltas(baseline, baseline, { ...result, profile: 'desktop' }), null);
    assert.equal(baselineDeltas(baseline, baseline, { ...result, chrome: '149.0' }), null);
    assert.equal(baselineDeltas(baseline, { ...baseline, platform: 'other' }, result), null);
  });

  test('Discord scores and audit errors are distinct and mentions are disabled', () => {
    const payload = message({ ...baseline, cases: [result, { path, profile: 'desktop', error: true }] }, {
      outcome: 'failure', runUrl: 'https://example.com/run', artifacts: 'https://example.com/artifact',
    });
    assert.match(payload.content, /mobile \/sign-in: 80\/80\/80\/80/);
    assert.match(payload.content, /desktop \/sign-in: audit execution failed/);
    assert.match(payload.content, /Sanitized report: <https:\/\/example.com\/artifact>/);
    assert.deepEqual(payload.allowed_mentions, { parse: [] });
    assert.match(message(null, { mode: 'Development', outcome: 'failure' }).content, /failed or interrupted/);
  });

  test('posts the synthetic report and treats webhook rejection as a delivery failure', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'parenthesis-lh-test-'));
    const output = join(cwd, 'lighthouse-sanitized');
    let payload;
    const server = createServer(async (request, response) => {
      let body = '';
      for await (const chunk of request) body += chunk;
      payload = JSON.parse(body);
      response.writeHead(request.url === '/ok?wait=true' ? 200 : 503).end();
    });
    try {
      await mkdir(output);
      await writeFile(join(output, 'audit.json'), JSON.stringify(baseline));
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      for (const [route, expected] of [['ok', 0], ['rejected', 1]]) {
        const result = spawn(process.execPath, [fileURLToPath(new URL('./lighthouse-discord.mjs', import.meta.url))], {
          cwd, stdio: 'ignore',
          env: { ...process.env, AUDIT_OUTCOME: 'true',
            DISCORD_WEBHOOK_URL: 'http://127.0.0.1:' + server.address().port + '/' + route },
        });
        const [status] = await once(result, 'exit');
        assert.equal(status, expected);
        assert.match(payload.content, /synthetic notification test/);
        assert.deepEqual(payload.allowed_mentions, { parse: [] });
      }
    } finally {
      server.close();
      await rm(cwd, { recursive: true, force: true });
    }
  });
}
