import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { SharedSubmissionsService } from './shared-submissions.service';

describe('SharedSubmissionsService', () => {
  it('enables share, rotates token on re-enable, and keeps comments on shareId', async () => {
    const essayId = new ObjectId();
    const ctx = createContext({ essayId, ownerId: 'owner-1' });
    const service = ctx.service;

    const enabled = await service.setOwnerShareEnabled('owner-1', essayId.toHexString(), true);
    assert.equal(enabled.enabled, true);
    assert.ok(enabled.shareToken);
    const firstToken = enabled.shareToken!;

    const again = await service.setOwnerShareEnabled('owner-1', essayId.toHexString(), true);
    assert.equal(again.shareToken, firstToken);

    await service.createComment(firstToken, 'viewer-1', {
      content: 'Nice essay',
      identityMode: 'anonymous',
    });

    const disabled = await service.setOwnerShareEnabled('owner-1', essayId.toHexString(), false);
    assert.equal(disabled.enabled, false);

    await assert.rejects(
      () => service.getSharedSubmission(firstToken),
      (err: Error) => err.name === 'NotFoundException' || /not found/i.test(err.message),
    );

    const reenabled = await service.setOwnerShareEnabled('owner-1', essayId.toHexString(), true);
    assert.equal(reenabled.enabled, true);
    assert.notEqual(reenabled.shareToken, firstToken);

    const list = await service.listComments(reenabled.shareToken!, 'viewer-1', 1, 20);
    assert.equal(list.items.length, 1);
    assert.equal(list.items[0]?.content, 'Nice essay');
  });

  it('maps shared grading without submissionId and hides incomplete rewrite cache', async () => {
    const essayId = new ObjectId();
    const ctx = createContext({
      essayId,
      ownerId: 'owner-1',
      grading: {
        overallBand: 6.5,
        taskResponse: criterion(),
        coherenceCohesion: criterion(),
        lexicalResource: criterion(),
        grammaticalRange: criterion(),
        errors: [],
        fullEssayRewrite: 'Improved body',
        improvedEssayCollocations: [{ phrase: 'x', phonetic: '/x/', meaningVi: 'y' }],
        userId: 'owner-1',
        submissionId: essayId.toHexString(),
      },
    });
    const enabled = await ctx.service.setOwnerShareEnabled('owner-1', essayId.toHexString(), true);
    const shared = await ctx.service.getSharedSubmission(enabled.shareToken!);
    const json = JSON.stringify(shared);
    assert.equal(json.includes('submissionId'), false);
    assert.equal(json.includes('ownerUserId'), false);
    assert.equal(json.includes('"userId"'), false);
    assert.equal(shared.gradingResult?.fullEssayRewrite, undefined);
  });

  it('forbids non-authors including owner from deleting others comments', async () => {
    const essayId = new ObjectId();
    const ctx = createContext({ essayId, ownerId: 'owner-1' });
    const enabled = await ctx.service.setOwnerShareEnabled('owner-1', essayId.toHexString(), true);
    const comment = await ctx.service.createComment(enabled.shareToken!, 'viewer-1', {
      content: 'from viewer',
      identityMode: 'anonymous',
    });

    await assert.rejects(
      () => ctx.service.deleteComment(enabled.shareToken!, 'owner-1', comment.id),
      (err: Error) => /only delete your own/i.test(err.message),
    );

    await ctx.service.deleteComment(enabled.shareToken!, 'viewer-1', comment.id);
    const list = await ctx.service.listComments(enabled.shareToken!, 'viewer-1', 1, 20);
    assert.equal(list.items.length, 0);
  });

  it('allows owner to create, update, and delete own anonymous and public comments', async () => {
    const essayId = new ObjectId();
    const ctx = createContext({ essayId, ownerId: 'owner-1' });
    const enabled = await ctx.service.setOwnerShareEnabled('owner-1', essayId.toHexString(), true);
    const token = enabled.shareToken!;

    const anonymous = await ctx.service.createComment(token, 'owner-1', {
      content: 'Owner self-review',
      identityMode: 'anonymous',
    });
    assert.equal(anonymous.content, 'Owner self-review');
    assert.equal(anonymous.identityMode, 'anonymous');
    assert.equal(anonymous.isMine, true);

    const updated = await ctx.service.updateComment(token, 'owner-1', anonymous.id, {
      content: 'Owner self-review revised',
    });
    assert.equal(updated.content, 'Owner self-review revised');
    assert.equal(updated.isMine, true);

    const listed = await ctx.service.listComments(token, 'owner-1', 1, 20);
    assert.equal(listed.items.length, 1);
    assert.equal(listed.items[0]?.isMine, true);
    assert.equal(listed.items[0]?.content, 'Owner self-review revised');

    await ctx.service.deleteComment(token, 'owner-1', anonymous.id);
    const afterDelete = await ctx.service.listComments(token, 'owner-1', 1, 20);
    assert.equal(afterDelete.items.length, 0);

    const publicComment = await ctx.service.createComment(token, 'owner-1', {
      content: 'Owner public note',
      identityMode: 'public',
    });
    assert.equal(publicComment.identityMode, 'public');
    assert.equal(publicComment.isMine, true);
    assert.equal(publicComment.displayName, 'Ada Lovelace');
    assert.equal(publicComment.avatarUrl, 'https://img.clerk.com/a.png');

    await ctx.service.deleteComment(token, 'owner-1', publicComment.id);
    const cleaned = await ctx.service.listComments(token, 'owner-1', 1, 20);
    assert.equal(cleaned.items.length, 0);
  });

  it('fails public comment when clerk identity cannot be resolved', async () => {
    const essayId = new ObjectId();
    const ctx = createContext({ essayId, ownerId: 'owner-1', clerkError: true });
    const enabled = await ctx.service.setOwnerShareEnabled('owner-1', essayId.toHexString(), true);
    await assert.rejects(
      () =>
        ctx.service.createComment(enabled.shareToken!, 'viewer-1', {
          content: 'hello',
          identityMode: 'public',
        }),
      (err: Error) => /Unable to resolve public identity/i.test(err.message),
    );
  });

  it('returns 404 for wrong owner on share state', async () => {
    const essayId = new ObjectId();
    const ctx = createContext({ essayId, ownerId: 'owner-1' });
    await assert.rejects(
      () => ctx.service.getOwnerShareState('other', essayId.toHexString()),
      (err: Error) => /not found/i.test(err.message),
    );
  });
});

function criterion() {
  return {
    band: 6.5,
    description: 'ok',
    strengths: ['s'],
    weaknesses: ['w'],
    suggestions: ['s'],
  };
}

function createContext(opts: {
  essayId: ObjectId;
  ownerId: string;
  grading?: Record<string, unknown>;
  clerkError?: boolean;
}) {
  const shares: Array<Record<string, unknown>> = [];
  const comments: Array<Record<string, unknown>> = [];
  const essays = [
    {
      _id: opts.essayId,
      userId: opts.ownerId,
      content: 'Essay text',
      question: 'Prompt',
      task: 'task2',
      type: 'agree or disagree',
      wordCount: 250,
      submittedAt: new Date('2026-07-01T00:00:00.000Z'),
    },
  ];
  const gradingResults = opts.grading
    ? [{ essayId: opts.essayId, ...opts.grading }]
    : [
        {
          essayId: opts.essayId,
          overallBand: 6.5,
          taskResponse: criterion(),
          coherenceCohesion: criterion(),
          lexicalResource: criterion(),
          grammaticalRange: criterion(),
          errors: [],
        },
      ];

  const db = {
    collection(name: string) {
      if (name === 'essays') {
        return {
          findOne: async (filter: { _id?: ObjectId; userId?: string }) =>
            essays.find(
              (e) =>
                e._id.equals(filter._id as ObjectId) &&
                (filter.userId === undefined || e.userId === filter.userId),
            ) ?? null,
        };
      }
      if (name === 'grading_results') {
        return {
          findOne: async (filter: { essayId?: ObjectId }) =>
            gradingResults.find((g) => (g.essayId as ObjectId).equals(filter.essayId as ObjectId)) ??
            null,
        };
      }
      if (name === 'submission_shares') {
        return {
          findOne: async (filter: Record<string, unknown>) => {
            return (
              shares.find((s) => {
                if (filter.submissionId instanceof ObjectId) {
                  return (s.submissionId as ObjectId).equals(filter.submissionId);
                }
                if (typeof filter.shareToken === 'string') {
                  return s.shareToken === filter.shareToken && s.status === filter.status;
                }
                return false;
              }) ?? null
            );
          },
          insertOne: async (doc: Record<string, unknown>) => {
            if (shares.some((s) => (s.submissionId as ObjectId).equals(doc.submissionId as ObjectId))) {
              const err = new Error('dup') as Error & { code: number };
              err.code = 11000;
              throw err;
            }
            shares.push(doc);
            return { insertedId: doc._id };
          },
          findOneAndUpdate: async (
            filter: Record<string, unknown>,
            update: { $set: Record<string, unknown> },
            _opts?: unknown,
          ) => {
            const idx = shares.findIndex((s) => {
              if (filter._id instanceof ObjectId && !(s._id as ObjectId).equals(filter._id)) return false;
              if (filter.status && s.status !== filter.status) return false;
              return true;
            });
            if (idx < 0) return null;
            shares[idx] = { ...shares[idx], ...update.$set };
            return shares[idx];
          },
        };
      }
      if (name === 'share_comments') {
        return {
          insertOne: async (doc: Record<string, unknown>) => {
            comments.push(doc);
            return { insertedId: doc._id };
          },
          find: (_filter: Record<string, unknown>) => ({
            sort: () => ({
              skip: () => ({
                limit: () => ({
                  toArray: async () =>
                    comments
                      .filter((c) => (c.shareId as ObjectId).equals(_filter.shareId as ObjectId))
                      .sort(
                        (a, b) =>
                          (b.createdAt as Date).getTime() - (a.createdAt as Date).getTime(),
                      ),
                }),
              }),
            }),
          }),
          countDocuments: async (filter: { shareId: ObjectId }) =>
            comments.filter((c) => (c.shareId as ObjectId).equals(filter.shareId)).length,
          findOne: async (filter: { _id?: ObjectId; shareId?: ObjectId }) =>
            comments.find(
              (c) =>
                (c._id as ObjectId).equals(filter._id as ObjectId) &&
                (c.shareId as ObjectId).equals(filter.shareId as ObjectId),
            ) ?? null,
          findOneAndUpdate: async (
            filter: { _id?: ObjectId; commenterUserId?: string },
            update: { $set: Record<string, unknown> },
          ) => {
            const idx = comments.findIndex(
              (c) =>
                (c._id as ObjectId).equals(filter._id as ObjectId) &&
                c.commenterUserId === filter.commenterUserId,
            );
            if (idx < 0) return null;
            comments[idx] = { ...comments[idx], ...update.$set };
            return comments[idx];
          },
          deleteOne: async (filter: { _id?: ObjectId; commenterUserId?: string }) => {
            const idx = comments.findIndex(
              (c) =>
                (c._id as ObjectId).equals(filter._id as ObjectId) &&
                c.commenterUserId === filter.commenterUserId,
            );
            if (idx < 0) return { deletedCount: 0 };
            comments.splice(idx, 1);
            return { deletedCount: 1 };
          },
        };
      }
      throw new Error(`Unexpected collection ${name}`);
    },
  };

  const configService = {
    getOrThrow(key: string) {
      if (key === 'CLERK_SECRET_KEY') return 'sk_test';
      throw new Error(`missing ${key}`);
    },
  };

  const service = new SharedSubmissionsService(db as never, configService as never);
  (service as unknown as { clerkClient: { users: { getUser: (id: string) => Promise<unknown> } } }).clerkClient =
    {
      users: {
        async getUser(id: string) {
          if (opts.clerkError) throw new Error('clerk down');
          return {
            id,
            firstName: 'Ada',
            lastName: 'Lovelace',
            username: null,
            imageUrl: 'https://img.clerk.com/a.png',
          };
        },
      },
    };

  return { service, shares, comments };
}
