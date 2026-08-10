import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { processOne } from './remove-youpass-watermarks-batch';
import type { ImagePipeline, ProcessYoupassImageResult } from '../writing-question-crawler/image-watermark-pipeline';

function unimplemented(name: string) {
  return async () => {
    throw new Error(`${name} should not be called directly by processOne`);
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

interface FakeUpdate {
  filter: Record<string, unknown>;
  update: { $set: Record<string, unknown> };
}

function fakeDb() {
  const updates: FakeUpdate[] = [];
  const db = {
    collection: () => ({
      updateOne: async (filter: Record<string, unknown>, update: { $set: Record<string, unknown> }) => {
        updates.push({ filter, update });
        return { matchedCount: 1 };
      },
    }),
  };
  return { db, updates };
}

describe('remove-youpass-watermarks-batch processOne', () => {
  it('uploads via the shared pipeline and sets imageUrl + sourceImageUrl on the doc', async () => {
    const id = new ObjectId();
    const youpassUrl = 'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21';
    const { db, updates } = fakeDb();
    const pipeline = fakePipeline(async () => ({
      assetId: '8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21',
      cached: false,
      r2Url: 'https://cdn.example.com/writing-questions/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21.png',
    }));

    const result = await processOne({ _id: id, imageUrl: youpassUrl }, db as never, pipeline);

    assert.equal(result, 'ok');
    assert.equal(updates.length, 1);
    assert.deepEqual(updates[0].filter, { _id: id });
    assert.equal(
      updates[0].update.$set.imageUrl,
      'https://cdn.example.com/writing-questions/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21.png',
    );
    assert.equal(updates[0].update.$set.sourceImageUrl, youpassUrl);
  });

  it('is idempotent: a HEAD hit (cached:true) still updates the Mongo doc without re-uploading', async () => {
    const id = new ObjectId();
    const youpassUrl = 'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21';
    const { db, updates } = fakeDb();
    const pipeline = fakePipeline(async () => ({
      assetId: '8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21',
      cached: true,
      r2Url: 'https://cdn.example.com/writing-questions/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21.png',
    }));

    const result = await processOne({ _id: id, imageUrl: youpassUrl }, db as never, pipeline);

    assert.equal(result, 'ok');
    assert.equal(updates.length, 1);
    assert.equal(
      updates[0].update.$set.imageUrl,
      'https://cdn.example.com/writing-questions/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21.png',
    );
  });

  it('returns "error" and does not touch Mongo when the pipeline fails', async () => {
    const id = new ObjectId();
    const { db, updates } = fakeDb();
    const pipeline = fakePipeline(async () => null);

    const result = await processOne(
      { _id: id, imageUrl: 'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21' },
      db as never,
      pipeline,
    );

    assert.equal(result, 'error');
    assert.equal(updates.length, 0);
  });
});
