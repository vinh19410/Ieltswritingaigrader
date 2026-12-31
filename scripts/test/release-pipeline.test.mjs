import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { resolveApiWorkerConfig } from '../../apps/api-worker/cloudflare.config.ts';
import { TARGETS, readResources, runApiDeploy } from '../deploy-api-worker.mjs';
import {
  PRODUCTION_API_ORIGIN,
  PRODUCTION_WEB_ORIGIN,
  runProductionWebDeploy,
} from '../deploy-web-production.mjs';
import { resolveReleaseVersion } from '../next-release-version.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const HEAD = 'a'.repeat(40);
const RUNNING = 'b'.repeat(40);
const SECRET = 'not-for-the-log';
const STAGING = {
  RELEASE_VERSION: 'v0.0.71',
  D1_DATABASE_ID: '11111111-2222-3333-4444-555555555555',
  LEADERBOARD_KV_ID: 'c'.repeat(32),
  CLOUDFLARE_API_TOKEN: SECRET,
};
const PRODUCTION = {
  ...STAGING,
  D1_DATABASE_ID: '22222222-3333-4444-5555-666666666666',
  LEADERBOARD_KV_ID: 'd'.repeat(32),
  D1_DATABASE_NAME: 'writebuddy-db',
  R2_BUCKET_NAME: 'writebuddy-media',
  EVENTS_QUEUE_NAME: 'writebuddy-events',
  EVENTS_DLQ_NAME: 'writebuddy-events-dlq',
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

function tempRoot(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'release-pipeline-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('versions: first release, next patch, a higher package.json and a repeated run', () => {
  const next = (packageVersion, allTags, commitTags = []) =>
    resolveReleaseVersion({ packageVersion, allTags, commitTags });

  assert.equal(next('0.0.71', []), 'v0.0.71');
  assert.equal(next('0.0.71', ['v0.0.71']), 'v0.0.72');
  assert.equal(next('0.0.71', ['v0.0.9', 'v0.0.100', 'v0.0.99']), 'v0.0.101');
  assert.equal(next('0.1.0', ['v0.0.100']), 'v0.1.0');
  assert.equal(next('0.0.71', ['v0.0.71', 'v0.0.72'], ['v0.0.71']), 'v0.0.71');
  assert.equal(next('0.0.71', ['v0.0.71-beta', 'vnext']), 'v0.0.71');
  assert.throws(() => next('0.1', []), /MAJOR\.MINOR\.PATCH/);
});

test('the production cloudflare.config.ts shares no resource with Staging', () => {
  const staging = resolveApiWorkerConfig('staging', STAGING);
  const production = resolveApiWorkerConfig('production', PRODUCTION);

  assert.equal(staging.worker.name, 'writebuddy-api-worker-staging');
  assert.equal(production.worker.name, 'writebuddy-api-worker');
  assert.doesNotMatch(JSON.stringify(production), /staging/i);
  assert.ok('DAILY_GRADING_LIMIT' in staging.worker.env);
  assert.ok(!('DAILY_GRADING_LIMIT' in production.worker.env));
  for (const cfg of [staging, production]) {
    assert.doesNotMatch(JSON.stringify(cfg), /0{8}/);
  }
  assert.notEqual(JSON.stringify(staging.worker.env.DB), JSON.stringify(production.worker.env.DB));
  assert.notEqual(
    JSON.stringify(staging.worker.env.INTERNAL_RATE_LIMITER),
    JSON.stringify(production.worker.env.INTERNAL_RATE_LIMITER),
  );
  assert.match(JSON.stringify(production.worker.exports.GradingWorkflow), /grading-workflow-production/);
  assert.throws(() => resolveApiWorkerConfig('unknown', STAGING), /Unsupported mode/);
});

test('missing, placeholder and Staging resources are refused', () => {
  const production = (over) => () => readResources('production', { ...PRODUCTION, ...over });
  assert.throws(production({ D1_DATABASE_ID: '' }), /D1_DATABASE_ID is not set/);
  assert.throws(production({ D1_DATABASE_ID: '00000000-0000-0000-0000-000000000000' }), /placeholder/);
  assert.throws(production({ LEADERBOARD_KV_ID: '0'.repeat(32) }), /placeholder/);
  assert.throws(production({ D1_DATABASE_NAME: 'writebuddy-db-staging' }), /Staging resource/);
  assert.throws(production({ R2_BUCKET_NAME: 'a"\nname = "x' }), /unexpected format/);
  assert.throws(production({ EVENTS_DLQ_NAME: 'writebuddy-events' }), /must differ/);
});

/** Runs the API release with fake commands and answers. */
async function releaseApi(t, target, over = {}) {
  const root = tempRoot(t);
  mkdirSync(path.join(root, 'apps/api-worker'), { recursive: true });
  writeFileSync(path.join(root, 'apps/api-worker/cloudflare.config.ts'), 'export default {};');
  const calls = [];
  const output = [];
  let deployed = false;
  const run = (command, args, { env }) => {
    const line = [command, ...args].join(' ');
    if (line === 'git rev-parse HEAD') return { code: 0, stdout: `${HEAD}\n` };
    if (line.startsWith('git merge-base')) return { code: over.ancestor ?? 0, stdout: '' };
    calls.push({ line, env });
    if (line.includes('time-travel get-bookmark')) {
      return { code: 0, stdout: over.bookmark ?? '{"bookmark":"0000-ab-cd"}' };
    }
    if (line.includes('migrations apply')) return { code: over.migrateCode ?? 0, stdout: '' };
    if (line.includes('deploy --prebuilt') && !line.includes('--dry-run')) deployed = true;
    return { code: 0, stdout: '' };
  };
  const fetchImpl = async (url) => {
    assert.ok(url.startsWith(`${TARGETS[target].origin}/`), url);
    if (url.endsWith('/version')) {
      if (deployed && !over.stuck) return json({ version: '0.0.71', gitSha: HEAD });
      return over.running === null ? json({}, 404) : json({ version: '0.0.70', gitSha: RUNNING });
    }
    return json(url.endsWith('/health') ? { status: over.health ?? 'ok' } : { ok: true });
  };
  const log = (line) => output.push(line);
  const code = await runApiDeploy([target, ...(over.flags ?? ['--deploy'])], over.env ?? PRODUCTION, {
    root, run, fetchImpl, sleep: async () => {}, attempts: 2, now: () => new Date('2026-12-26T00:00:00Z'), log, logError: log,
  });
  return { code, calls, output: output.join('\n'), did: (text) => calls.some(({ line }) => line.includes(text)) };
}

test('the API release builds, dry-runs, saves a restore point, migrates, then deploys the exact version', async (t) => {
  const env = { ...PRODUCTION, CLOUDFLARE_ENV: 'x', WRANGLER_CI_OVERRIDE_NAME: 'y' };
  const result = await releaseApi(t, 'production', { env });

  assert.equal(result.code, 0, result.output);
  const steps = [
    'cf build --mode production',
    'cf deploy --prebuilt --dry-run --mode production --no-provision',
    `cf d1 time-travel get-bookmark ${PRODUCTION.D1_DATABASE_ID}`,
    `cf d1 migrations apply ${PRODUCTION.D1_DATABASE_ID} --dir ../../packages/db-d1/drizzle`,
    'cf deploy --prebuilt --mode production --no-provision --force --tag v0.0.71',
  ];
  assert.equal(result.calls.length, steps.length);
  steps.forEach((text, index) => assert.ok(result.calls[index].line.includes(text), text));
  for (const { env: used } of result.calls) {
    assert.ok(!('CLOUDFLARE_ENV' in used) && !('WRANGLER_CI_OVERRIDE_NAME' in used));
    assert.equal(used.APP_VERSION, '0.0.71');
    assert.equal(used.GIT_SHA, HEAD);
    assert.equal(used.CF_SEND_TELEMETRY, 'false');
  }
  assert.ok(result.output.includes('0000-ab-cd') && !result.output.includes(SECRET));
});

test('without --deploy the API is only built and dry-run validated', async (t) => {
  const result = await releaseApi(t, 'staging', { flags: [] });
  assert.equal(result.code, 0, result.output);
  assert.equal(result.calls.length, 2);
});

test('the API release stops at the first problem', async (t) => {
  const unversioned = await releaseApi(t, 'production', { env: { ...PRODUCTION, RELEASE_VERSION: 'latest' } });
  assert.equal(unversioned.code, 1);
  assert.equal(unversioned.calls.length, 0);

  const noBookmark = await releaseApi(t, 'production', { bookmark: '{}' });
  assert.equal(noBookmark.code, 1);
  assert.ok(!noBookmark.did('migrations apply'));

  const badMigration = await releaseApi(t, 'production', { migrateCode: 1 });
  assert.equal(badMigration.code, 1);
  assert.ok(!badMigration.did('--force'));

  assert.equal((await releaseApi(t, 'production', { stuck: true })).code, 1);
  assert.equal((await releaseApi(t, 'production', { health: 'error' })).code, 1);
});

test('only Staging refuses to go back; a first production release has nothing to compare', async (t) => {
  const staging = await releaseApi(t, 'staging', { ancestor: 1 });
  assert.equal(staging.code, 1);
  assert.equal(staging.calls.length, 0);
  assert.equal((await releaseApi(t, 'production', { ancestor: 1 })).code, 0);
  assert.equal((await releaseApi(t, 'production', { running: null })).code, 0);
});

const WEB_ENTRY = '/assets/index-new.js';
const WEB_PAGE = `<script type="module" src="${WEB_ENTRY}"></script>`;

/** Runs the production web release with a fake build. */
async function releaseWeb(t, over = {}) {
  const root = tempRoot(t);
  const dist = path.join(root, 'apps/web/dist');
  const calls = [];
  const output = [];
  const backends = [];
  const run = (command, args) => {
    const line = [command, ...args].join(' ');
    if (line === 'git rev-parse HEAD') return { code: 0, stdout: `${HEAD}\n` };
    calls.push(line);
    if (line === 'pnpm --filter @writebuddy/web... build') {
      mkdirSync(dist, { recursive: true });
      for (const name of ['index.html', '404.html']) writeFileSync(path.join(dist, name), WEB_PAGE);
      writeFileSync(path.join(dist, '_redirects'), '');
      writeFileSync(path.join(dist, 'app.js'), over.bundle ?? `fetch("${PRODUCTION_API_ORIGIN}")`);
    }
    return { code: 0, stdout: '' };
  };
  const log = (line) => output.push(line);
  const code = await runProductionWebDeploy(over.args ?? ['--deploy'], { RELEASE_VERSION: 'v0.0.71' }, {
    root, run, sleep: async () => {}, attempts: 5, log, logError: log,
    assertBackend: async (env) => {
      backends.push(env);
      if (over.backendError) throw new Error(over.backendError);
    },
    fetchImpl: async (url) => {
      const address = url.slice(PRODUCTION_WEB_ORIGIN.length);
      if (address === '/build-info.json' && !over.spa) return Response.json({ commit: HEAD });
      if (address === WEB_ENTRY) return new Response('', { headers: { 'content-type': 'text/javascript' } });
      return new Response(WEB_PAGE, { status: address.startsWith('/assets/') ? 404 : 200 });
    },
  });
  return { code, calls, backends, dist, output: output.join('\n') };
}

test('the production web release targets production mode via cf deploy ./dist', async (t) => {
  const result = await releaseWeb(t);
  assert.equal(result.code, 0, result.output);
  assert.equal(result.calls.length, 2);
  assert.ok(result.calls[1].includes('exec cf deploy ./dist --mode production --tag v0.0.71'));
  assert.deepEqual(result.backends, [
    { VITE_API_URL: PRODUCTION_API_ORIGIN, WEB_AUTH_GUARD_API_URL: TARGETS.production.origin },
  ]);
  const info = JSON.parse(readFileSync(path.join(result.dist, 'build-info.json'), 'utf8'));
  assert.equal(info.version, '0.0.71');
  assert.equal(info.commit, HEAD);
});

test('the production web release is refused for a Clerk API or a bundle that calls Staging', async (t) => {
  assert.deepEqual((await releaseWeb(t, { backendError: 'HTTP 404' })).calls, []);
  const staging = await releaseWeb(t, { bundle: `"${PRODUCTION_API_ORIGIN}" "${TARGETS.staging.origin}"` });
  assert.equal(staging.code, 1);
  assert.equal(staging.calls.length, 1);
  assert.equal((await releaseWeb(t, { bundle: '' })).code, 1);
  assert.equal((await releaseWeb(t, { spa: true })).code, 1);
  assert.equal((await releaseWeb(t, { args: [] })).calls.length, 1);
});

test('workflows: the web build gets the feature flags of its environment', () => {
  for (const [name, command] of [
    ['deploy-staging.yml', 'deploy-web-staging.mjs --deploy'],
    ['deploy-production.yml', 'deploy-web-production.mjs --deploy'],
  ]) {
    const workflow = readFileSync(path.join(REPO, '.github/workflows', name), 'utf8');
    const step = workflow.split(/^ {6}- name: /m).find((text) => text.includes(command));
    assert.match(step, /^ {10}VITE_LEADERBOARD_ENABLED: \$\{\{ vars\.VITE_LEADERBOARD_ENABLED \}\}$/m, name);
    assert.match(step, /^ {10}VITE_LEARN_ENABLED: \$\{\{ vars\.VITE_LEARN_ENABLED \}\}$/m, name);
  }
});

test('workflows: tag after the Staging checks, approve before production secrets', () => {
  const read = (name) => readFileSync(path.join(REPO, '.github/workflows', name), 'utf8');
  const inOrder = (text, parts) => {
    let from = 0;
    for (const part of parts) {
      const at = text.indexOf(part, from);
      assert.notEqual(at, -1, `missing or out of order: ${part}`);
      from = at + part.length;
    }
  };

  inOrder(read('deploy-staging.yml'), [
    '      - develop',
    'needs: checks',
    'name: staging',
    'deploy-api-worker.mjs staging --deploy',
    'deploy-web-staging.mjs --deploy',
    'node scripts/check-web-release.mjs',
    'pnpm run test:e2e:staging',
    'git push origin "refs/tags/${RELEASE_VERSION}"',
  ]);

  const production = read('deploy-production.yml');
  inOrder(production, [
    'PRODUCTION_CLOUDFLARE_ENABLED',
    'required_reviewers',
    'deploy-staging.yml/runs?branch=develop&event=push&status=success',
    'needs: verify',
    'name: production',
    'ref: ${{ needs.verify.outputs.sha }}',
    'deploy-api-worker.mjs production --deploy',
    'deploy-web-production.mjs --deploy',
  ]);
  assert.doesNotMatch(production.slice(0, production.indexOf('needs: verify')), /secrets\./);
  // Triggers other than a manual run would skip choosing a version.
  assert.doesNotMatch(production, /^ {2}(?:push|pull_request|schedule):/m);
});
