import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { getQuotaForUser } from '../src/services/quota-atomic';
import type { GradingWorkflowParams } from '../src/workflows/grading-types';
import { executeGradingWorkflow } from '../src/workflows/grading-workflow';
import {
  buildValidTask2AiJson,
  buildValidTask2RewriteJson,
  clearGradingTables,
  createMockStepRunner,
  SAMPLE_ESSAY_TEXT,
} from './grading-test-helpers';

const AUTH_U1 = { Authorization: 'Bearer tok_rw1', 'Content-Type': 'application/json' };
const AUTH_U2 = { Authorization: 'Bearer tok_rw2', 'Content-Type': 'application/json' };

describe('POST /grading/:submissionId/rewrite + cache replay & ownership', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  it('verifies ownership (404 cross-user on real submission), costs 0 quota, and replays cache', async () => {
    const launched: GradingWorkflowParams[] = [];
    const app = createApp({
      verifyClerkToken: async (tok) => ({ sub: tok === 'tok_rw2' ? 'user_other' : 'user_rw1' }),
      createGradingWorkflow: async ({ params }) => { launched.push(params); },
    });

    const missingRes = await app.fetch(
      new Request('http://localhost/grading/000000000000000000000001/rewrite', {
        method: 'POST',
        headers: { ...AUTH_U1, 'Idempotency-Key': 'rw-404' },
      }),
      env as WorkerEnv,
    );
    expect(missingRes.status).toBe(404);

    await app.fetch(
      new Request('http://localhost/grading', {
        method: 'POST',
        headers: { ...AUTH_U1, 'Idempotency-Key': 'rw-seed' },
        body: JSON.stringify({
          essay: { content: SAMPLE_ESSAY_TEXT, question: 'Online education.', task: 'task2', type: 'opinion' },
        }),
      }),
      env as WorkerEnv,
    );
    const seedOut = await executeGradingWorkflow(launched[0]!, env as WorkerEnv, createMockStepRunner().step, {
      gradeWithOpenAi: async () => ({
        content: buildValidTask2AiJson(),
        finishReason: 'stop',
        usage: { model: 'gpt-6-luna', promptTokens: 300, completionTokens: 150, totalTokens: 450 },
      }),
    });
    const submissionId = seedOut.essayId!;

    // Cross-user attempt against a REAL submission owned by user_rw1 must return 404.
    const crossUserRes = await app.fetch(
      new Request(`http://localhost/grading/${submissionId}/rewrite`, {
        method: 'POST',
        headers: { ...AUTH_U2, 'Idempotency-Key': 'rw-cross-user' },
      }),
      env as WorkerEnv,
    );
    expect(crossUserRes.status).toBe(404);

    const db = createD1Client(env.DB, 'first-primary');
    const quotaBeforeRewrite = await getQuotaForUser(db, 'user_rw1');
    expect(quotaBeforeRewrite.remaining).toBe(2);

    const rwRes = await app.fetch(
      new Request(`http://localhost/grading/${submissionId}/rewrite`, {
        method: 'POST',
        headers: { ...AUTH_U1, 'Idempotency-Key': 'rw-run-1' },
      }),
      env as WorkerEnv,
    );
    expect(rwRes.status).toBe(202);
    const { jobId } = (await rwRes.json()) as { jobId: string };
    expect((await getQuotaForUser(db, 'user_rw1')).remaining).toBe(quotaBeforeRewrite.remaining);

    let rewriteCalls = 0;
    const rwOut = await executeGradingWorkflow(launched[1]!, env as WorkerEnv, createMockStepRunner().step, {
      rewriteWithOpenAi: async () => {
        rewriteCalls += 1;
        return {
          content: buildValidTask2RewriteJson(),
          finishReason: 'stop',
          usage: { model: 'gpt-6-luna', promptTokens: 500, completionTokens: 400, totalTokens: 900 },
        };
      },
    });
    expect(rwOut.status).toBe('completed');
    expect(rewriteCalls).toBe(1);
    expect((await getQuotaForUser(db, 'user_rw1')).remaining).toBe(quotaBeforeRewrite.remaining);

    const poll = await app.fetch(
      new Request(`http://localhost/grading/jobs/${jobId}`, { headers: { Authorization: 'Bearer tok_rw1' } }),
      env as WorkerEnv,
    );
    const polled = (await poll.json()) as { result: { fullEssayRewrite: string; topicCollocations: unknown[] } };
    expect(polled.result.topicCollocations).toHaveLength(10);
    expect(polled.result.fullEssayRewrite).toContain('higher education');

    // Second rewrite job hits cache (0 OpenAI calls) and still costs 0 quota.
    await app.fetch(
      new Request(`http://localhost/grading/${submissionId}/rewrite`, {
        method: 'POST',
        headers: { ...AUTH_U1, 'Idempotency-Key': 'rw-run-2' },
      }),
      env as WorkerEnv,
    );
    await executeGradingWorkflow(launched[2]!, env as WorkerEnv, createMockStepRunner().step, {
      rewriteWithOpenAi: async () => {
        rewriteCalls += 1;
        throw new Error('Should not call OpenAI on cache hit');
      },
    });
    expect(rewriteCalls).toBe(1);
    expect((await getQuotaForUser(db, 'user_rw1')).remaining).toBe(quotaBeforeRewrite.remaining);
  });
});
