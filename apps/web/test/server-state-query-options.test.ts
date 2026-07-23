import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SAMPLE_ESSAY_STALE_TIME_MS,
  isSampleEssayCacheFresh,
  sampleEssayQueryOptions,
} from '../src/app/server-state-query-options';

describe('sampleEssayQueryOptions', () => {
  it('uses finite revalidation so active framework changes reach open sessions', () => {
    const options = sampleEssayQueryOptions('question-1');

    assert.equal(options.queryKey?.[0], 'sample-essay');
    assert.equal(typeof options.staleTime, 'number');
    assert.ok((options.staleTime as number) > 0);
    assert.ok((options.staleTime as number) <= 5 * 60 * 1000);
  });

  it('treats cached samples as fresh only inside the revalidation window', () => {
    const now = 1_000_000;
    assert.equal(isSampleEssayCacheFresh(now - SAMPLE_ESSAY_STALE_TIME_MS + 1, now), true);
    assert.equal(isSampleEssayCacheFresh(now - SAMPLE_ESSAY_STALE_TIME_MS, now), false);
    assert.equal(isSampleEssayCacheFresh(undefined, now), false);
  });
});
