import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CrawlRunSummary } from '../writing-question-crawler/crawl-run-summary';
import { toCrawlRunDto } from './admin-crawl-run-mapper';

function baseSummary(overrides: Partial<CrawlRunSummary> = {}): CrawlRunSummary {
  return {
    startedAt: new Date('2026-08-01T03:00:00.000Z'),
    finishedAt: new Date('2026-08-01T03:05:00.000Z'),
    status: 'success',
    source: 'admin-manual',
    read: 10,
    valid: 10,
    invalid: 0,
    inserted: 5,
    updated: 5,
    orphanCandidates: [],
    ...overrides,
  };
}

describe('toCrawlRunDto', () => {
  it('maps dates to ISO strings and counts orphanCandidates instead of exposing the array', () => {
    const dto = toCrawlRunDto(
      baseSummary({
        orphanCandidates: [
          { sourceUrl: 'https://youpass.vn/q/1', publishedHash: 'abc', newHash: 'def' },
        ],
      }),
    );

    assert.equal(dto.startedAt, '2026-08-01T03:00:00.000Z');
    assert.equal(dto.finishedAt, '2026-08-01T03:05:00.000Z');
    assert.equal(dto.orphanCandidatesCount, 1);
    assert.ok(!('orphanCandidates' in dto));
  });

  it('does not leak internal fields such as publishedHash/newHash/sourceUrl or contentHash', () => {
    const dto = toCrawlRunDto(
      baseSummary({
        orphanCandidates: [
          { sourceUrl: 'https://youpass.vn/q/1', publishedHash: 'abc', newHash: 'def' },
        ],
      }),
    );
    const serialized = JSON.stringify(dto);

    assert.ok(!serialized.includes('publishedHash'));
    assert.ok(!serialized.includes('newHash'));
    assert.ok(!serialized.includes('sourceUrl'));
    assert.ok(!serialized.includes('contentHash'));
  });

  it('carries triggeredBy through when present', () => {
    const dto = toCrawlRunDto(baseSummary({ triggeredBy: 'user_123' }));
    assert.equal(dto.triggeredBy, 'user_123');
  });

  it('omits triggeredBy when absent', () => {
    const dto = toCrawlRunDto(baseSummary());
    assert.equal(dto.triggeredBy, undefined);
  });

  it('strips http(s) and mongodb URIs out of the error message', () => {
    const dto = toCrawlRunDto(
      baseSummary({
        status: 'failed',
        error:
          'Fetch failed for https://youpass.vn/api/secret?token=xyz while connecting to mongodb://user:pass@cluster0.mongodb.net/db',
      }),
    );

    assert.ok(!dto.error?.includes('http'));
    assert.ok(!dto.error?.includes('mongodb://'));
    assert.ok(dto.error?.includes('[redacted]'));
  });

  it('caps the error message length to avoid dumping huge stack-trace-like strings', () => {
    const longError = 'x'.repeat(500);
    const dto = toCrawlRunDto(baseSummary({ status: 'failed', error: longError }));

    assert.ok((dto.error?.length ?? 0) <= 201);
  });

  it('leaves error undefined when the run succeeded without one', () => {
    const dto = toCrawlRunDto(baseSummary());
    assert.equal(dto.error, undefined);
  });

  it('passes imageStats through when present', () => {
    const imageStats = { attempted: 10, processed: 3, failures: 1, skippedExisting: 6 };
    const dto = toCrawlRunDto(baseSummary({ imageStats }));
    assert.deepEqual(dto.imageStats, imageStats);
  });

  it('leaves imageStats undefined when the run had no YouPass images', () => {
    const dto = toCrawlRunDto(baseSummary());
    assert.equal(dto.imageStats, undefined);
  });
});
