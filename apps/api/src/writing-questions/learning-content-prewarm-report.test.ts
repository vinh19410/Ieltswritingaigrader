import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildMarkdownReport,
  resolveDefaultReportDir,
  writePrewarmReports,
  emptyTotals,
  type LearningContentPrewarmSummary,
} from './learning-content-prewarm-report';

function makeSummary(overrides: Partial<LearningContentPrewarmSummary> = {}): LearningContentPrewarmSummary {
  const totals = {
    'writing-guide': { ...emptyTotals(), total: 2, cached: 1, generated: 1, success: 2 },
    collocations: { ...emptyTotals(), total: 2, success: 1, failed: 1 },
    'sample-essay': { ...emptyTotals(), total: 2, success: 1, error: 1 },
  };
  return {
    mode: 'apply',
    essayVersion: '2026-08-15-v1',
    startedAt: '2026-08-16T01:00:00.000Z',
    finishedAt: '2026-08-16T01:05:00.000Z',
    totals,
    records: [
      {
        questionId: 'a'.repeat(24),
        task: 'task1',
        type: 'bar chart',
        content: 'collocations',
        status: 'failed',
        detail: 'Missing or invalid Task 1 visual',
      },
      {
        questionId: 'b'.repeat(24),
        task: 'task2',
        type: 'discussion',
        content: 'sample-essay',
        status: 'error',
        detail: 'openai provider error: rate limited | quota',
      },
    ],
    ...overrides,
  };
}

describe('learning-content prewarm report', () => {
  it('renders totals table plus failed/errored listings, escaping pipes', () => {
    const markdown = buildMarkdownReport(makeSummary());
    assert.match(markdown, /## Totals per content kind/);
    assert.match(markdown, /\| writing-guide \| 2 \| 1 \| 1 \| 2 \| 0 \| 0 \| 0 \|/);
    assert.match(markdown, /## Failed \/ errored questions/);
    assert.match(markdown, /Missing or invalid Task 1 visual/);
    // Pipe inside a reason must not break the markdown table.
    assert.match(markdown, /rate limited \\| quota/);
  });

  it('states there are no failures when every record succeeded', () => {
    const markdown = buildMarkdownReport(makeSummary({ records: [] }));
    assert.match(markdown, /No failed or errored questions\./);
  });

  it('renders an early-abort line when the sweep stopped on provider errors', () => {
    const markdown = buildMarkdownReport(
      makeSummary({ abortedReason: 'aborted after 10 consecutive provider errors; last: provider request failed: 503' }),
    );
    assert.match(markdown, /\*\*Aborted early:\*\* aborted after 10 consecutive provider errors/);
  });

  it('writes timestamped JSON + markdown report files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'prewarm-report-'));
    try {
      const summary = makeSummary();
      const written = await writePrewarmReports(summary, dir);
      assert.match(written.jsonPath, /prewarm-learning-content-\d{8}-\d{6}\.json$/);
      assert.match(written.markdownPath, /\.md$/);

      const parsed = JSON.parse(await readFile(written.jsonPath, 'utf8')) as LearningContentPrewarmSummary;
      assert.equal(parsed.mode, 'apply');
      assert.equal(parsed.records.length, 2);
      assert.match(await readFile(written.markdownPath, 'utf8'), /# Learning-content prewarm report/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('resolves the default report dir from the monorepo root', () => {
    // Tests run with cwd inside apps/api; the resolver must walk up to the
    // workspace root and target its plans/reports directory.
    const dir = resolveDefaultReportDir();
    assert.ok(dir.endsWith(join('plans', 'reports')), `unexpected dir: ${dir}`);
  });
});
