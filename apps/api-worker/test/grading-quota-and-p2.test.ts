import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, gradingJobs } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { getQuotaForUser, reserveSlots } from '../src/services/quota-atomic';
import { compensateFailedGradingJob } from '../src/workflows/grading-compensation';
import type { GradingWorkflowParams } from '../src/workflows/grading-types';
import { executeGradingWorkflow } from '../src/workflows/grading-workflow';
import {
  buildValidTask2AiJson,
  clearGradingTables,
  createMockStepRunner,
  SAMPLE_ESSAY_TEXT,
} from './grading-test-helpers';

const AUTH = { Authorization: 'Bearer tok_qp2', 'Content-Type': 'application/json' };

describe('Grading quota 429, sync 503 refund, Idempotency-Key kind scoping & completed guard', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  it('returns 429 QUOTA_EXCEEDED with resetAt + headers and refunds quota immediately on 503 workflow launch error', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await reserveSlots(db, 'user_q429', 3, 3);

    const app = createApp({
      verifyClerkToken: async (tok) => ({ sub: tok === 'tok_503' ? 'user_503' : 'user_q429' }),
      createGradingWorkflow: async () => { throw new Error('Workflows API down'); },
    });

    const essayBody = JSON.stringify({
      essay: { content: SAMPLE_ESSAY_TEXT, question: 'Q', task: 'task2', type: 'opinion' },
    });

    const res429 = await app.fetch(
      new Request('http://localhost/grading', {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'q-429' },
        body: essayBody,
      }),
      env as WorkerEnv,
    );
    expect(res429.status).toBe(429);
    expect(res429.headers.get('X-RateLimit-Limit')).toBe('3');
    expect(res429.headers.get('X-RateLimit-Remaining')).toBe('0');
    expect(res429.headers.get('X-RateLimit-Reset')).toBeTruthy();
    expect((await res429.json()) as Record<string, unknown>).toMatchObject({
      code: 'QUOTA_EXCEEDED',
      resetAt: expect.any(String),
    });

    const res503 = await app.fetch(
      new Request('http://localhost/grading', {
        method: 'POST',
        headers: { Authorization: 'Bearer tok_503', 'Content-Type': 'application/json', 'Idempotency-Key': 'wf-503' },
        body: essayBody,
      }),
      env as WorkerEnv,
    );
    expect(res503.status).toBe(503);
    expect((await getQuotaForUser(db, 'user_503')).remaining).toBe(3);
  });

  it('P2-1 & P2-2: scopes Idempotency-Key by kind and never overwrites a completed job in compensation', async () => {
    const launched: GradingWorkflowParams[] = [];
    const app = createApp({
      verifyClerkToken: async () => ({ sub: 'user_p2' }),
      createGradingWorkflow: async ({ params }) => { launched.push(params); },
    });

    const singleRes = await app.fetch(
      new Request('http://localhost/grading', {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'shared-raw-key' },
        body: JSON.stringify({
          essay: { content: SAMPLE_ESSAY_TEXT, question: 'Q', task: 'task2', type: 'opinion' },
        }),
      }),
      env as WorkerEnv,
    );
    expect(singleRes.status).toBe(202);
    const singleJob = (await singleRes.json()) as { jobId: string };

    const out = await executeGradingWorkflow(launched[0]!, env as WorkerEnv, createMockStepRunner().step, {
      gradeWithOpenAi: async () => ({
        content: buildValidTask2AiJson(),
        finishReason: 'stop',
        usage: { model: 'gpt-6-luna', promptTokens: 200, completionTokens: 100, totalTokens: 300 },
      }),
    });
    expect(out.status).toBe('completed');

    // Same raw Idempotency-Key on /rewrite must create a NEW job (kind-scoped).
    const rwRes = await app.fetch(
      new Request(`http://localhost/grading/${out.essayId}/rewrite`, {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'shared-raw-key' },
      }),
      env as WorkerEnv,
    );
    expect(rwRes.status).toBe(202);
    const rwJob = (await rwRes.json()) as { jobId: string };
    expect(rwJob.jobId).not.toBe(singleJob.jobId);

    // P2-2: Calling compensateFailedGradingJob on an already completed job must be a no-op.
    const comp = await compensateFailedGradingJob(launched[0]!, 'LATE_ERR', 'late', env as WorkerEnv);
    expect(comp).toEqual({ released: false, releasedSlots: 0 });
    const db = createD1Client(env.DB, 'first-primary');
    const row = (await db.select().from(gradingJobs).where(eq(gradingJobs.id, singleJob.jobId)))[0]!;
    expect(row.status).toBe('completed');
    expect((await getQuotaForUser(db, 'user_p2')).remaining).toBe(2);
  });
});
