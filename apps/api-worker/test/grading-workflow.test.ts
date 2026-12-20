import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, essays, gradingJobs, gradingResults } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import type { EventsQueueMessage } from '../src/queues/queue-types';
import { getQuotaForUser } from '../src/services/quota-atomic';
import { compensateFailedGradingJob } from '../src/workflows/grading-compensation';
import type { GradingWorkflowParams } from '../src/workflows/grading-types';
import { executeGradingWorkflow } from '../src/workflows/grading-workflow';
import {
  buildValidTask2AiJson,
  clearGradingTables,
  createD1StepSpy,
  createMockStepRunner,
  SAMPLE_ESSAY_TEXT,
} from './grading-test-helpers';

const AUTH_HEADERS = {
  Authorization: 'Bearer tok_u1',
  'Content-Type': 'application/json',
};

describe('GradingWorkflow core invariants & POST /grading', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  it('enforces Idempotency-Key replay (0 extra quota), 0 D1 calls in Step 2, 1 db.batch() in Step 3, and GET /grading/jobs/:id', async () => {
    const launched: GradingWorkflowParams[] = [];
    const app = createApp({
      verifyClerkToken: async (tok) => ({ sub: tok === 'tok_u2' ? 'user_other' : 'user_g1' }),
      createGradingWorkflow: async ({ params }) => {
        launched.push(params);
      },
    });

    const essayPayload = {
      essay: {
        content: SAMPLE_ESSAY_TEXT,
        question: 'Discuss benefits and challenges of online education.',
        task: 'task2' as const,
        type: 'discussion' as const,
      },
    };

    const noKeyRes = await app.fetch(
      new Request('http://localhost/grading', {
        method: 'POST',
        headers: AUTH_HEADERS,
        body: JSON.stringify(essayPayload),
      }),
      env as WorkerEnv,
    );
    expect(noKeyRes.status).toBe(400);

    const first = await app.fetch(
      new Request('http://localhost/grading', {
        method: 'POST',
        headers: { ...AUTH_HEADERS, 'Idempotency-Key': 'idem-single-1' },
        body: JSON.stringify(essayPayload),
      }),
      env as WorkerEnv,
    );
    expect(first.status).toBe(202);
    expect(first.headers.get('X-RateLimit-Remaining')).toBe('2');
    const firstJson = (await first.json()) as { jobId: string; status: string };

    // Replay same Idempotency-Key: same jobId, 0 extra quota deducted, workflow not re-launched.
    const replay = await app.fetch(
      new Request('http://localhost/grading', {
        method: 'POST',
        headers: { ...AUTH_HEADERS, 'Idempotency-Key': 'idem-single-1' },
        body: JSON.stringify(essayPayload),
      }),
      env as WorkerEnv,
    );
    expect(replay.status).toBe(202);
    expect((await replay.json()) as { jobId: string }).toMatchObject({ jobId: firstJson.jobId });
    expect(launched).toHaveLength(1);

    const db = createD1Client(env.DB, 'first-primary');
    expect((await getQuotaForUser(db, 'user_g1')).remaining).toBe(2);

    const queuedEvents: EventsQueueMessage[] = [];
    const runner = createMockStepRunner();
    const spy = createD1StepSpy(
      {
        ...env,
        EVENTS_QUEUE: { send: async (m: EventsQueueMessage) => { queuedEvents.push(m); } } as unknown as Queue<EventsQueueMessage>,
      } as WorkerEnv,
      runner.getCurrentStep,
    );

    const outcome = await executeGradingWorkflow(launched[0]!, spy.env, runner.step, {
      gradeWithOpenAi: async () => ({
        content: buildValidTask2AiJson(),
        finishReason: 'stop',
        usage: { model: 'gpt-6-luna', promptTokens: 400, completionTokens: 200, totalTokens: 600 },
      }),
    });

    expect(outcome.status).toBe('completed');
    expect(outcome.essayId).toMatch(/^[a-f0-9]{24}$/u);
    // Binding Ruling #1: ZERO D1 calls during Step 2 (call-openai)!
    expect(spy.callsByStep['call-openai']).toBeUndefined();
    expect(runner.steps.find((s) => s.name === 'call-openai')?.retries).toBe(0);
    // Step 3 uses exactly 1 atomic db.batch().
    expect(spy.callsByStep['persist-result']?.batch).toBe(1);

    const storedRes = await db.select().from(gradingResults).where(eq(gradingResults.essayId, outcome.essayId!));
    expect(storedRes[0]).toMatchObject({ trBand: 7, ccBand: 6, lrBand: 7, grBand: 6, overallBand: 6.5 });
    expect(JSON.parse(storedRes[0]!.errorSummaryJson)).toMatchObject({
      categories: { 'Subject-Verb Agreement': 1 },
    });
    expect(queuedEvents).toHaveLength(1);
    expect(queuedEvents[0]!.type).toBe('grading.completed');

    // Poll job as owner -> 200 reconstructed GradingResponse; cross-user -> 404.
    const pollOk = await app.fetch(
      new Request(`http://localhost/grading/jobs/${firstJson.jobId}`, { headers: { Authorization: 'Bearer tok_u1' } }),
      env as WorkerEnv,
    );
    expect(pollOk.status).toBe(200);
    const pollBody = (await pollOk.json()) as { status: string; result: { submissionId: string; overallBand: number } };
    expect(pollBody.status).toBe('completed');
    expect(pollBody.result.submissionId).toBe(outcome.essayId);
    expect(pollBody.result.overallBand).toBe(6.5);

    const pollOther = await app.fetch(
      new Request(`http://localhost/grading/jobs/${firstJson.jobId}`, { headers: { Authorization: 'Bearer tok_u2' } }),
      env as WorkerEnv,
    );
    expect(pollOther.status).toBe(404);
  });

  it('enforces OpenAI maxRetries: 0 on 500 and refunds quota AT MOST ONCE on double compensation', async () => {
    const launched: GradingWorkflowParams[] = [];
    const app = createApp({
      verifyClerkToken: async () => ({ sub: 'user_fail' }),
      createGradingWorkflow: async ({ params }) => { launched.push(params); },
    });

    await app.fetch(
      new Request('http://localhost/grading', {
        method: 'POST',
        headers: { ...AUTH_HEADERS, 'Idempotency-Key': 'idem-fail-1' },
        body: JSON.stringify({
          essay: { content: SAMPLE_ESSAY_TEXT, question: 'Topic Q', task: 'task2', type: 'opinion' },
        }),
      }),
      env as WorkerEnv,
    );

    let openAiFetchCalls = 0;
    const runner = createMockStepRunner();
    const outcome = await executeGradingWorkflow(
      launched[0]!,
      { ...env, OPENAI_API_KEY: 'sk-test-fake', OPENAI_BASE_URL: 'https://mock.openai.local/v1' } as WorkerEnv,
      runner.step,
      {
        fetchFn: async () => {
          openAiFetchCalls += 1;
          return new Response(JSON.stringify({ error: { message: 'Upstream 500' } }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        },
      },
    );

    expect(outcome.status).toBe('failed');
    expect(openAiFetchCalls).toBe(1); // maxRetries: 0 confirmed!

    const db = createD1Client(env.DB, 'first-primary');
    expect((await getQuotaForUser(db, 'user_fail')).remaining).toBe(3);

    // Double compensation must be a no-op (quota_released already 1).
    const secondComp = await compensateFailedGradingJob(launched[0]!, 'DUP', 'dup', env as WorkerEnv);
    expect(secondComp.released).toBe(false);
    expect((await getQuotaForUser(db, 'user_fail')).remaining).toBe(3);

    const jobRow = await db.select().from(gradingJobs).where(eq(gradingJobs.id, launched[0]!.jobId));
    expect(jobRow[0]).toMatchObject({ status: 'failed', quotaReleased: 1 });
    expect((await db.select().from(essays)).length).toBe(0);
  });
});
