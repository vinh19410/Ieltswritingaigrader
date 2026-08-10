import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildSummary, type OrphanCandidate } from './crawl-run-summary';
import type { RunWritingQuestionImportResult } from '../writing-question-importer/run-writing-question-import';

function fakeResult(overrides: Partial<RunWritingQuestionImportResult['summary']> = {}): RunWritingQuestionImportResult {
  return {
    issues: [],
    records: [],
    summary: {
      duplicateInFile: 0,
      inserted: 3,
      invalid: 1,
      mode: 'apply',
      read: 10,
      skipped: 1,
      updated: 2,
      valid: 9,
      wouldInsert: 0,
      wouldUpdate: 0,
      ...overrides,
    },
  };
}

describe('buildSummary', () => {
  it('merges the importer summary + orphan report on the success path', () => {
    const startedAt = new Date('2026-01-01T00:00:00.000Z');
    const orphanCandidates: OrphanCandidate[] = [
      { sourceUrl: 'https://youpass.vn/x/1', publishedHash: 'old', newHash: 'new' },
    ];
    const perTask = [{ task: 'task1', read: 5 }, { task: 'task2', read: 5 }];

    const summary = buildSummary({
      startedAt,
      result: fakeResult(),
      orphanCandidates,
      status: 'success',
      source: 'youpass-weekly',
      perTask,
    });

    assert.equal(summary.status, 'success');
    assert.equal(summary.source, 'youpass-weekly');
    assert.equal(summary.startedAt, startedAt);
    assert.ok(summary.finishedAt instanceof Date);
    assert.equal(summary.read, 10);
    assert.equal(summary.valid, 9);
    assert.equal(summary.invalid, 1);
    assert.equal(summary.inserted, 3);
    assert.equal(summary.updated, 2);
    assert.deepEqual(summary.perTask, perTask);
    assert.deepEqual(summary.orphanCandidates, orphanCandidates);
    assert.equal(summary.error, undefined);
    assert.equal(summary.triggeredBy, undefined);
  });

  it('carries triggeredBy through on the success path', () => {
    const startedAt = new Date('2026-01-01T00:00:00.000Z');

    const summary = buildSummary({
      startedAt,
      result: fakeResult(),
      orphanCandidates: [],
      status: 'success',
      source: 'admin-manual',
      triggeredBy: 'user_123',
    });

    assert.equal(summary.triggeredBy, 'user_123');
  });

  it('defaults numeric fields to 0 and keeps the error message on the failed path', () => {
    const startedAt = new Date('2026-01-01T00:00:00.000Z');

    const summary = buildSummary({
      startedAt,
      orphanCandidates: [],
      status: 'failed',
      source: 'youpass-weekly',
      error: 'YouPass trả HTTP 403 — YouPass có thể đã bật Cloudflare.',
    });

    assert.equal(summary.status, 'failed');
    assert.equal(summary.read, 0);
    assert.equal(summary.valid, 0);
    assert.equal(summary.invalid, 0);
    assert.equal(summary.inserted, 0);
    assert.equal(summary.updated, 0);
    assert.deepEqual(summary.orphanCandidates, []);
    assert.equal(summary.error, 'YouPass trả HTTP 403 — YouPass có thể đã bật Cloudflare.');
  });

  it('carries triggeredBy through on the failed path', () => {
    const startedAt = new Date('2026-01-01T00:00:00.000Z');

    const summary = buildSummary({
      startedAt,
      orphanCandidates: [],
      status: 'failed',
      source: 'admin-manual',
      error: 'boom',
      triggeredBy: 'user_456',
    });

    assert.equal(summary.triggeredBy, 'user_456');
  });

  it('carries imageStats through on the success path', () => {
    const startedAt = new Date('2026-01-01T00:00:00.000Z');
    const imageStats = { attempted: 10, processed: 3, failures: 1, skippedExisting: 6 };

    const summary = buildSummary({
      startedAt,
      result: fakeResult(),
      orphanCandidates: [],
      status: 'success',
      source: 'youpass-weekly',
      imageStats,
    });

    assert.deepEqual(summary.imageStats, imageStats);
  });

  it('carries imageStats through on the failed path (e.g. the failure-rate guard tripped)', () => {
    const startedAt = new Date('2026-01-01T00:00:00.000Z');
    const imageStats = { attempted: 10, processed: 0, failures: 6, skippedExisting: 0 };

    const summary = buildSummary({
      startedAt,
      orphanCandidates: [],
      status: 'failed',
      source: 'youpass-weekly',
      error: 'Tỷ lệ xử lý ảnh thất bại vượt ngưỡng',
      imageStats,
    });

    assert.deepEqual(summary.imageStats, imageStats);
  });

  it('leaves imageStats undefined when not provided (no YouPass images in the run)', () => {
    const startedAt = new Date('2026-01-01T00:00:00.000Z');

    const summary = buildSummary({
      startedAt,
      result: fakeResult(),
      orphanCandidates: [],
      status: 'success',
      source: 'youpass-weekly',
    });

    assert.equal(summary.imageStats, undefined);
  });
});
