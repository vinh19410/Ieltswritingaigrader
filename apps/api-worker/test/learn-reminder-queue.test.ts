import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, learnDrafts, learnLessons, learnReminders } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { handleEventsQueueBatch } from '../src/queues/events-consumer';
import type { EventsQueueMessage } from '../src/queues/queue-types';
import { fakeEmailBinding, sendError } from './email-test-helpers';
import { makeMockBatch } from './payment-test-helpers';
import { clearUserTables } from './user-test-helpers';

const ASKED_AT = '2026-12-20T00:00:00.000Z';
const REMIND_AT = '2026-12-21T05:00:00.000Z';
const message: EventsQueueMessage = { type: 'learn.reminder', userId: 'user_1', remindAt: REMIND_AT };

function setup(fail?: Parameters<typeof fakeEmailBinding>[0], envOverrides: Partial<WorkerEnv> = {}) {
  const { binding, sent } = fakeEmailBinding(fail);
  const queued: Array<{ body: unknown; delaySeconds?: number }> = [];
  const queue = {
    send: async (body: unknown, options?: { delaySeconds?: number }) => {
      queued.push({ body, delaySeconds: options?.delaySeconds });
    },
  };
  const testEnv = {
    ...env,
    EMAIL: binding,
    EMAIL_FROM: 'noreply@example.com',
    WEB_APP_ORIGIN: 'https://app.example.com',
    EVENTS_QUEUE: queue,
    ...envOverrides,
  } as unknown as WorkerEnv;
  const deliver = async (at: string, body: EventsQueueMessage = message, email: string | null = 'lan@example.com') => {
    const batch = makeMockBatch([body]);
    await handleEventsQueueBatch(batch.batch, testEnv, {
      now: () => new Date(at),
      getUserEmail: async () => email,
    });
    return batch;
  };
  return { sent, queued, deliver };
}

describe('learn.reminder queue', () => {
  const db = () => createD1Client(env.DB, 'first-primary');

  beforeEach(async () => {
    await clearUserTables(env.DB);
    await db().insert(learnReminders).values({ userId: 'user_1', remindAt: REMIND_AT, requestedAt: ASKED_AT, lastSentAt: null });
  });

  it('passes an early message on for the time that is left, 12 hours at most', async () => {
    const { sent, queued, deliver } = setup();
    expect((await deliver('2026-12-20T12:00:00.000Z')).acked).toEqual([0]);
    await deliver('2026-12-21T04:59:30.000Z');
    expect(queued).toEqual([
      { body: message, delaySeconds: 43_200 },
      { body: message, delaySeconds: 30 },
    ]);
    expect(sent).toEqual([]);
  });

  it('sends one email even when the message is delivered twice', async () => {
    const { sent, deliver } = setup();
    await deliver(REMIND_AT);
    await deliver(REMIND_AT);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe('lan@example.com');
    expect(sent[0]?.html).toContain('https://app.example.com/learn');
  });

  it('drops the message of a time the learner has changed or cancelled', async () => {
    const { sent, queued, deliver } = setup();
    await deliver(REMIND_AT, { ...message, remindAt: '2026-12-21T00:00:00.000Z' } as EventsQueueMessage);
    await db().delete(learnReminders);
    await deliver(REMIND_AT);
    expect(sent).toEqual([]);
    expect(queued).toEqual([]);
  });

  it('stays quiet when the learner has studied since asking', async () => {
    const { sent, deliver } = setup();
    await db().insert(learnLessons).values({ userId: 'user_1', lessonId: '1.2', completedAt: '2026-12-20T09:00:00.000Z' });
    expect((await deliver(REMIND_AT)).acked).toEqual([0]);
    expect(sent).toEqual([]);
  });

  it('stays quiet when the learner has handed in a draft since asking', async () => {
    const { sent, deliver } = setup();
    await db().insert(learnDrafts).values({
      id: 'draft_1', userId: 'user_1', taskId: 'c1', draftNo: 1, content: 'Text', paraphrasesJson: '[]', wordCount: 1,
      quotaDateKey: '2026-12-20', createdAt: '2026-12-20T09:00:00.000Z',
    });
    await deliver(REMIND_AT);
    expect(sent).toEqual([]);
  });

  it('gives up on a reminder that comes hours late', async () => {
    const { sent, deliver } = setup();
    expect((await deliver('2026-12-21T07:30:00.000Z')).acked).toEqual([0]);
    expect(sent).toEqual([]);
  });

  it('does not count a reminder as sent where email is switched off', async () => {
    const { sent, deliver } = setup(undefined, { EMAIL_FROM: undefined });
    expect((await deliver(REMIND_AT)).acked).toEqual([0]);
    expect(sent).toEqual([]);
    expect(await db().select().from(learnReminders)).toMatchObject([{ remindAt: null, lastSentAt: null }]);
  });

  it('keeps the time of the last real email when the learner has no address', async () => {
    const lastSentAt = '2026-12-19T05:00:00.000Z';
    await db().update(learnReminders).set({ lastSentAt });
    const { sent, deliver } = setup();
    expect((await deliver(REMIND_AT, message, null)).acked).toEqual([0]);
    expect(sent).toEqual([]);
    expect(await db().select().from(learnReminders)).toMatchObject([{ remindAt: null, lastSentAt }]);
  });

  it('tries again after a passing failure', async () => {
    let isDown = true;
    const { sent, deliver } = setup(() => (isDown ? sendError('E_INTERNAL_SERVER_ERROR') : null));
    expect((await deliver(REMIND_AT)).retried).toEqual([0]);
    isDown = false;
    expect((await deliver(REMIND_AT)).acked).toEqual([0]);
    expect(sent).toHaveLength(1);
  });
});
