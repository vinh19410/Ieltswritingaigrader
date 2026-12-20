import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createD1Client,
  essays,
  gradingEmailDailyCounters,
  gradingEmailSends,
  gradingResults,
  toUtcIso24,
  userProgressStats,
  userSettings,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { handleEventsQueueBatch } from '../src/queues/events-consumer';
import { GRADING_EMAIL_DAILY_LIMIT } from '../src/queues/grading-email-service';
import type { EventsQueueMessage } from '../src/queues/queue-types';
import { clearGradingTables } from './grading-test-helpers';

const FIXED_DATE = new Date('2026-12-20T03:00:00.000Z');
const FIXED_ISO = toUtcIso24(FIXED_DATE);

function createBatch(messages: EventsQueueMessage[]) {
  const acked: number[] = [];
  const retried: number[] = [];
  const batch = {
    queue: 'writebuddy-events-staging',
    messages: messages.map((body, idx) => ({
      id: `m_${idx}`,
      timestamp: FIXED_DATE,
      body,
      attempts: 1,
      ack: () => acked.push(idx),
      retry: () => retried.push(idx),
    })),
    ackAll: () => undefined,
    retryAll: () => undefined,
  } as unknown as MessageBatch<EventsQueueMessage>;
  return { batch, acked, retried };
}

describe('grading.completed queue & grading-email-service', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  it('recomputes stats, sends Resend with Idempotency-Key, dedupes, enforces 10/day cap, opt-out & transient retry', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const essayId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    await db.insert(essays).values({
      id: essayId,
      userId: 'user_q1',
      task: 'task2',
      type: 'opinion',
      submittedAt: FIXED_ISO,
      content: 'essay content',
      question: 'question',
      wordCount: 260,
    });
    await db.insert(gradingResults).values({
      id: 'gr_q1',
      userId: 'user_q1',
      essayId,
      task: 'task2',
      overallBand: 7,
      trBand: 7,
      ccBand: 7,
      lrBand: 7,
      grBand: 7,
      errorSummaryJson: '{}',
      resultJson: '{}',
      gradedAt: FIXED_ISO,
    });

    const resendKeys: string[] = [];
    const queueEnv = {
      ...env,
      WEB_APP_ORIGIN: 'https://writebuddy.vn',
      RESEND_API_KEY: 're_test_123',
    } as WorkerEnv;

    const msg: EventsQueueMessage = {
      type: 'grading.completed',
      userId: 'user_q1',
      mode: 'single',
      sendKey: essayId,
      deepLinkSubmissionId: essayId,
      overallBand: 7,
    };

    // 1. Transient 503 -> releases daily slot & pending lock, retries message.
    const t1 = createBatch([msg]);
    await handleEventsQueueBatch(t1.batch, queueEnv, {
      now: () => FIXED_DATE,
      getClerkUserEmail: async () => 'u1@example.com',
      fetchFn: async () => new Response('down', { status: 503 }),
    });
    expect(t1.retried).toEqual([0]);
    expect((await db.select().from(gradingEmailSends)).length).toBe(0);
    expect((await db.select().from(gradingEmailDailyCounters))[0]?.count ?? 0).toBe(0);

    // 2. Retry succeeds -> sends email once with Idempotency-Key + updates user_progress_stats.
    const t2 = createBatch([msg, msg]);
    await handleEventsQueueBatch(t2.batch, queueEnv, {
      now: () => FIXED_DATE,
      getClerkUserEmail: async () => 'u1@example.com',
      fetchFn: async (_url, init) => {
        const headers = new Headers(init?.headers);
        resendKeys.push(headers.get('Idempotency-Key') ?? '');
        return new Response(JSON.stringify({ id: 're_msg_1' }), { status: 200 });
      },
    });
    expect(t2.acked).toEqual([0, 1]);
    expect(resendKeys).toEqual([`grading-email:${essayId}`]);
    const stats = await db.select().from(userProgressStats).where(eq(userProgressStats.userId, 'user_q1'));
    expect(stats[0]?.overallBand).toBe(7);

    // 3. Daily cap (10/day) blocks 11th email.
    await db
      .update(gradingEmailDailyCounters)
      .set({ count: GRADING_EMAIL_DAILY_LIMIT })
      .where(eq(gradingEmailDailyCounters.userId, 'user_q1'));
    const t3 = createBatch([{ ...msg, sendKey: 'bbbbbbbbbbbbbbbbbbbbbbbb' }]);
    await handleEventsQueueBatch(t3.batch, queueEnv, {
      now: () => FIXED_DATE,
      getClerkUserEmail: async () => 'u1@example.com',
      fetchFn: async () => {
        resendKeys.push('SHOULD_NOT_SEND');
        return new Response('{}', { status: 200 });
      },
    });
    expect(t3.acked).toEqual([0]);
    expect(resendKeys).toHaveLength(1);

    // 4. Opt-out user_settings.email_grading_pdf = 0 skips email.
    await db.insert(userSettings).values({
      userId: 'user_q1',
      emailGradingPdf: 0,
      onboardingCompleted: 1,
      updatedAt: FIXED_ISO,
    });
    await db
      .update(gradingEmailDailyCounters)
      .set({ count: 0 })
      .where(eq(gradingEmailDailyCounters.userId, 'user_q1'));
    const t4 = createBatch([{ ...msg, sendKey: 'cccccccccccccccccccccccc' }]);
    await handleEventsQueueBatch(t4.batch, queueEnv, {
      now: () => FIXED_DATE,
      getClerkUserEmail: async () => 'u1@example.com',
      fetchFn: async () => {
        resendKeys.push('OPT_OUT_FAIL');
        return new Response('{}', { status: 200 });
      },
    });
    expect(t4.acked).toEqual([0]);
    expect(resendKeys).toHaveLength(1);
  });
});
