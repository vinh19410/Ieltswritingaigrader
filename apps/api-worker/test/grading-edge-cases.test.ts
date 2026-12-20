import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { aiUsageLogs, createD1Client } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import type { EventsQueueMessage, GradingCompletedQueueMessage } from '../src/queues/queue-types';
import { getQuotaForUser } from '../src/services/quota-atomic';
import { runPersistResultStep } from '../src/workflows/grading-persist';
import type { GradingWorkflowParams } from '../src/workflows/grading-types';
import { executeGradingWorkflow } from '../src/workflows/grading-workflow';
import {
  buildValidTask2AiJson,
  clearGradingTables,
  createMockStepRunner,
  SAMPLE_ESSAY_TEXT,
} from './grading-test-helpers';

const AUTH = { Authorization: 'Bearer tok_ec1', 'Content-Type': 'application/json' };
const TASK1_TEXT =
  'The bar chart compares energy consumption across five countries between 2010 and 2020 with clear upward trends.';

function buildValidTask1AiJson(): string {
  const base = JSON.parse(buildValidTask2AiJson('The bar chart compares')) as Record<string, unknown>;
  return JSON.stringify({ ...base, errors: [] });
}

describe('full_test parallel execution & partial Task 2 refund (P1-3, P2-3)', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  it('grades both tasks in parallel via Promise.allSettled (quotaCost = 2)', async () => {
    const launched: GradingWorkflowParams[] = [];
    const app = createApp({
      verifyClerkToken: async () => ({ sub: 'user_ft_par' }),
      createGradingWorkflow: async ({ params }) => { launched.push(params); },
    });
    const fullTestPayload = {
      essays: {
        task1: { content: TASK1_TEXT, question: 'Chart Q', task: 'task1', type: 'bar chart' },
        task2: { content: SAMPLE_ESSAY_TEXT, question: 'Essay Q', task: 'task2', type: 'opinion' },
      },
    };

    const res = await app.fetch(
      new Request('http://localhost/grading/full-test', {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'ft-both-ok' },
        body: JSON.stringify(fullTestPayload),
      }),
      env as WorkerEnv,
    );
    expect(res.status).toBe(202);
    const db = createD1Client(env.DB, 'first-primary');
    expect((await getQuotaForUser(db, 'user_ft_par')).remaining).toBe(1);

    let inFlight = 0;
    let maxInFlight = 0;
    let releaseBarrier!: () => void;
    const barrier = new Promise<void>((resolve) => { releaseBarrier = resolve; });

    const out = await executeGradingWorkflow(launched[0]!, env as WorkerEnv, createMockStepRunner().step, {
      gradeWithOpenAi: async ({ essay }) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        if (inFlight === 2) releaseBarrier();
        await barrier;
        inFlight -= 1;
        return {
          content: essay.task === 'task1' ? buildValidTask1AiJson() : buildValidTask2AiJson(),
          finishReason: 'stop',
          usage: { model: 'gpt-6-luna', promptTokens: 200, completionTokens: 100, totalTokens: 300 },
        };
      },
    });
    expect(out.status).toBe('completed');
    expect(maxInFlight).toBe(2);
  });

  it('handles partial Task 2 failure: atomic 1-slot refund (no double refund), ai_usage_logs error, email overallBand=undefined', async () => {
    const launched: GradingWorkflowParams[] = [];
    const app = createApp({
      verifyClerkToken: async () => ({ sub: 'user_ft_part' }),
      createGradingWorkflow: async ({ params }) => { launched.push(params); },
    });
    const fullTestPayload = {
      essays: {
        task1: { content: TASK1_TEXT, question: 'Chart Q', task: 'task1', type: 'bar chart' },
        task2: { content: SAMPLE_ESSAY_TEXT, question: 'Essay Q', task: 'task2', type: 'opinion' },
      },
    };

    const res = await app.fetch(
      new Request('http://localhost/grading/full-test', {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'ft-partial' },
        body: JSON.stringify(fullTestPayload),
      }),
      env as WorkerEnv,
    );
    expect(res.status).toBe(202);
    const db = createD1Client(env.DB, 'first-primary');
    expect((await getQuotaForUser(db, 'user_ft_part')).remaining).toBe(1);

    const queued: EventsQueueMessage[] = [];
    const queueEnv = {
      ...env,
      EVENTS_QUEUE: { send: async (m: EventsQueueMessage) => { queued.push(m); } } as unknown as Queue<EventsQueueMessage>,
    } as WorkerEnv;

    const partialParams = launched[0]!;
    const out = await executeGradingWorkflow(partialParams, queueEnv, createMockStepRunner().step, {
      gradeWithOpenAi: async ({ essay }) => {
        if (essay.task === 'task2') throw new Error('Upstream Task 2 timeout');
        return {
          content: buildValidTask1AiJson(),
          finishReason: 'stop',
          usage: { model: 'gpt-6-luna', promptTokens: 200, completionTokens: 100, totalTokens: 300 },
        };
      },
    });
    expect(out.status).toBe('completed');
    expect((await getQuotaForUser(db, 'user_ft_part')).remaining).toBe(2);

    const logs = await db.select().from(aiUsageLogs).where(eq(aiUsageLogs.userId, 'user_ft_part'));
    expect(logs.some((l) => l.referenceId === `${partialParams.jobId}:task2` && l.error?.includes('Upstream Task 2 timeout'))).toBe(true);

    const emailEvent = queued.find((m) => m.type === 'grading.completed') as GradingCompletedQueueMessage;
    expect(emailEvent).toBeDefined();
    expect(emailEvent.overallBand).toBeUndefined();

    // Retry of persist-result must NOT double-refund (quota_released is already 1).
    await runPersistResultStep(
      partialParams,
      {
        kind: 'full_test',
        sessionId: out.essayId!,
        task1EssayId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
        task2EssayId: 'bbbbbbbbbbbbbbbbbbbbbbbb',
        task1: fullTestPayload.essays.task1 as never,
        task2: fullTestPayload.essays.task2 as never,
      },
      { kind: 'full_test', task1Graded: null, task2Graded: null, task2Error: 'Task 2 grading failed.' },
      env as WorkerEnv,
    );
    expect((await getQuotaForUser(db, 'user_ft_part')).remaining).toBe(2);
  });
});
