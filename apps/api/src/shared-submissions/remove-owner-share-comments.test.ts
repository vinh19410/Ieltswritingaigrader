import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { removeOwnerShareComments } from './remove-owner-share-comments';

describe('removeOwnerShareComments', () => {
  it('reports matching owner comments without deleting during dry-run', async () => {
    const ownerCommentIds = [new ObjectId(), new ObjectId()];
    const ctx = createContext(ownerCommentIds);

    const result = await removeOwnerShareComments(ctx.db, false);

    assert.deepEqual(result, {
      matchedCount: 2,
      deletedCount: 0,
      applied: false,
    });
    assert.equal(ctx.deleteCalls.length, 0);
    assertOwnerMatchPipeline(ctx.pipeline);
  });

  it('deletes only ids selected by the owner-comment aggregation', async () => {
    const ownerCommentIds = [new ObjectId(), new ObjectId()];
    const ctx = createContext(ownerCommentIds);

    const result = await removeOwnerShareComments(ctx.db, true);

    assert.deepEqual(result, {
      matchedCount: 2,
      deletedCount: 2,
      applied: true,
    });
    assert.equal(ctx.deleteCalls.length, 1);
    assert.deepEqual(
      ctx.deleteCalls[0]?._id.$in.map((id) => id.toHexString()),
      ownerCommentIds.map((id) => id.toHexString()),
    );
  });
});

function createContext(ownerCommentIds: ObjectId[]) {
  let pipeline: Record<string, unknown>[] = [];
  const deleteCalls: Array<{ _id: { $in: ObjectId[] } }> = [];
  const db = {
    collection(name: string) {
      assert.equal(name, 'share_comments');
      return {
        aggregate(nextPipeline: Record<string, unknown>[]) {
          pipeline = nextPipeline;
          return {
            async toArray() {
              return ownerCommentIds.map((_id) => ({ _id }));
            },
          };
        },
        async deleteMany(filter: { _id: { $in: ObjectId[] } }) {
          deleteCalls.push(filter);
          return { deletedCount: filter._id.$in.length };
        },
      };
    },
  };

  return {
    db: db as never,
    deleteCalls,
    get pipeline() {
      return pipeline;
    },
  };
}

function assertOwnerMatchPipeline(pipeline: Record<string, unknown>[]): void {
  assert.deepEqual(pipeline, [
    {
      $lookup: {
        from: 'submission_shares',
        localField: 'shareId',
        foreignField: '_id',
        as: 'share',
      },
    },
    { $unwind: '$share' },
    {
      $match: {
        $expr: { $eq: ['$commenterUserId', '$share.ownerUserId'] },
      },
    },
    { $project: { _id: 1 } },
  ]);
}
