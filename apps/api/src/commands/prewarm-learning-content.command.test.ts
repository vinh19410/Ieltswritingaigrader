import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { PrewarmLearningContentCommand } from './prewarm-learning-content.command';
import {
  emptyTotals,
  type LearningContentPrewarmSummary,
} from '../writing-questions/learning-content-prewarm-report';

function makeSummary(): LearningContentPrewarmSummary {
  return {
    mode: 'apply',
    essayVersion: '2026-08-15-v1',
    startedAt: new Date().toISOString(),
    finishedAt: new Date().toISOString(),
    totals: {
      'writing-guide': { ...emptyTotals(), total: 1, cached: 1, success: 1 },
      collocations: { ...emptyTotals(), total: 1, cached: 1, success: 1 },
      'sample-essay': { ...emptyTotals(), total: 1, cached: 1, success: 1 },
    },
    records: [],
  };
}

/** Capture console output + process.exitCode around one command run. */
async function runCommand(summary: LearningContentPrewarmSummary, reportDir: string) {
  const command = new PrewarmLearningContentCommand({ prewarmAll: async () => summary } as never);
  const previousExitCode = process.exitCode;
  const logs: string[] = [];
  const errors: string[] = [];
  const originalLog = console.log;
  const originalError = console.error;
  console.log = (line: string) => {
    logs.push(line);
  };
  console.error = (line: string) => {
    errors.push(line);
  };
  try {
    await command.run([], { apply: true, reportDir });
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
  const exitCode = process.exitCode;
  // process.exitCode is an accessor — deleting it throws; reset by assignment.
  process.exitCode = previousExitCode;
  return { logs, errors, exitCode };
}

describe('PrewarmLearningContentCommand', () => {
  it('rejects positional args loudly instead of silently dry-running', async () => {
    // pnpm >= 10 forwards `--` to the script; commander then turns
    // `prewarm-learning-content -- --apply` into positional `--apply` —
    // the exact case where flags must not be swallowed silently.
    const command = new PrewarmLearningContentCommand({
      prewarmAll: async () => {
        throw new Error('prewarmAll must not run when flags were dropped');
      },
    } as never);
    await assert.rejects(
      () => command.run(['--apply'], { apply: undefined }),
      /Unexpected positional argument\(s\): --apply/,
    );
  });

  // Both cases share process.exitCode, so they run sequentially inside one
  // test instead of racing as parallel `it` blocks.
  it('prints totals before the report write; exit code reflects write failure', async () => {
    // '/dev/null' is a file, so mkdir under it fails with ENOTDIR — the sweep
    // summary must survive the unwritable report directory.
    const failed = await runCommand(makeSummary(), '/dev/null/prewarm-x');
    assert.ok(
      failed.logs.find((line) => line.includes('"totals"')),
      'totals summary must be printed before the report write',
    );
    assert.ok(failed.errors.length > 0);
    assert.equal(failed.exitCode, 1);

    const dir = await mkdtemp(`${tmpdir()}/prewarm-cmd-`);
    try {
      const ok = await runCommand(makeSummary(), dir);
      assert.ok(ok.logs.find((line) => line.includes('reportJson')), 'report paths must be printed');
      assert.notEqual(ok.exitCode, 1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('prints the abort reason when the sweep stopped early on provider errors', async () => {
    const summary = makeSummary();
    summary.abortedReason = 'aborted after 10 consecutive provider errors; last: provider request failed: 503';
    // An aborted sweep implies errored questions; reflect that so the exit
    // code contract (non-zero on failures) is exercised too.
    summary.totals['writing-guide'].error = 10;
    const dir = await mkdtemp(`${tmpdir()}/prewarm-cmd-`);
    try {
      const out = await runCommand(summary, dir);
      assert.ok(out.logs.find((line) => line.includes('"aborted"')), 'abort reason must be surfaced in the summary JSON');
      assert.equal(out.exitCode, 1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
