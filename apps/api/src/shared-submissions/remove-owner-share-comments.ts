import type { Db, ObjectId } from 'mongodb';

const COMMENTS = 'share_comments';
const SHARES = 'submission_shares';

export type RemoveOwnerShareCommentsResult = {
  matchedCount: number;
  deletedCount: number;
  applied: boolean;
};

export async function removeOwnerShareComments(
  db: Db,
  apply: boolean,
): Promise<RemoveOwnerShareCommentsResult> {
  const comments = db.collection(COMMENTS);
  const ownerCommentIds = await comments
    .aggregate<{ _id: ObjectId }>([
      {
        $lookup: {
          from: SHARES,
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
    ])
    .toArray();

  if (!apply || ownerCommentIds.length === 0) {
    return {
      matchedCount: ownerCommentIds.length,
      deletedCount: 0,
      applied: apply,
    };
  }

  const result = await comments.deleteMany({
    _id: { $in: ownerCommentIds.map((comment) => comment._id) },
  });

  return {
    matchedCount: ownerCommentIds.length,
    deletedCount: result.deletedCount,
    applied: true,
  };
}
