import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { enrichWithR2Images } from './enrich-with-r2-images';
import type { ImporterRecord } from './crawl-youpass';
import type { ImagePipeline, ProcessYoupassImageResult } from './image-watermark-pipeline';

function record(overrides: Partial<ImporterRecord> = {}): ImporterRecord {
  return {
    title: 'Item',
    prompt: 'Prompt',
    type: 'line graph',
    task: 'task1',
    sourceUrl: 'https://youpass.vn/luyen-thi/ielts/writing/task-1/1',
    tags: [],
    ...overrides,
  };
}

function unimplemented(name: string) {
  return async () => {
    throw new Error(`${name} should not be called by enrichWithR2Images directly`);
  };
}

function fakePipeline(
  processYoupassImage: (sourceUrl: string) => Promise<ProcessYoupassImageResult | null>,
): ImagePipeline {
  return {
    downloadImage: unimplemented('downloadImage'),
    headR2: unimplemented('headR2'),
    removeWatermark: unimplemented('removeWatermark'),
    uploadR2: unimplemented('uploadR2'),
    processYoupassImage,
  };
}

describe('enrichWithR2Images', () => {
  it('returns all-zero stats and never builds a pipeline when no record has a YouPass image', async () => {
    let pipelineBuilt = false;
    const records = [record({ imageUrl: undefined }), record({ imageUrl: 'https://example.com/x.png' })];

    const stats = await enrichWithR2Images(records, () => {
      pipelineBuilt = true;
      return fakePipeline(async () => null);
    });

    assert.deepEqual(stats, { attempted: 0, processed: 0, failures: 0, skippedExisting: 0 });
    assert.equal(pipelineBuilt, false);
  });

  it('rewrites imageUrl to the R2 URL and sets sourceImageUrl to the original YouPass URL', async () => {
    const youpassUrl = 'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21';
    const records = [record({ imageUrl: youpassUrl })];
    const pipeline = fakePipeline(async () => ({
      assetId: '8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21',
      cached: false,
      r2Url: 'https://cdn.example.com/writing-questions/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21.png',
    }));

    const stats = await enrichWithR2Images(records, () => pipeline);

    assert.equal(
      records[0].imageUrl,
      'https://cdn.example.com/writing-questions/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21.png',
    );
    assert.equal(records[0].sourceImageUrl, youpassUrl);
    assert.deepEqual(stats, { attempted: 1, processed: 1, failures: 0, skippedExisting: 0 });
  });

  it('counts a HEAD hit (cached:true) as skippedExisting, not processed, and still rewrites the URL', async () => {
    const youpassUrl = 'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21';
    const records = [record({ imageUrl: youpassUrl })];
    const pipeline = fakePipeline(async () => ({
      assetId: '8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21',
      cached: true,
      r2Url: 'https://cdn.example.com/writing-questions/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21.png',
    }));

    const stats = await enrichWithR2Images(records, () => pipeline);

    assert.equal(
      records[0].imageUrl,
      'https://cdn.example.com/writing-questions/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21.png',
    );
    assert.deepEqual(stats, { attempted: 1, processed: 0, failures: 0, skippedExisting: 1 });
  });

  it('keeps the original YouPass URL and counts a failure when the pipeline returns null', async () => {
    const youpassUrl = 'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21';
    const records = [record({ imageUrl: youpassUrl })];
    const pipeline = fakePipeline(async () => null);

    const stats = await enrichWithR2Images(records, () => pipeline);

    assert.equal(records[0].imageUrl, youpassUrl);
    assert.equal(records[0].sourceImageUrl, undefined);
    assert.deepEqual(stats, { attempted: 1, processed: 0, failures: 1, skippedExisting: 0 });
  });

  it('does not touch records whose imageUrl is not on cms.youpass.vn', async () => {
    const records = [record({ imageUrl: 'https://example.com/already-elsewhere.png' })];
    let pipelineBuilt = false;

    const stats = await enrichWithR2Images(records, () => {
      pipelineBuilt = true;
      return fakePipeline(async () => null);
    });

    assert.equal(records[0].imageUrl, 'https://example.com/already-elsewhere.png');
    assert.equal(pipelineBuilt, false);
    assert.deepEqual(stats, { attempted: 0, processed: 0, failures: 0, skippedExisting: 0 });
  });

  it('respects the concurrency limit (never more than N in-flight processYoupassImage calls)', async () => {
    const concurrency = 2;
    let inflight = 0;
    let maxInflight = 0;
    const records = Array.from({ length: 6 }, (_, i) =>
      record({ imageUrl: `https://cms.youpass.vn/assets/${String(i).padStart(8, '0')}-0000-0000-0000-000000000000` }),
    );

    const pipeline = fakePipeline(async () => {
      inflight += 1;
      maxInflight = Math.max(maxInflight, inflight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inflight -= 1;
      return { assetId: 'x', cached: false, r2Url: 'https://cdn.example.com/x.png' };
    });

    await enrichWithR2Images(records, () => pipeline, concurrency);

    assert.ok(maxInflight <= concurrency, `expected max inflight <= ${concurrency}, got ${maxInflight}`);
    assert.ok(maxInflight > 0);
  });
});
