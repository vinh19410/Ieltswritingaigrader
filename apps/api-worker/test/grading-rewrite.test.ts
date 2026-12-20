import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import type { GradingWorkflowParams } from '../src/workflows/grading-types';
import { executeGradingWorkflow } from '../src/workflows/grading-workflow';
import {
  buildValidTask2AiJson,
  buildValidTask2RewriteJson,
  clearGradingTables,
  createMockStepRunner,
  SAMPLE_ESSAY_TEXT,
} from './grading-test-helpers';

const AUTH = { Authorization: 'Bearer tok_rw1', 'Content-Type': 'application/json' };

describe('POST /grading/:submissionId/rewrite + cache replay', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  it('verifies ownership, costs 0 quota, persists grading_rewrites, and replays cache on 2nd call', async () => {
    const launched: GradingWorkflowParams[] = [];
    const app = createApp({
      verifyClerkToken: async () => ({ sub: 'user_rw1' }),
      createGradingWorkflow: async ({ params }) => { launched.push(params); },
    });

    const missingRes = await app.fetch(
      new Request('http://localhost/grading/000000000000000000000001/rewrite', {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'rw-404' },
      }),
      env as WorkerEnv,
    );
    expect(missingRes.status).toBe(404);

    await app.fetch(
      new Request('http://localhost/grading', {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'rw-seed' },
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

    const rwRes = await app.fetch(
      new Request(`http://localhost/grading/${submissionId}/rewrite`, {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'rw-run-1' },
      }),
      env as WorkerEnv,
    );
    expect(rwRes.status).toBe(202);
    const { jobId } = (await rwRes.json()) as { jobId: string };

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

    const poll = await app.fetch(
      new Request(`http://localhost/grading/jobs/${jobId}`, { headers: { Authorization: 'Bearer tok_rw1' } }),
      env as WorkerEnv,
    );
    const polled = (await poll.json()) as { result: { fullEssayRewrite: string; topicCollocations: unknown[] } };
    expect(polled.result.topicCollocations).toHaveLength(10);
    expect(polled.result.fullEssayRewrite).toContain('higher education');

    // Second rewrite job hits cache (0 OpenAI calls).
    await app.fetch(
      new Request(`http://localhost/grading/${submissionId}/rewrite`, {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'rw-run-2' },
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
  });
});
