import { env } from 'cloudflare:test';
import { strToU8, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { getQuotaForUser } from '../src/services/quota-atomic';
import type { GradingWorkflowParams } from '../src/workflows/grading-types';
import { executeGradingWorkflow } from '../src/workflows/grading-workflow';
import {
  buildValidTask2AiJson,
  clearGradingTables,
  createMockStepRunner,
  SAMPLE_ESSAY_TEXT,
} from './grading-test-helpers';

const AUTH = { Authorization: 'Bearer tok_m1', 'Content-Type': 'application/json' };
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

describe('Grading modes: from-file (R2 + IDOR) & full-test', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  it('POST /grading/from-file blocks cross-user IDOR, extracts DOCX from R2, and deletes temp object', async () => {
    const launched: GradingWorkflowParams[] = [];
    const app = createApp({
      verifyClerkToken: async () => ({ sub: 'user_file1' }),
      createGradingWorkflow: async ({ params }) => { launched.push(params); },
    });

    const idorRes = await app.fetch(
      new Request('http://localhost/grading/from-file', {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'file-idor' },
        body: JSON.stringify({
          r2UploadKey: 'tmp/grading-uploads/user_victim/secret.docx',
          filename: 'secret.docx',
          contentType: DOCX_MIME,
          question: 'Discuss online learning.',
          task: 'task2',
          type: 'discussion',
        }),
      }),
      env as WorkerEnv,
    );
    expect(idorRes.status).toBe(403);

    const ownKey = 'tmp/grading-uploads/user_file1/abc-123.docx';
    const docXml = `<w:document><w:body><w:p><w:r><w:t>${SAMPLE_ESSAY_TEXT}</w:t></w:r></w:p></w:body></w:document>`;
    await env.R2_BUCKET!.put(ownKey, zipSync({ 'word/document.xml': strToU8(docXml) }));

    const submitRes = await app.fetch(
      new Request('http://localhost/grading/from-file', {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'file-ok-1' },
        body: JSON.stringify({
          r2UploadKey: ownKey,
          filename: 'essay.docx',
          contentType: DOCX_MIME,
          question: 'Discuss online learning.',
          task: 'task2',
          type: 'discussion',
        }),
      }),
      env as WorkerEnv,
    );
    expect(submitRes.status).toBe(202);
    const { jobId } = (await submitRes.json()) as { jobId: string };

    const runner = createMockStepRunner();
    const outcome = await executeGradingWorkflow(launched[0]!, env as WorkerEnv, runner.step, {
      gradeWithOpenAi: async () => ({
        content: buildValidTask2AiJson(),
        finishReason: 'stop',
        usage: { model: 'gpt-6-luna', promptTokens: 300, completionTokens: 150, totalTokens: 450 },
      }),
    });
    expect(outcome.status).toBe('completed');
    expect(await env.R2_BUCKET!.get(ownKey)).toBeNull();

    const poll = await app.fetch(
      new Request(`http://localhost/grading/jobs/${jobId}`, { headers: { Authorization: 'Bearer tok_m1' } }),
      env as WorkerEnv,
    );
    const polled = (await poll.json()) as { status: string; result: { essay: { content: string } } };
    expect(polled.status).toBe('completed');
    expect(polled.result.essay.content).toContain('online education is beneficial');
  });

  it('POST /grading/full-test deducts quota for non-empty tasks and reconstructs FullTestGradingSubmitResponse', async () => {
    const launched: GradingWorkflowParams[] = [];
    const app = createApp({
      verifyClerkToken: async () => ({ sub: 'user_ft1' }),
      createGradingWorkflow: async ({ params }) => { launched.push(params); },
    });

    const submitRes = await app.fetch(
      new Request('http://localhost/grading/full-test', {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': 'ft-1' },
        body: JSON.stringify({
          essays: {
            task1: { content: '', question: 'Chart Q', task: 'task1', type: 'bar chart' },
            task2: { content: SAMPLE_ESSAY_TEXT, question: 'Essay Q', task: 'task2', type: 'opinion' },
          },
        }),
      }),
      env as WorkerEnv,
    );
    expect(submitRes.status).toBe(202);
    const { jobId } = (await submitRes.json()) as { jobId: string };

    const db = createD1Client(env.DB, 'first-primary');
    expect((await getQuotaForUser(db, 'user_ft1')).remaining).toBe(2);

    const runner = createMockStepRunner();
    const outcome = await executeGradingWorkflow(launched[0]!, env as WorkerEnv, runner.step, {
      gradeWithOpenAi: async () => ({
        content: buildValidTask2AiJson(),
        finishReason: 'stop',
        usage: { model: 'gpt-6-luna', promptTokens: 300, completionTokens: 150, totalTokens: 450 },
      }),
    });
    expect(outcome.status).toBe('completed');

    const poll = await app.fetch(
      new Request(`http://localhost/grading/jobs/${jobId}`, { headers: { Authorization: 'Bearer tok_m1' } }),
      env as WorkerEnv,
    );
    const body = (await poll.json()) as {
      status: string;
      result: { status: string; task1Result: { status: string }; task2Result: { overallBand: number }; fullTestSessionId: string };
    };
    expect(body.status).toBe('completed');
    expect(body.result.status).toBe('completed');
    expect(body.result.task1Result.status).toBe('no_response');
    expect(body.result.task2Result.overallBand).toBe(6.5);
    expect(body.result.fullTestSessionId).toMatch(/^[a-f0-9]{24}$/u);
  });
});
