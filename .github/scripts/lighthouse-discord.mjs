import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function message(report, { mode, runUrl, artifacts, outcome }) {
  const lines = [
    `**Lighthouse audit · ${report?.environment ?? mode}**`,
    `Execution: ${outcome === 'success' ? 'completed' : 'failed or interrupted'} · revision: ${report?.revision ?? 'unverified'}`,
    `Authenticated coverage: ${report?.authentication ?? 'unavailable'}`,
  ];
  for (const item of report?.cases ?? []) {
    const label = `${item.profile} ${item.path}`;
    if (item.error) {
      lines.push(`• ${label}: audit execution failed`);
      continue;
    }
    const scores = Object.entries(item.scores).map(([key, sample]) => {
      const delta = item.deltas?.[key];
      const change = delta == null ? '' : ` (${delta >= 0 ? '+' : ''}${delta})`;
      return Math.round(sample.median * 100) + change;
    });
    lines.push(`• ${label}: ${scores.join('/')}${item.deltas ? '' : ' · no comparable baseline'}`);
  }
  lines.push('Scores: performance / accessibility / best practices / SEO. Changes are informational.');
  const findings = (report?.cases ?? []).flatMap(item => item.findings ?? [])
    .sort((a, b) => b.estimatedMs - a.estimatedMs);
  const top = [...new Map(findings.toReversed().map(item => [item.id, item])).values()]
    .sort((a, b) => b.estimatedMs - a.estimatedMs).slice(0, 3);
  if (top.length) lines.push('Performance: ' + top.map(item => item.id).join(', '));
  const qualityChecks = [...new Set((report?.cases ?? []).flatMap(item => item.qualityChecks ?? []))];
  if (qualityChecks.length) lines.push('Quality checks to review: ' + qualityChecks.slice(0, 3).join(', '));
  if (runUrl) lines.push(`<${runUrl}>`);
  if (artifacts) lines.push(`Sanitized report: <${artifacts}>`);
  return { content: lines.join('\n'), allowed_mentions: { parse: [] } };
}

async function send() {
  const webhook = process.env.DISCORD_WEBHOOK_URL;
  if (!webhook) throw new Error('DISCORD_WEBHOOK_URL is missing');
  const endpoint = new URL(webhook);
  endpoint.searchParams.set('wait', 'true');
  const report = await readFile('lighthouse-sanitized/audit.json', 'utf8')
    .then(JSON.parse, error => { if (error.code !== 'ENOENT') throw error; });
  const outcome = process.env.AUDIT_OUTCOME === 'true' ? 'success' : 'failure';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(message(report, {
      outcome,
      mode: process.env.LIGHTHOUSE_MODE === 'candidate' ? 'release candidate' : 'development',
      runUrl: process.env.AUDIT_RUN_URL,
      artifacts: process.env.AUDIT_ARTIFACT_URL,
    })),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('Discord rejected the audit notification');
  console.log('Discord accepted the Lighthouse notification');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await send();
  } catch (error) {
    console.error(error.message === 'DISCORD_WEBHOOK_URL is missing' ? error.message : 'Discord delivery failed');
    process.exitCode = 1;
  }
}
