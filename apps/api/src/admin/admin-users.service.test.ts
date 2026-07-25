import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException } from '@nestjs/common';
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
  clerkQueryImpl?: (params: Record<string, unknown>) => {
    data: FakeClerkUser[];
    totalCount: number;
  };
}) {
  const subscriptions = opts.subscriptions ?? [];
  const grades = opts.grades ?? [];
  const clerkUsers = opts.clerkUsers ?? [];

  const db = {
    collection(name: string) {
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

  service.setClerkClientForTests({
    users: { getUserList: defaultGetUserList },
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
          endDate: new Date('2026-08-01T00:00:00.000Z'),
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
});
