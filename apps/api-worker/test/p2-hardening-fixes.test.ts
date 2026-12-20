import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createD1Client,
  essays,
  orders,
  submissionShares,
  toUtcIso24,
  transactions,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import type { EventsQueueMessage } from '../src/queues/queue-types';
import { activateOrderAtomically } from '../src/services/payment-activation';
import { reserveSlots } from '../src/services/quota-atomic';
import { clearGradingTables } from './grading-test-helpers';

const FIXED_DATE = new Date('2026-12-20T03:00:00.000Z');
const FIXED_ISO = toUtcIso24(FIXED_DATE);

describe('Phase 01b/01c P2 Hardening Fixes', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
    const db = createD1Client(env.DB, 'first-primary');
    await db.delete(submissionShares);
    await db.delete(transactions);
    await db.delete(orders);
  });

  it('P2-1: shared-submissions returns 500 (not 400 ZodError) on corrupt stored data', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(essays).values({
      id: 'dddddddddddddddddddddddd',
      userId: 'owner_1',
      task: 'INVALID_TASK',
      type: 'opinion',
      submittedAt: FIXED_ISO,
      content: 'hi',
      question: 'q',
      wordCount: 1,
    });
    await db.insert(submissionShares).values({
      id: 'sh_1',
      shareToken: 'tok_corrupt_1',
      submissionId: 'dddddddddddddddddddddddd',
      userId: 'owner_1',
      status: 'active',
      createdAt: FIXED_ISO,
      updatedAt: FIXED_ISO,
    });

    const app = createApp({ verifyClerkToken: async () => ({ sub: 'viewer_1' }) });
    const res = await app.fetch(
      new Request('http://localhost/shared-submissions/tok_corrupt_1', {
        headers: { Authorization: 'Bearer v1' },
      }),
      env as WorkerEnv,
    );
    expect(res.status).toBe(500);
  });

  it('P2-2: reserveSlots forwards optional freeDailyLimit to resolveDailyCapForUser', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const r = await reserveSlots(db, 'user_custom_cap', 1, undefined, FIXED_DATE, 5);
    expect(r.allowed).toBe(true);
    expect(r.total).toBe(5);
    expect(r.remaining).toBe(4);
  });

  it('P2-3: telemetry stream-reads body capped at 2049 bytes and cancels chunked payload with 413', async () => {
    const app = createApp({ verifyClerkToken: async () => ({ sub: 'viewer_1' }) });
    let streamCancelled = false;
    let chunksEmitted = 0;
    const chunkedStream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunksEmitted += 1;
        controller.enqueue(new Uint8Array(1024).fill(0x61));
      },
      cancel() {
        streamCancelled = true;
      },
    });

    const res = await app.fetch(
      new Request('http://localhost/telemetry/wait-event', {
        method: 'POST',
        headers: { Authorization: 'Bearer v1', 'Content-Type': 'application/json' },
        body: chunkedStream,
        // @ts-expect-error duplex required by Fetch spec for streaming request bodies
        duplex: 'half',
      }),
      env as WorkerEnv,
    );
    expect(res.status).toBe(413);
    expect(streamCancelled).toBe(true);
    expect(chunksEmitted).toBeLessThanOrEqual(3);
  });

  it('P2-4: payment-activation manual_review guard prevents duplicate ops alerts', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const alerts: EventsQueueMessage[] = [];
    const payEnv = {
      ...env,
      EVENTS_QUEUE: { send: async (m: EventsQueueMessage) => { alerts.push(m); } } as unknown as Queue<EventsQueueMessage>,
    } as WorkerEnv;

    await db.insert(orders).values({
      id: 'ord_done',
      userId: 'user_p',
      orderCode: 'WB999',
      amount: 99000,
      tier: 'pro',
      period: 'monthly',
      status: 'completed',
      expiresAt: FIXED_ISO,
      completedAt: FIXED_ISO,
      createdAt: FIXED_ISO,
    });
    await db.insert(transactions).values({
      id: 'txn_dup',
      sepayId: 'sepay_dup_1',
      amount: 99000,
      status: 'received',
      transactionDate: FIXED_ISO,
      rawPayloadJson: '{}',
      updatedAt: FIXED_ISO,
    });

    const orderArg = { id: 'ord_done', userId: 'user_p', orderCode: 'WB999', amount: 99000, tier: 'pro', period: 'monthly' };
    expect(await activateOrderAtomically(db, payEnv, 'sepay_dup_1', orderArg, FIXED_DATE, FIXED_ISO)).toBe('order_already_completed');
    expect(await activateOrderAtomically(db, payEnv, 'sepay_dup_1', orderArg, FIXED_DATE, FIXED_ISO)).toBe('order_already_completed');
    expect(alerts.filter((a) => a.type === 'ops.alert')).toHaveLength(1);
  });
});
