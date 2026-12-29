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
import { fakeEmailBinding, sendError } from './email-test-helpers';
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

  it('recomputes stats, sends once, enforces 10/day cap & opt-out, retries transient and records permanent failures', async () => {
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

    let failure: Error | null = null;
    const { binding, sent } = fakeEmailBinding(() => failure);
    const queueEnv = {
      ...env,
      WEB_APP_ORIGIN: 'https://writebuddy.vn',
      EMAIL: binding,
      EMAIL_FROM: 'noreply@writebuddy.io.vn',
    } as WorkerEnv;

    const msg: EventsQueueMessage = {
      type: 'grading.completed',
      userId: 'user_q1',
      mode: 'single',
      sendKey: essayId,
      deepLinkSubmissionId: essayId,
      overallBand: 7,
    };

    // 1. Transient failure -> releases daily slot & pending lock, retries message.
    failure = sendError('E_INTERNAL_SERVER_ERROR');
    const t1 = createBatch([msg]);
    await handleEventsQueueBatch(t1.batch, queueEnv, {
      now: () => FIXED_DATE,
      getUserEmail: async () => 'u1@example.com',
    });
    expect(t1.retried).toEqual([0]);
    expect((await db.select().from(gradingEmailSends)).length).toBe(0);
    expect((await db.select().from(gradingEmailDailyCounters))[0]?.count ?? 0).toBe(0);

    // 2. Retry succeeds -> sends email once + updates user_progress_stats.
    failure = null;
    const t2 = createBatch([msg, msg]);
    await handleEventsQueueBatch(t2.batch, queueEnv, {
      now: () => FIXED_DATE,
      getUserEmail: async () => 'u1@example.com',
    });
    expect(t2.acked).toEqual([0, 1]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ from: 'noreply@writebuddy.io.vn', to: 'u1@example.com' });
    expect(sent[0]?.html).toContain(`https://writebuddy.vn/submissions/${essayId}`);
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
      getUserEmail: async () => 'u1@example.com',
    });
    expect(t3.acked).toEqual([0]);
    expect(sent).toHaveLength(1);

    // 4. A failure of the message itself is acked and recorded with its code.
    await db.delete(gradingEmailDailyCounters);
    failure = sendError('E_RECIPIENT_SUPPRESSED');
    const failedKey = 'dddddddddddddddddddddddd';
    const permanent = createBatch([{ ...msg, sendKey: failedKey }]);
    await handleEventsQueueBatch(permanent.batch, queueEnv, {
      now: () => FIXED_DATE,
      getUserEmail: async () => 'u1@example.com',
    });
    expect(permanent.acked).toEqual([0]);
    const [failedRow] = await db
      .select()
      .from(gradingEmailSends)
      .where(eq(gradingEmailSends.sendKey, failedKey));
    expect(failedRow).toMatchObject({ status: 'failed', errorMessage: 'Email E_RECIPIENT_SUPPRESSED' });
    failure = null;

    // 5. Opt-out user_settings.email_grading_pdf = 0 skips email.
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
      getUserEmail: async () => 'u1@example.com',
    });
    expect(t4.acked).toEqual([0]);
    expect(sent).toHaveLength(1);
  });
});
