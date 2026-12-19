import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { AdminUsersService } from './admin-users.service';

type FakeClerkUser = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  imageUrl: string;
  createdAt: number;
  primaryEmailAddress?: { emailAddress: string } | null;
  emailAddresses?: Array<{ emailAddress: string }>;
};

function makeConfig() {
  return {
    getOrThrow(key: string) {
      if (key === 'CLERK_SECRET_KEY') return 'sk_test';
      throw new Error(`missing ${key}`);
    },
  };
}

function makeService(opts: {
  clerkUsers?: FakeClerkUser[];
  subscriptions?: Array<Record<string, unknown>>;
  grades?: Array<Record<string, unknown>>;
  essays?: Array<Record<string, unknown>>;
  questions?: Array<Record<string, unknown>>;
  clerkQueryImpl?: (params: Record<string, unknown>) => {
    data: FakeClerkUser[];
    totalCount: number;
  };
  clerkGetUserImpl?: (userId: string) => Promise<FakeClerkUser>;
}) {
  const subscriptions = opts.subscriptions ?? [];
  const grades = opts.grades ?? [];
  const clerkUsers = opts.clerkUsers ?? [];
  const essays = opts.essays ?? [];
  const questions = opts.questions ?? [];
  const db = {
    collection(name: string) {
      if (name === 'essays') {
        return {
          async countDocuments(filter: { userId: string }) {
            return essays.filter((e) => e.userId === filter.userId).length;
          },
          async findOne(filter: { _id: ObjectId; userId: string }) {
            return (
              essays.find(
                (e) =>
                  (e._id as ObjectId).equals(filter._id) &&
                  e.userId === filter.userId,
              ) ?? null
            );
          },
          aggregate(pipeline: object[]) {
            const stages = pipeline as Array<Record<string, unknown>>;
            const match = stages.find((s) => s.$match) as
              | { $match: { userId?: string } }
              | undefined;
            const targetUserId = match?.$match?.userId;
            const matched = essays.filter((e) => e.userId === targetUserId);
            return {
              async toArray() {
                return matched.map((e) => ({
                  id: String(e._id),
                  questionSnippet: String(e.question ?? '').slice(0, 100),
                  task: e.task,
                  type: e.type,
                  overallBand: 0,
                  taskResponse: 0,
                  coherenceCohesion: 0,
                  lexicalResource: 0,
                  grammaticalRange: 0,
                  wordCount: e.wordCount,
                  submittedAt: (e.submittedAt as Date).toISOString(),
                }));
              },
            };
          },
        };
      }
      if (name === 'subscriptions') {
        return {
          find(filter: { userId: { $in: string[] } }) {
            const ids = new Set(filter.userId.$in);
            const rows = subscriptions.filter((s) => ids.has(String(s.userId)));
            return {
              async toArray() {
                return rows;
              },
            };
          },
        };
      }
      if (name === 'grading_results') {
        return {
          async findOne(filter: { essayId: ObjectId }) {
            return (
              grades.find(
                (g) =>
                  g.essayId instanceof ObjectId &&
                  (g.essayId as ObjectId).equals(filter.essayId),
              ) ?? null
            );
          },
          aggregate(pipeline: object[]) {
            // Support both enrich ($match+$sort+$group) and listMongoFirst (+$facet).
            const stages = pipeline as Array<Record<string, unknown>>;
            let rows = [...grades];

            const match = stages.find((s) => s.$match) as
              | { $match: { userId?: { $in: string[] } } }
              | undefined;
            if (match?.$match?.userId?.$in) {
              const ids = new Set(match.$match.userId.$in);
              rows = rows.filter((g) => ids.has(String(g.userId)));
            }

            // Latest per user by gradedAt desc
            const byUser = new Map<string, Record<string, unknown>>();
            const sorted = [...rows].sort((a, b) => {
              const ua = String(a.userId).localeCompare(String(b.userId));
              if (ua !== 0) return ua;
              return (
                new Date(String(b.gradedAt)).getTime() -
                new Date(String(a.gradedAt)).getTime()
              );
            });
            for (const row of sorted) {
              const id = String(row.userId);
              if (!byUser.has(id)) {
                byUser.set(id, {
                  _id: id,
                  overallBand: row.overallBand,
                  lastGradedAt: row.gradedAt,
                });
              }
            }
            let grouped = [...byUser.values()];

            const hasFacet = stages.some((s) => s.$facet);
            if (!hasFacet) {
              return {
                async toArray() {
                  return grouped;
                },
              };
            }

            const sortStage = [...stages].reverse().find((s) => s.$sort && !('$group' in (stages[stages.indexOf(s)] ?? {}))) as
              | { $sort: Record<string, number> }
              | undefined;
            // Find the post-group sort (has overallBand or lastGradedAt)
            const postGroupSort = stages.find(
              (s) =>
                s.$sort &&
                (Object.prototype.hasOwnProperty.call(s.$sort, 'overallBand') ||
                  Object.prototype.hasOwnProperty.call(s.$sort, 'lastGradedAt')),
            ) as { $sort: Record<string, number> } | undefined;

            if (postGroupSort) {
              const key = Object.keys(postGroupSort.$sort)[0]!;
              const dir = postGroupSort.$sort[key]!;
              grouped = [...grouped].sort((a, b) => {
                const av = a[key];
                const bv = b[key];
                const an =
                  av instanceof Date
                    ? av.getTime()
                    : typeof av === 'number'
                      ? av
                      : new Date(String(av)).getTime();
                const bn =
                  bv instanceof Date
                    ? bv.getTime()
                    : typeof bv === 'number'
                      ? bv
                      : new Date(String(bv)).getTime();
                return dir < 0 ? bn - an : an - bn;
              });
            }

            const facet = stages.find((s) => s.$facet) as {
              $facet: { meta: object[]; page: object[] };
            };
            const pageStages = facet.$facet.page as Array<Record<string, number>>;
            const skip = (pageStages.find((s) => s.$skip)?.$skip as number) ?? 0;
            const limit = (pageStages.find((s) => s.$limit)?.$limit as number) ?? 20;
            void sortStage;

            return {
              async toArray() {
                return [
                  {
                    meta: [{ total: grouped.length }],
                    page: grouped.slice(skip, skip + limit),
                  },
                ];
              },
            };
          },
        };
      }
      if (name === 'writing_questions') {
        return {
          async findOne(filter: { _id: ObjectId }) {
            return (
              questions.find(
                (q) =>
                  q._id instanceof ObjectId &&
                  q._id.equals(filter._id),
              ) ?? null
            );
          },
        };
      }
      throw new Error(`unexpected collection ${name}`);
    },
  };

  const service = new AdminUsersService(db as never, makeConfig() as never);

  const defaultGetUserList = (params: Record<string, unknown>) => {
    if (opts.clerkQueryImpl) return opts.clerkQueryImpl(params);

    let list = [...clerkUsers];
    if (typeof params.query === 'string' && params.query.length > 0) {
      const q = params.query.toLowerCase();
      list = list.filter((u) => {
        const email =
          u.primaryEmailAddress?.emailAddress ?? u.emailAddresses?.[0]?.emailAddress ?? '';
        const name = [u.firstName, u.lastName].filter(Boolean).join(' ');
        return (
          email.toLowerCase().includes(q) ||
          name.toLowerCase().includes(q) ||
          (u.username ?? '').toLowerCase().includes(q)
        );
      });
    }
    if (Array.isArray(params.userId)) {
      const want = new Set(params.userId as string[]);
      list = list.filter((u) => want.has(u.id));
    }
    const offset = typeof params.offset === 'number' ? params.offset : 0;
    const limit = typeof params.limit === 'number' ? params.limit : list.length;
    const page = list.slice(offset, offset + limit);
    return { data: page, totalCount: list.length };
  };

  const defaultGetUser = async (userId: string) => {
    if (opts.clerkGetUserImpl) return opts.clerkGetUserImpl(userId);
    const found = clerkUsers.find((u) => u.id === userId);
    if (!found) {
      const err = new Error('Not Found') as Error & { status: number; clerkError: true };
      err.status = 404;
      err.clerkError = true;
      throw err;
    }
    return found;
  };

  service.setClerkClientForTests({
    users: { getUserList: defaultGetUserList, getUser: defaultGetUser },
  } as never);

  return service;
}

describe('AdminUsersService', () => {
  const alice: FakeClerkUser = {
    id: 'user_alice',
    firstName: 'Alice',
    lastName: 'Nguyen',
    username: null,
    imageUrl: 'https://img/a',
    createdAt: Date.parse('2026-01-01T00:00:00.000Z'),
    primaryEmailAddress: { emailAddress: 'alice@example.com' },
  };
  const bob: FakeClerkUser = {
    id: 'user_bob',
    firstName: 'Bob',
    lastName: null,
    username: 'bobby',
    imageUrl: 'https://img/b',
    createdAt: Date.parse('2026-02-01T00:00:00.000Z'),
    emailAddresses: [{ emailAddress: 'bob@example.com' }],
  };

  it('Clerk-first list enriches plan + latest overallBand (newer grade wins)', async () => {
    const service = makeService({
      clerkUsers: [alice, bob],
      subscriptions: [
        {
          userId: 'user_alice',
          tier: 'premium',
          status: 'active',
          endDate: new Date('2099-08-01T00:00:00.000Z'),
        },
      ],
      grades: [
        {
          userId: 'user_alice',
          overallBand: 5.5,
          gradedAt: new Date('2026-07-01T00:00:00.000Z'),
        },
        {
          userId: 'user_alice',
          overallBand: 6.5,
          gradedAt: new Date('2026-07-20T00:00:00.000Z'),
        },
        {
          userId: 'user_bob',
          overallBand: 7,
          gradedAt: new Date('2026-07-10T00:00:00.000Z'),
        },
      ],
    });

    const result = await service.list({ page: 1, limit: 20, sort: 'createdAt' });
    assert.equal(result.universe, 'clerk');
    assert.equal(result.total, 2);

    const a = result.items.find((i) => i.userId === 'user_alice');
    assert.ok(a);
    assert.equal(a.overallBand, 6.5);
    assert.equal(a.lastGradedAt, '2026-07-20T00:00:00.000Z');
    assert.equal(a.plan.tier, 'premium');
    assert.equal(a.email, 'alice@example.com');

    const b = result.items.find((i) => i.userId === 'user_bob');
    assert.ok(b);
    assert.equal(b.plan.tier, 'free');
    assert.equal(b.plan.status, null);
  });

  it('applies lazy expiry in loadPlans when subscription endDate <= now', async () => {
    const expiredEnd = new Date('2026-08-01T00:00:00.000Z');
    const service = makeService({
      clerkUsers: [alice],
      subscriptions: [
        {
          userId: 'user_alice',
          tier: 'premium',
          status: 'active',
          endDate: expiredEnd,
        },
      ],
    });

    const user = await service.getUser('user_alice');
    assert.deepEqual(user.plan, {
      tier: 'free',
      status: 'expired',
      endDate: expiredEnd.toISOString(),
    });
  });

  it('never-graded users show null overallBand/lastGradedAt', async () => {
    const service = makeService({
      clerkUsers: [alice],
      grades: [],
    });
    const result = await service.list({ page: 1, limit: 20, sort: 'createdAt' });
    assert.equal(result.items[0]?.overallBand, null);
    assert.equal(result.items[0]?.lastGradedAt, null);
  });

  it('Mongo-first sort by overallBand uses graded universe', async () => {
    const service = makeService({
      clerkUsers: [alice, bob],
      grades: [
        {
          userId: 'user_alice',
          overallBand: 6,
          gradedAt: new Date('2026-07-01T00:00:00.000Z'),
        },
        {
          userId: 'user_bob',
          overallBand: 7.5,
          gradedAt: new Date('2026-07-02T00:00:00.000Z'),
        },
      ],
    });

    const result = await service.list({ page: 1, limit: 20, sort: 'overallBand' });
    assert.equal(result.universe, 'graded');
    assert.equal(result.items[0]?.userId, 'user_bob');
    assert.equal(result.items[0]?.overallBand, 7.5);
    assert.equal(result.items[1]?.userId, 'user_alice');
  });

  it('q + Mongo-sort with empty Clerk matches returns empty page', async () => {
    const service = makeService({
      clerkUsers: [alice],
      grades: [
        {
          userId: 'user_alice',
          overallBand: 6,
          gradedAt: new Date('2026-07-01T00:00:00.000Z'),
        },
      ],
    });
    const result = await service.list({
      page: 1,
      limit: 20,
      sort: 'lastGradedAt',
      q: 'nomatch',
    });
    assert.equal(result.total, 0);
    assert.equal(result.items.length, 0);
    assert.equal(result.universe, 'graded');
  });

  it('throws BadRequest when Clerk query id set exceeds cap', async () => {
    const many = Array.from({ length: 501 }, (_, i) => ({
      ...alice,
      id: `user_${i}`,
      primaryEmailAddress: { emailAddress: `u${i}@example.com` },
    }));
    const service = makeService({
      clerkUsers: many,
      grades: many.map((u) => ({
        userId: u.id,
        overallBand: 6,
        gradedAt: new Date('2026-07-01T00:00:00.000Z'),
      })),
      clerkQueryImpl: (params) => {
        // Always return oversized pages for query path
        if (params.query) {
          const offset = typeof params.offset === 'number' ? params.offset : 0;
          const limit = typeof params.limit === 'number' ? params.limit : 100;
          const slice = many.slice(offset, offset + limit);
          return { data: slice, totalCount: many.length };
        }
        return { data: [], totalCount: 0 };
      },
    });

    await assert.rejects(
      () =>
        service.list({
          page: 1,
          limit: 20,
          sort: 'overallBand',
          q: 'example.com',
        }),
      (err: unknown) => err instanceof BadRequestException,
    );
  });

  describe('getUser', () => {
    it('happy path maps Clerk user to list-item shape', async () => {
      const service = makeService({
        clerkUsers: [alice],
        subscriptions: [
          { userId: 'user_alice', tier: 'premium', status: 'active', endDate: null },
        ],
        grades: [
          {
            userId: 'user_alice',
            overallBand: 6.5,
            gradedAt: new Date('2026-07-20T00:00:00.000Z'),
          },
        ],
      });

      const user = await service.getUser('user_alice');
      assert.equal(user.userId, 'user_alice');
      assert.equal(user.email, 'alice@example.com');
      assert.equal(user.plan.tier, 'premium');
      assert.equal(user.overallBand, 6.5);
    });

    it('throws NotFound when Clerk 404s and no Mongo identity exists', async () => {
      const service = makeService({ clerkUsers: [] });
      await assert.rejects(
        () => service.getUser('user_ghost'),
        (err: unknown) => err instanceof NotFoundException,
      );
    });

    it('falls back to Mongo Anonymous profile when Clerk 404s but grades exist', async () => {
      const service = makeService({
        clerkUsers: [],
        grades: [
          {
            userId: 'user_deleted',
            overallBand: 5,
            gradedAt: new Date('2026-07-15T00:00:00.000Z'),
          },
        ],
      });

      const user = await service.getUser('user_deleted');
      assert.equal(user.displayName, 'Anonymous');
      assert.equal(user.email, null);
      assert.equal(user.overallBand, 5);
      assert.equal(user.lastGradedAt, '2026-07-15T00:00:00.000Z');
    });

    it('falls back to Mongo Anonymous profile when Clerk 404s but essays exist without grades', async () => {
      const service = makeService({
        clerkUsers: [],
        essays: [
          {
            _id: new ObjectId(),
            userId: 'user_ungraded',
            question: 'Q?',
            task: 'task2',
            type: 'opinion',
            wordCount: 200,
            submittedAt: new Date('2026-07-10T00:00:00.000Z'),
          },
        ],
      });

      const user = await service.getUser('user_ungraded');
      assert.equal(user.displayName, 'Anonymous');
      assert.equal(user.overallBand, null);
    });

    it('maps non-404 Clerk errors to BadGateway, not NotFound', async () => {
      const service = makeService({
        clerkUsers: [alice],
        clerkGetUserImpl: async () => {
          const err = new Error('Clerk unavailable') as Error & { status: number };
          err.status = 500;
          throw err;
        },
      });

      await assert.rejects(
        () => service.getUser('user_alice'),
        (err: unknown) => err instanceof BadGatewayException,
      );
    });

    it('maps status-less Clerk/network errors to BadGateway, not NotFound', async () => {
      const service = makeService({
        clerkUsers: [alice],
        clerkGetUserImpl: async () => {
          throw new TypeError('fetch failed');
        },
      });

      await assert.rejects(
        () => service.getUser('user_alice'),
        (err: unknown) => err instanceof BadGatewayException,
      );
    });
  });

  describe('listSubmissions / getSubmission', () => {
    const essayId = new ObjectId();
    const targetEssay = {
      _id: essayId,
      userId: 'user_target',
      question: 'Some question about climate change and its effects?',
      task: 'task2',
      type: 'opinion',
      wordCount: 260,
      submittedAt: new Date('2026-07-05T00:00:00.000Z'),
    };

    it('lists submissions scoped to the target userId', async () => {
      const service = makeService({
        essays: [targetEssay, { ...targetEssay, _id: new ObjectId(), userId: 'other' }],
      });

      const result = await service.listSubmissions('user_target', 1, 10);
      assert.equal(result.total, 1);
      assert.equal(result.items[0]?.id, essayId.toHexString());
    });

    it('returns submission detail for the owning user with null questionImageUrl when essay has no questionId', async () => {
      const service = makeService({ essays: [targetEssay] });
      const detail = await service.getSubmission('user_target', essayId.toHexString());
      assert.equal(detail.id, essayId.toHexString());
      assert.equal(detail.questionImageUrl, null);
    });

    it('resolves questionImageUrl from writing_questions when essay.questionId is a valid ObjectId', async () => {
      const questionId = new ObjectId();
      const service = makeService({
        essays: [{ ...targetEssay, questionId: questionId.toHexString() }],
        questions: [
          {
            _id: questionId,
            imageUrl: 'https://cms.writebuddy.io.vn/writing-questions/chart.png',
          },
        ],
      });
      const detail = await service.getSubmission('user_target', essayId.toHexString());
      assert.equal(
        detail.questionImageUrl,
        'https://cms.writebuddy.io.vn/writing-questions/chart.png',
      );
    });

    it('returns null questionImageUrl when essay.questionId does not match a question or is not a valid ObjectId', async () => {
      const missingQuestionId = new ObjectId();
      const serviceMissing = makeService({
        essays: [{ ...targetEssay, questionId: missingQuestionId.toHexString() }],
        questions: [],
      });
      const missingDetail = await serviceMissing.getSubmission(
        'user_target',
        essayId.toHexString(),
      );
      assert.equal(missingDetail.questionImageUrl, null);

      const serviceCustom = makeService({
        essays: [{ ...targetEssay, questionId: 'custom' }],
        questions: [],
      });
      const customDetail = await serviceCustom.getSubmission(
        'user_target',
        essayId.toHexString(),
      );
      assert.equal(customDetail.questionImageUrl, null);
    });
    it('throws NotFound when submission belongs to a different user', async () => {
      const service = makeService({ essays: [targetEssay] });
      await assert.rejects(
        () => service.getSubmission('someone_else', essayId.toHexString()),
        (err: unknown) => err instanceof NotFoundException,
      );
    });
  });
});
