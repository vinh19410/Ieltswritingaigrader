import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { guardImageFailureRate } from './guard-image-failure-rate';
import type { ImageStats } from './crawl-run-summary';

function stats(overrides: Partial<ImageStats>): ImageStats {
  return { attempted: 0, processed: 0, failures: 0, skippedExisting: 0, ...overrides };
}

describe('guardImageFailureRate', () => {
  it('does not throw when the failure ratio is below 30% (denominator excludes skippedExisting)', () => {
    // 10 attempted, 8 skippedExisting (cached) -> 2 really processed, 0
    // failures. Ratio 0/2 = 0%.
    assert.doesNotThrow(() =>
      guardImageFailureRate(stats({ attempted: 10, skippedExisting: 8, processed: 2 })),
    );
  });

  it('throws when failures/(attempted-skippedExisting) exceeds 30% with >= 5 real samples', () => {
    // 10 attempted, 0 skippedExisting -> 10 really processed, 4 failed = 40%.
    assert.throws(
      () => guardImageFailureRate(stats({ attempted: 10, failures: 4, processed: 6 })),
      /30%/,
    );
  });

  it('does NOT trip on a steady-state run where HEAD hits would otherwise dilute the ratio', () => {
    // Regression guard for the "HEAD hits pad the denominator" bug: 100
    // attempted, 95 cached (skippedExisting), all 5 newly-processed ones
    // fail. Naive attempted-denominator ratio would be 5/100 = 5% (no trip);
    // correct ratio is 5/5 = 100% (must trip).
    assert.throws(
      () => guardImageFailureRate(stats({ attempted: 100, skippedExisting: 95, failures: 5 })),
      /30%/,
    );
  });

  it('does not throw when fewer than 5 real (non-cached) samples were attempted, even at 100% failure', () => {
    assert.doesNotThrow(() =>
      guardImageFailureRate(stats({ attempted: 4, failures: 4 })),
    );
  });

  it('does not throw exactly at the 30% boundary (threshold is a strict >, not >=)', () => {
    // 10 real samples, 3 failures = exactly 30%.
    assert.doesNotThrow(() =>
      guardImageFailureRate(stats({ attempted: 10, failures: 3, processed: 7 })),
    );
  });

  it('throws just above the 30% boundary', () => {
    // 10 real samples, 4 failures = 40% > 30%.
    assert.throws(
      () => guardImageFailureRate(stats({ attempted: 10, failures: 4, processed: 6 })),
      /30%/,
    );
  });

  it('does not throw when there were 0 attempted images (no YouPass images in the run)', () => {
    assert.doesNotThrow(() => guardImageFailureRate(stats({ attempted: 0 })));
  });
});
