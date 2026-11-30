import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { ghBinary } from './tool-binary.mjs';

const development = 'https://dev.parenthesisfamily.com';

try {
  const file = 'lighthouse-sanitized/audit.json';
  const report = JSON.parse(await readFile(file, 'utf8'));
  const repo = process.env.GITHUB_REPOSITORY;
  const api = path => JSON.parse(execFileSync(ghBinary(), ['api', 'repos/' + repo + '/' + path], {
    encoding: 'utf8', timeout: 15_000, stdio: ['ignore', 'pipe', 'ignore'],
  }));
  const [deployment] = api('deployments?environment=development&per_page=1');
  const [status] = api(`deployments/${deployment.id}/statuses?per_page=1`);
  const runId = /^https:\/\/github\.com\/[^/]+\/[^/]+\/actions\/runs\/(\d+)(?:\/|$)/
    .exec(status.log_url)?.[1];
  if (status.state !== 'success' || status.environment_url !== development ||
      !runId || Date.parse(status.created_at) > Date.parse(report.collectedAt)) {
    throw new Error('No stable Development deployment during the audit');
  }

  const run = api('actions/runs/' + runId);
  if (deployment.ref !== 'develop' || run.event !== 'push' || run.conclusion !== 'success' ||
      run.path !== '.github/workflows/deploy.yml' || run.head_sha !== deployment.sha ||
      !/^[a-f0-9]{40}$/.test(run.head_sha)) {
    throw new Error('Deployment did not identify a successful source build');
  }
  report.revision = run.head_sha;
  report.deploymentRun = 'https://github.com/' + repo + '/actions/runs/' + runId;
  await writeFile(file, JSON.stringify(report, null, 2) + '\n');
} catch {
  console.warn('::warning::Could not attribute the audit to a stable Development deployment');
}
