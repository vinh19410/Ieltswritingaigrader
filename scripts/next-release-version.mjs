#!/usr/bin/env node
/**
 * Prints the version tag for the current commit, such as `v0.0.71`.
 *
 * A commit that already has a version keeps it, so re-running a release never
 * gives one commit two versions. Otherwise the patch number after the highest
 * tag is used, unless package.json asks for a higher version.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const VERSION_TAG = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function isVersionTag(value) {
  return VERSION_TAG.test(value ?? '');
}

function parse(tag) {
  const match = VERSION_TAG.exec(tag);
  return match && match.slice(1).map(Number);
}

function compare(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function highest(tags) {
  return tags.map(parse).filter(Boolean).sort(compare).at(-1);
}

export function resolveReleaseVersion({ packageVersion, allTags, commitTags }) {
  const existing = highest(commitTags);
  if (existing) return `v${existing.join('.')}`;

  const wanted = parse(`v${packageVersion}`);
  if (!wanted) throw new Error(`package.json version "${packageVersion}" is not MAJOR.MINOR.PATCH.`);
  const latest = highest(allTags);
  if (!latest || compare(wanted, latest) > 0) return `v${wanted.join('.')}`;
  return `v${latest[0]}.${latest[1]}.${latest[2] + 1}`;
}

function gitTags(root, ...args) {
  const result = spawnSync('git', ['tag', '--list', 'v*', ...args], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('git tag failed.');
  return result.stdout.split('\n').filter(Boolean);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  console.log(
    resolveReleaseVersion({
      packageVersion: version,
      allTags: gitTags(root),
      commitTags: gitTags(root, '--points-at', 'HEAD'),
    }),
  );
}
