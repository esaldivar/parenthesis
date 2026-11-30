import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { npxBinary } from './tool-binary.mjs';

const categories = ['performance', 'accessibility', 'best-practices', 'seo'];
const metrics = ['largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'total-byte-weight'];
const qualityChecks = ['button-name', 'color-contrast', 'label', 'image-alt',
  'document-title', 'meta-description', 'is-crawlable', 'errors-in-console'];
const opportunities = ['render-blocking-insight', 'image-delivery-insight', 'unused-javascript',
  'unused-css-rules', 'network-dependency-tree-insight'];

export function summarize(reports, target) {
  if (reports.length !== 3) throw new Error('Expected three runs');
  const samples = reports.map(report => {
    if (report.runtimeError || report.finalDisplayedUrl !== target ||
        report.audits?.['http-status-code']?.score !== 1) {
      throw new Error('Audit did not reach the expected route successfully');
    }
    const scores = Object.fromEntries(categories.map(key => [key, report.categories?.[key]?.score]));
    if (Object.values(scores).some(score => !Number.isFinite(score) || score < 0 || score > 1)) {
      throw new Error('Missing category scores');
    }
    const transfers = report.audits['resource-summary']?.details?.items ?? [];
    const measurements = Object.fromEntries(metrics
      .map(key => [key, report.audits[key]?.numericValue ?? null]));
    for (const type of ['script', 'image']) {
      measurements[type + '-transfer-bytes'] = transfers.find(item => item.resourceType === type)?.transferSize ?? null;
    }
    return { scores, measurements };
  });
  const stats = values => {
    if (!values.every(Number.isFinite)) return null;
    const [min, median, max] = values.toSorted((a, b) => a - b);
    return { min, median, max };
  };
  const findings = opportunities.map(id => ({
    id,
    estimatedMs: stats(reports.map(report => report.audits[id]?.metricSavings?.LCP ??
      report.audits[id]?.details?.overallSavingsMs ?? 0))?.median ?? 0,
  })).filter(finding => finding.estimatedMs > 0)
    .sort((a, b) => b.estimatedMs - a.estimatedMs).slice(0, 3);

  return {
    lighthouse: /^\d+\.\d+\.\d+$/.test(reports[0].lighthouseVersion) ? reports[0].lighthouseVersion : null,
    chrome: /(?:HeadlessChrome|Chrome)\/([\d.]+)/.exec(reports[0].environment?.hostUserAgent ?? '')?.[1] ?? null,
    scores: Object.fromEntries(categories.map(key => [key, stats(samples.map(sample => sample.scores[key]))])),
    measurements: Object.fromEntries(Object.keys(samples[0].measurements)
      .map(key => [key, stats(samples.map(sample => sample.measurements[key]))])),
    findings,
    qualityChecks: qualityChecks.filter(id => reports.filter(report => report.audits[id]?.score === 0).length >= 2),
  };
}

export function baselineDeltas(baseline, current, result) {
  if (baseline?.environment !== current.environment || baseline?.platform !== current.platform) return null;
  const previous = baseline.cases?.find(item => item.path === result.path && item.profile === result.profile);
  if (!previous?.scores || !result.chrome || !result.lighthouse ||
      previous.chrome !== result.chrome || previous.lighthouse !== result.lighthouse) return null;
  return Object.fromEntries(categories.map(key => [
    key, Math.round(result.scores[key].median * 100) - Math.round(previous.scores[key].median * 100),
  ]));
}

async function run() {
  const candidate = process.env.LIGHTHOUSE_MODE === 'candidate';
  const environment = candidate ? 'release candidate' : 'development';
  const origin = candidate ? 'https://localhost:8443' : 'https://dev.parenthesisfamily.com';
  const revision = process.env.LIGHTHOUSE_REVISION ?? '';
  const auth = Boolean(process.env.LIGHTHOUSE_EMAIL && process.env.LIGHTHOUSE_PASSWORD);
  const report = {
    environment,
    revision: /^[a-f0-9]{40}$/.test(revision) ? revision : null,
    platform: process.env.RUNNER_OS === 'Linux' && process.env.GITHUB_ACTIONS === 'true'
      ? 'GitHub Ubuntu 24.04' : process.platform + '-' + process.arch,
    collectedAt: new Date().toISOString(),
    authentication: auth ? 'synthetic fixture' : 'fixture unavailable',
    cases: [],
  };
  const output = join(process.cwd(), 'lighthouse-sanitized');
  await mkdir(output, { recursive: true });
  const baselinePath = new URL('../../docs/runbooks/lighthouse-baseline.json', import.meta.url);
  const baseline = await readFile(baselinePath, 'utf8')
    .then(JSON.parse, error => { if (error.code !== 'ENOENT') throw error; });
  if (candidate && (!report.revision || !auth)) throw new Error('Candidate revision or fixture missing');
  if (!auth) console.warn('Synthetic fixture unavailable; auditing signed-out pages only');

  for (const profile of ['mobile', 'desktop']) {
    for (const path of ['/sign-in', '/privacy', ...(auth ? ['/calendar'] : [])]) {
      const work = await mkdtemp(join(tmpdir(), 'parenthesis-lh-'));
      const target = origin + path;

      try {
        await copyFile(new URL('./lighthouse.config.cjs', import.meta.url), join(work, 'lighthouse.config.cjs'));
        const authenticated = path === '/calendar';
        const env = { ...process.env, LIGHTHOUSE_CASE: JSON.stringify({ target, profile, authenticated }) };
        if (authenticated) {
          await copyFile(new URL('./lighthouse-login.cjs', import.meta.url), join(work, 'lighthouse-login.cjs'));
        } else {
          delete env.LIGHTHOUSE_EMAIL;
          delete env.LIGHTHOUSE_PASSWORD;
        }
        // The CLI can print raw URLs and crash diagnostics. Keep it out of shared logs.
        const attempt = spawnSync(npxBinary(), ['--yes', '--ignore-scripts', '--package=@lhci/cli@0.16.1',
          ...(authenticated ? ['--package=puppeteer-core@24.43.1'] : []), '--', 'lhci', 'collect', '--config=lighthouse.config.cjs'], {
          cwd: work, env, stdio: 'ignore', timeout: 240_000, shell: process.platform === 'win32',
        });
        if (attempt.status !== 0) throw new Error('Lighthouse collection failed');
        const raw = join(work, '.lighthouseci');
        const names = (await readdir(raw)).filter(name => /^lhr-.*\.json$/.test(name));
        const reports = await Promise.all(names.map(async name => JSON.parse(await readFile(join(raw, name), 'utf8'))));
        const result = { path, profile, ...summarize(reports, target) };
        result.deltas = baselineDeltas(baseline, report, result);
        report.cases.push(result);
        console.log(`${profile} ${path}: captured three runs`);
      } catch {
        report.cases.push({ path, profile, error: 'collection or route validation failed' });
        console.error(`${profile} ${path}: collection or route validation failed`);
      } finally {
        await rm(work, { recursive: true, force: true });
      }
    }
  }

  await writeFile(join(output, 'audit.json'), JSON.stringify(report, null, 2) + '\n');
  if (report.cases.some(item => item.error)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run();
