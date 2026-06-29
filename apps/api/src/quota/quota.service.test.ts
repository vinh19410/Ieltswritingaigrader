import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { QuotaService } from './quota.service';
import { FREE_DAILY_GRADING_LIMIT } from './quota.constants';

describe('QuotaService', () => {
  it('reserves multiple slots atomically', async () => {
    const collection = createCollectionStub({
      findOneAndUpdate: async (filter: unknown, update: unknown, options: unknown) => {
        collection.findOneAndUpdateArgs = { filter, options, update };
        return { count: 2 };
      },
    });
    const service = new QuotaService(createDbStub(collection));

    const result = await service.reserveSlots('user-1', 2);

    assert.equal(result.allowed, true);
    assert.equal(result.remaining, FREE_DAILY_GRADING_LIMIT - 2);
    assert.deepEqual(collection.findOneAndUpdateArgs?.filter, {
      userId: 'user-1',
      date: result.dateKey,
      count: { $lte: FREE_DAILY_GRADING_LIMIT - 2 },
    });
    assert.deepEqual(collection.findOneAndUpdateArgs?.update, {
      $inc: { count: 2 },
      $setOnInsert: { createdAt: collection.findOneAndUpdateArgs?.update.$setOnInsert.createdAt },
    });
  });

  it('maps duplicate-key reservation races to quota denial', async () => {
    const collection = createCollectionStub({
      findOneAndUpdate: async () => {
        throw { code: 11000 };
      },
    });
    const service = new QuotaService(createDbStub(collection));

    const result = await service.reserveSlots('user-1', 2);

    assert.equal(result.allowed, false);
    assert.equal(result.remaining, 0);
  });

  it('releases a specific reservation date without underflowing count', async () => {
    const collection = createCollectionStub();
    const service = new QuotaService(createDbStub(collection));

    await service.releaseSlots('user-1', 2, '2026-06-28');

    assert.deepEqual(collection.updateOneArgs?.filter, {
      userId: 'user-1',
      date: '2026-06-28',
      count: { $gt: 0 },
    });
    assert.deepEqual(collection.updateOneArgs?.update, [
      {
        $set: {
          count: { $max: [0, { $subtract: ['$count', 2] }] },
        },
      },
    ]);
  });
});

type CollectionStub = {
  findOneAndUpdateArgs?: { filter: any; options: any; update: any };
  updateOneArgs?: { filter: any; update: any };
  findOneAndUpdate: (filter: unknown, update: unknown, options: unknown) => Promise<unknown>;
  updateOne: (filter: unknown, update: unknown) => Promise<unknown>;
};

function createCollectionStub(overrides: Partial<CollectionStub> = {}): CollectionStub {
  const collection: CollectionStub = {
    findOneAndUpdate: async (filter, update, options) => {
      collection.findOneAndUpdateArgs = { filter, options, update };
      return null;
    },
    updateOne: async (filter, update) => {
      collection.updateOneArgs = { filter, update };
      return {};
    },
    ...overrides,
  };

  return collection;
}

function createDbStub(collection: CollectionStub) {
  return {
    collection: () => collection,
  } as never;
}
