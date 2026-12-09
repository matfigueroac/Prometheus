import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const production = 'https://prometheus.ndapp.workers.dev';
const versionHeader = 'X-Prometheus-Version';
const versionPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const checks = [
  { path: '/', marker: 'id="search-input"' },
  { path: '/search.html?q=mars+water', marker: 'id="search-results"' },
  { path: '/assets/search-engine.js', marker: 'const ArchiveSearch' },
  { path: '/ancient-water-on-mars-and-climate-loss.html', marker: 'data-view="dossier"' },
];

function wrangler(args, { capture = false, env = {} } = {}) {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, 'exec', '--offline', '--', 'wrangler', ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
    timeout: 120_000,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`wrangler ${args.join(' ')} failed (${result.status})`);
  return result.stdout;
}

function activeVersion() {
  const deployment = JSON.parse(wrangler(['deployments', 'status', '--json'], { capture: true }));
  const [version] = deployment.versions;
  if (deployment.versions.length !== 1 || version.percentage !== 100 || !versionPattern.test(version.version_id)) {
    throw new Error('Prometheus needs a single active version before automatic deployment or rollback.');
  }
  return version.version_id;
}

function uploadVersion() {
  const directory = mkdtempSync(join(tmpdir(), 'prometheus-wrangler-'));
  const output = join(directory, 'output.jsonl');
  try {
    wrangler(['versions', 'upload'], { env: { WRANGLER_OUTPUT_FILE_PATH: output } });
    const entries = readFileSync(output, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    const upload = entries.find(entry => entry.type === 'version-upload');
    if (!versionPattern.test(upload?.version_id)) throw new Error('Wrangler did not report the uploaded version.');
    return upload.version_id;
  } finally {
    rmSync(output, { force: true });
    rmdirSync(directory);
  }
}

function requestProduction(path) {
  const url = new URL(path, production);
  url.searchParams.set('__prometheus_smoke', randomUUID());
  return fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5_000) });
}

async function observedHomepageVersion() {
  const response = await requestProduction('/').catch(() => null);
  await response?.body?.cancel();
  return response?.headers.get(versionHeader);
}

async function verifyProduction(version, requireVersionHeader, drillCandidate = false) {
  const attempts = 6;
  const requiredChecks = drillCandidate
    ? [...checks, { path: '/__prometheus_rollback_verification__.html', marker: 'Intentional smoke test' }]
    : checks;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      if (activeVersion() !== version) throw new Error(`Cloudflare is not routing 100% to ${version} yet.`);
      await Promise.all(requiredChecks.map(async ({ path, marker }) => {
        const result = await requestProduction(path);
        const content = await result.text();
        if (result.status !== 200 || !content.includes(marker)) {
          throw new Error(`${path} returned HTTP ${result.status} or did not contain its expected content.`);
        }
        const servedVersion = result.headers.get(versionHeader);
        if (path === '/' && (servedVersion || requireVersionHeader) && servedVersion !== version) {
          throw new Error(`Homepage served version ${servedVersion ?? 'unknown'}, expected ${version}.`);
        }
      }));
      console.log(`Production verified: ${version} receives 100% of traffic; homepage, search, script and dossier passed.`);
      return;
    } catch (error) {
      if (attempt === attempts) throw error;
      console.warn(`Production check ${attempt}/${attempts} did not pass: ${error.message}`);
      await sleep(4_000);
    }
  }
}

async function release() {
  const previous = activeVersion();
  const previousHasVersionHeader = (await observedHomepageVersion()) === previous;
  const candidate = uploadVersion();
  if (activeVersion() !== previous) throw new Error('Production changed during upload. Run the deployment again.');
  console.log(`Deploying ${candidate}. Previous production version: ${previous}.`);
  try {
    wrangler(['versions', 'deploy', `${candidate}@100%`, '--yes']);
    wrangler(['triggers', 'deploy']);
    await verifyProduction(candidate, true, true);
  } catch (releaseError) {
    const current = activeVersion();
    if (current === previous) throw releaseError;
    if (current !== candidate) {
      throw new Error('Production changed to a different version. Rollback was skipped.', { cause: releaseError });
    }
    console.error(`Deployment failed: ${releaseError.message}. Rolling back to ${previous}.`);
    try {
      wrangler(['rollback', previous, '--yes', '--message', `Automated rollback of ${candidate}`]);
      await verifyProduction(previous, previousHasVersionHeader);
    } catch (rollbackError) {
      throw new Error(`Deployment failed and rollback to ${previous} could not be verified.`, { cause: rollbackError });
    }
    throw new Error(`Deployment failed. Rollback to ${previous} verified in production.`, { cause: releaseError });
  }
}

try {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    await release();
  } else if (args.length === 1 && args[0] === '--dry-run') {
    wrangler(['deploy', '--dry-run']);
  } else {
    throw new Error('Usage: npm run release:cloudflare -- [--dry-run]');
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
