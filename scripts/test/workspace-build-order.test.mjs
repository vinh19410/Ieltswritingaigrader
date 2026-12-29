import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const readJson = (file) => JSON.parse(readFileSync(path.join(REPO, file), 'utf8'));

/** The directories that pnpm-workspace.yaml lists, with `dir/*` expanded. */
function listWorkspaces() {
  const [, block] = readFileSync(path.join(REPO, 'pnpm-workspace.yaml'), 'utf8').match(/^packages:\n((?: +- .+\n)+)/m);
  return [...block.matchAll(/- ['"]?([^'"\n]+)/g)]
    .flatMap(([, entry]) =>
      entry.endsWith('/*')
        ? readdirSync(path.join(REPO, entry.slice(0, -2))).map((name) => entry.slice(0, -1) + name)
        : [entry],
    )
    .filter((dir) => existsSync(path.join(REPO, dir, 'package.json')));
}

test('a script that Turborepo runs never builds another package', () => {
  // Turborepo builds shared packages once, through ^build. A second build empties and rewrites
  // their files while other tasks read them, which fails now and then with TS2305.
  const tasks = new Set(Object.keys(readJson('turbo.json').tasks).map((task) => task.split('#').pop()));
  const names = [...tasks].flatMap((task) => [`pre${task}`, task, `post${task}`]);
  const workspaces = listWorkspaces();
  const offenders = workspaces.flatMap((dir) => {
    const { name, scripts = {} } = readJson(`${dir}/package.json`);
    return names
      .filter((script) => /\b(?:pnpm|npm|npx|yarn|turbo)\b|packages\//.test(scripts[script] ?? ''))
      .map((script) => `${name} ${script}`);
  });

  assert.ok(workspaces.includes('apps/web') && workspaces.includes('packages/contracts'));
  assert.ok(tasks.has('build') && tasks.has('test'));
  assert.deepEqual(offenders, []);
});

test('deploy:web builds the packages that the web app needs, as it does not go through Turborepo', () => {
  assert.match(readJson('package.json').scripts['deploy:web'], / && pnpm --filter @writebuddy\/web\.\.\. build && /);
});
