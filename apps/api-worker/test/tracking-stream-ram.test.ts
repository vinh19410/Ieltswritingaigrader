import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authUsers, createD1Client, essays, gradingResults, userProgressStats } from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import { handleEventsQueueBatch } from '../src/queues/events-consumer';
import type { EventsQueueMessage } from '../src/queues/queue-types';
import { makeMockBatch } from './payment-test-helpers';
import { breakD1 } from './test-helpers';
import { authHeaders, clearUserTables, makeUserTestDeps } from './user-test-helpers';

const FIXED_NOW = '2026-12-20T09:00:00.000Z';

function spySelectSqlAndBatch(baseDb: D1Database) {
  const selectSqls: string[] = [];
  let batchCalls = 0;

  const wrap = <T extends object>(target: T): T =>
    new Proxy(target, {
      get(obj, prop, receiver) {
        if (prop === 'withSession') {
          return (mode?: string) => {
            const fn = Reflect.get(obj, prop, receiver) as ((m?: string) => object) | undefined;
            return fn ? wrap(fn.call(obj, mode)) : wrap(obj);
          };
        }
        if (prop === 'prepare') {
          return (query: string) => {
            if (/^\s*SELECT\b/i.test(query)) selectSqls.push(query);
            const fn = Reflect.get(obj, prop, receiver) as (q: string) => unknown;
            return fn.call(obj, query);
          };
        }
        if (prop === 'batch') {
          return (...args: unknown[]) => {
            batchCalls += 1;
            const fn = Reflect.get(obj, prop, receiver) as (...a: unknown[]) => unknown;
            return fn.apply(obj, args);
          };
        }
        const value = Reflect.get(obj, prop, receiver);
        return typeof value === 'function' ? value.bind(obj) : value;
      },
    });

  return { selectSqls, getBatchCalls: () => batchCalls, db: wrap(baseDb) };
}

async function seedHeavyGradingRows(dbBinding: D1Database, userId: string, count: number) {
  const heavyResultJson = JSON.stringify({ pad: 'X'.repeat(40_000) }); // ~40 KB/row -> ~48 MB for 1,200 rows
  const baseMs = Date.parse('2026-01-01T00:00:00.000Z');
  const CHUNK = 50;

  for (let start = 0; start < count; start += CHUNK) {
    const end = Math.min(start + CHUNK, count);
    const stmts: D1PreparedStatement[] = [];
    for (let i = start; i < end; i++) {
      const ts = new Date(baseMs + i * 60_000).toISOString();
      const id = `row_${String(i).padStart(4, '0')}`;
      const band = i === 0 ? 5.0 : i === count - 1 ? 7.5 : 6.0;
      const errCount = i < count / 2 ? 4 : 2; // 50% error reduction
      const errSummary = JSON.stringify([
        {
          category: 'grammar',
          count: errCount,
          examples: Array.from({ length: errCount }, () => ({ criterion: 'grammaticalRange' })),
        },
      ]);
      stmts.push(
        dbBinding
          .prepare(
            'INSERT INTO essays (id, user_id, task, type, submitted_at, content, question, word_count) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)',
          )
          .bind(`e_${id}`, userId, 'task2', 'opinion', ts, 'c', 'q', 260),
      );
      stmts.push(
        dbBinding
          .prepare(
            'INSERT INTO grading_results (id, user_id, essay_id, task, overall_band, tr_band, cc_band, lr_band, gr_band, error_summary_json, result_json, graded_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)',
          )
          .bind(`g_${id}`, userId, `e_${id}`, 'task2', band, band, band, band, band, errSummary, heavyResultJson, ts),
      );
    }
    await dbBinding.batch(stmts);
  }
}

describe('TrackingStats <5MB streaming (1,200 x 40KB rows) & events-consumer batch/retry/ack', () => {
  beforeEach(async () => {
    await clearUserTables(env.DB);
  });

  it('streams 1,200 rows (~48MB result_json) with 0 result_json reads, >=6 keyset pages, dedupe, and 1 db.batch()', async () => {
    await seedHeavyGradingRows(env.DB, 'user_1', 1200);

    const { selectSqls, getBatchCalls, db: spiedDb } = spySelectSqlAndBatch(env.DB);
    // Duplicate user_1 twice + empty user_2 in same batch
    const { batch, acked, retried } = makeMockBatch([
      { type: 'tracking.recompute', userId: 'user_1' },
      { type: 'tracking.recompute', userId: 'user_1' },
      { type: 'tracking.recompute', userId: 'user_2' },
    ]);

    await handleEventsQueueBatch(
      batch,
      { ...env, DB: spiedDb },
      { now: () => new Date(FIXED_NOW) },
    );

    expect(acked.sort()).toEqual([0, 1, 2]);
    expect(retried).toEqual([]);
    // Exactly 1 db.batch() for ALL users in the queue batch
    expect(getBatchCalls()).toBe(1);
    // 0 queries touch result_json; >=6 keyset pages for 1,200 rows at LIMIT 200
    expect(selectSqls.some((q) => /result_json/i.test(q))).toBe(false);
    const keysetQueries = selectSqls.filter((q) => /grading_results/i.test(q));
    expect(keysetQueries.length).toBeGreaterThanOrEqual(7); // 6 full pages + 1 terminal empty page for user_1

    const db = createD1Client(env.DB, 'first-primary');
    const [u1Stats] = await db.select().from(userProgressStats).where(eq(userProgressStats.userId, 'user_1'));
    expect(u1Stats?.firstBand).toBe(5.0);
    expect(u1Stats?.overallBand).toBe(7.5);
    expect(u1Stats?.bandImprovement).toBe(2.5);
    const parsed1 = JSON.parse(u1Stats!.statsJson) as Record<string, unknown>;
    expect(parsed1.totalSubmissions).toBe(1200);
    expect(parsed1.errorReduction).toBe(50);
    expect((parsed1.bandHistory as unknown[]).length).toBe(100);
    const criteria = parsed1.criteriaProgress as Array<{ submissions: unknown[] }>;
    expect(criteria.every((c) => c.submissions.length === 5)).toBe(true);

    // Empty 0-row user writes 0 in NOT NULL cols & null in statsJson.overallBand -> GET returns null
    const [u2Stats] = await db.select().from(userProgressStats).where(eq(userProgressStats.userId, 'user_2'));
    expect(u2Stats?.overallBand).toBe(0);
    const app = createApp(makeUserTestDeps({ now: () => new Date(FIXED_NOW) }));
    const progressRes = await app.request('/tracking/progress', { headers: authHeaders('tok-u2') }, env);
    expect((await progressRes.json()) as { overallBand: number | null }).toMatchObject({ overallBand: null, totalSubmissions: 0 });
  }, 30_000);

  it('handles payment.receipt Idempotency-Key + retry on 429/5xx + ack on 4xx/missing email, and discord allowed_mentions', async () => {
    const fetchCalls: Array<{ url: string; headers: Headers; body: string }> = [];
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      const body = String(init?.body ?? '');
      fetchCalls.push({ url, headers, body });

      if (url.includes('resend.com')) {
        if (headers.get('Idempotency-Key') === 'payment-receipt:ord_ok') {
          return new Response(JSON.stringify({ id: 'email_1' }), { status: 200 });
        }
        if (headers.get('Idempotency-Key') === 'payment-receipt:ord_429') {
          return new Response('rate limited', { status: 429 });
        }
        return new Response('bad request', { status: 400 });
      }
      if (body.includes('TRANSIENT_DISCORD')) {
        return new Response('err', { status: 503 });
      }
      return new Response('', { status: 204 });
    });

    const getUserEmail = vi.fn(async (userId: string) =>
      userId === 'user_no_email' ? null : `${userId}@example.com`,
    );

    const { batch, acked, retried } = makeMockBatch([
      { type: 'payment.receipt', userId: 'u_ok', orderId: 'ord_ok', orderCode: 'WBOK234567', amount: 59000, tier: 'premium', period: 'monthly' },
      { type: 'payment.receipt', userId: 'u_429', orderId: 'ord_429', orderCode: 'WB42923456', amount: 59000, tier: 'premium', period: 'monthly' },
      { type: 'payment.receipt', userId: 'u_400', orderId: 'ord_400', orderCode: 'WB40023456', amount: 59000, tier: 'premium', period: 'monthly' },
      { type: 'payment.receipt', userId: 'user_no_email', orderId: 'ord_no_em', orderCode: 'WBNOE23456', amount: 59000, tier: 'premium', period: 'monthly' },
      { type: 'discord.welcome', content: '[NEW USER] hello @everyone' },
      { type: 'ops.alert', level: 'error', title: 'TRANSIENT_DISCORD', details: 'check' },
    ]);

    await handleEventsQueueBatch(
      batch,
      { ...env, RESEND_API_KEY: 're_test_key', DISCORD_WEBHOOK_URL: 'https://discord.example/api/webhooks/secret-tok' },
      { fetchFn, getUserEmail },
    );

    expect(acked.sort()).toEqual([0, 2, 3, 4]);
    expect(retried.sort()).toEqual([1, 5]);

    const okCall = fetchCalls.find((c) => c.headers.get('Idempotency-Key') === 'payment-receipt:ord_ok');
    expect(okCall?.body).toContain('WBOK234567');
    const discordCall = fetchCalls.find((c) => c.url.includes('discord.example') && c.body.includes('[NEW USER]'));
    expect(JSON.parse(discordCall!.body)).toMatchObject({ allowed_mentions: { parse: [] } });
  });

  it('reads receipt emails from auth_users: acks unknown users and retries when D1 fails', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.delete(authUsers);
    await db.insert(authUsers).values({
      id: 'u_real',
      name: 'Real',
      email: 'real@example.com',
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    });
    const sentMails: Array<{ to: string; from: string }> = [];
    const fetchFn = async (_url: RequestInfo | URL, init?: RequestInit) => {
      sentMails.push(JSON.parse(String(init?.body)) as { to: string; from: string });
      return Response.json({ id: 'email_1' });
    };
    const receipt = (userId: string): EventsQueueMessage => ({
      type: 'payment.receipt', userId, orderId: `ord_${userId}`, orderCode: 'WBOK234567', amount: 59000, tier: 'premium', period: 'monthly',
    });
    const mailEnv = { ...env, RESEND_API_KEY: 're_test_key', RESEND_FROM_EMAIL: '' };

    const healthy = makeMockBatch([receipt('u_real'), receipt('u_unknown')]);
    await handleEventsQueueBatch(healthy.batch, mailEnv, { fetchFn });
    expect(healthy.acked).toEqual([0, 1]);
    expect(healthy.retried).toEqual([]);
    expect(sentMails.map(({ to, from }) => ({ to, from }))).toEqual([
      { to: 'real@example.com', from: 'noreply@writebuddy.io.vn' },
    ]);

    const outage = makeMockBatch([receipt('u_real')]);
    await handleEventsQueueBatch(
      outage.batch,
      { ...mailEnv, DB: breakD1(env.DB, /auth_users/) },
      { fetchFn },
    );
    expect(outage.acked).toEqual([]);
    expect(outage.retried).toEqual([0]);
    expect(sentMails).toHaveLength(1);
  });
});
