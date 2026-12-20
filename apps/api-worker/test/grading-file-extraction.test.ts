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
  clearGradingTables,
  createD1StepSpy,
  createMockStepRunner,
  SAMPLE_ESSAY_TEXT,
} from './grading-test-helpers';

const AUTH = { Authorization: 'Bearer tok_fe1', 'Content-Type': 'application/json' };
const R2_CREDS: Partial<WorkerEnv> = {
  R2_ACCOUNT_ID: 'acc999',
  R2_BUCKET_NAME: 'writebuddy-media-staging',
  R2_ACCESS_KEY_ID: 'ak_test',
  R2_SECRET_ACCESS_KEY: 'sk_test',
  OPENAI_API_KEY: 'sk-openai-test',
  OPENAI_BASE_URL: 'https://mock.openai.local/v1',
};

function spyR2Bucket(base: R2Bucket, getStep: () => string) {
  const ops: Array<{ step: string; op: 'head' | 'get' | 'delete'; key: string }> = [];
  const bucket = new Proxy(base, {
    get(target, prop, receiver) {
      if (prop === 'head' || prop === 'get' || prop === 'delete') {
        return (key: string) => {
          ops.push({ step: getStep() || 'outside', op: prop, key });
          return (target[prop] as (k: string) => Promise<unknown>)(key);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
  return { bucket, ops };
}

const jsonResp = (data: unknown) =>
  new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });

const mockGrade = async () => ({
  content: buildValidTask2AiJson(),
  finishReason: 'stop' as const,
  usage: { model: 'gpt-6-luna', promptTokens: 200, completionTokens: 100, totalTokens: 300 },
});

const parseUrl = (input: RequestInfo | URL) =>
  new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);

function createFileApp(userId: string) {
  const launched: GradingWorkflowParams[] = [];
  const app = createApp({
    verifyClerkToken: async () => ({ sub: userId }),
    createGradingWorkflow: async ({ params }) => { launched.push(params); },
  });
  const submit = (idemKey: string, payload: Record<string, unknown>) =>
    app.fetch(
      new Request('http://localhost/grading/from-file', {
        method: 'POST',
        headers: { ...AUTH, 'Idempotency-Key': idemKey },
        body: JSON.stringify(payload),
      }),
      env as WorkerEnv,
    );
  return { app, launched, submit };
}

describe('from_file extraction invariants (P0-2, P1-1, P1-2)', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  it('PDF: Step 1 head() + 0 OpenAI; Step 2 0 D1 + files.create + type:file + files.delete (ignores .docx filename)', async () => {
    const { app, launched, submit } = createFileApp('user_pdf1');
    const pdfKey = 'tmp/grading-uploads/user_pdf1/essay.pdf';
    await env.R2_BUCKET!.put(pdfKey, new TextEncoder().encode('%PDF-1.4 fake'), {
      httpMetadata: { contentType: 'application/pdf' },
    });

    const res = await submit('pdf-1', {
      r2UploadKey: pdfKey, filename: 'spoof.docx', contentType: 'application/pdf',
      question: 'Discuss online education.', task: 'task2', type: 'discussion',
    });
    expect(res.status).toBe(202);
    const { jobId } = (await res.json()) as { jobId: string };

    const runner = createMockStepRunner();
    const r2Spy = spyR2Bucket(env.R2_BUCKET!, runner.getCurrentStep);
    const d1Spy = createD1StepSpy({ ...env, ...R2_CREDS, R2_BUCKET: r2Spy.bucket } as WorkerEnv, runner.getCurrentStep);
    const httpLog: Array<{ step: string; method: string; path: string; body?: unknown }> = [];

    const outcome = await executeGradingWorkflow(launched[0]!, d1Spy.env, runner.step, {
      fetchFn: async (input, init) => {
        const url = parseUrl(input);
        if (url.protocol === 'data:') return new Response('');
        const method = init?.method ?? 'GET';
        httpLog.push({ step: runner.getCurrentStep(), method, path: url.pathname, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
        if (url.pathname.endsWith('/files') && method === 'POST') return jsonResp({ id: 'file_pdf_123', object: 'file' });
        if (url.pathname.endsWith('/files/file_pdf_123') && method === 'DELETE') return jsonResp({ id: 'file_pdf_123', deleted: true });
        return jsonResp({ id: 'c1', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: SAMPLE_ESSAY_TEXT } }] });
      },
      gradeWithOpenAi: async ({ essay }) => {
        expect(essay.content).toBe(SAMPLE_ESSAY_TEXT);
        return mockGrade();
      },
    });

    expect(outcome.status).toBe('completed');
    expect(r2Spy.ops.filter((o) => o.step === 'load-input').map((o) => o.op)).toEqual(['head']);
    expect(httpLog.filter((h) => h.step === 'load-input')).toHaveLength(0);
    expect(d1Spy.callsByStep['call-openai']).toBeUndefined();
    expect(runner.steps.find((s) => s.name === 'call-openai')?.retries).toBe(0);

    const step2Calls = httpLog.filter((h) => h.step === 'call-openai');
    expect(step2Calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /v1/files', 'POST /v1/chat/completions', 'DELETE /v1/files/file_pdf_123']);
    const parts = ((step2Calls[1]!.body as { messages: Array<{ content: unknown }> }).messages[1]!.content) as Array<{ type: string; file?: { file_id: string } }>;
    expect(parts.some((p) => p.type === 'file' && p.file?.file_id === 'file_pdf_123')).toBe(true);
    expect(await env.R2_BUCKET!.head(pdfKey)).toBeNull();

    const poll = await app.fetch(new Request(`http://localhost/grading/jobs/${jobId}`, { headers: { Authorization: 'Bearer tok_fe1' } }), env as WorkerEnv);
    expect(((await poll.json()) as { result: { essay: { content: string } } }).result.essay.content).toBe(SAMPLE_ESSAY_TEXT);
  });

  it('Image: Step 1 head() + 0 OpenAI; Step 2 0 D1, 0 R2.get(), 0 files.create, presigned GET + image_url detail:high', async () => {
    const { launched, submit } = createFileApp('user_img1');
    const imgKey = 'tmp/grading-uploads/user_img1/scan.png';
    await env.R2_BUCKET!.put(imgKey, new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
      httpMetadata: { contentType: 'image/png' },
    });
    await submit('img-1', {
      r2UploadKey: imgKey, filename: 'scan.png', contentType: 'image/png',
      question: 'Discuss online education.', task: 'task2', type: 'discussion',
    });

    const runner = createMockStepRunner();
    const r2Spy = spyR2Bucket(env.R2_BUCKET!, runner.getCurrentStep);
    const d1Spy = createD1StepSpy({ ...env, ...R2_CREDS, R2_BUCKET: r2Spy.bucket } as WorkerEnv, runner.getCurrentStep);
    const httpLog: Array<{ step: string; path: string; body?: unknown }> = [];

    const outcome = await executeGradingWorkflow(launched[0]!, d1Spy.env, runner.step, {
      fetchFn: async (input, init) => {
        httpLog.push({ step: runner.getCurrentStep(), path: parseUrl(input).pathname, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
        return jsonResp({ id: 'c2', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: SAMPLE_ESSAY_TEXT } }] });
      },
      gradeWithOpenAi: mockGrade,
    });

    expect(outcome.status).toBe('completed');
    expect(d1Spy.callsByStep['call-openai']).toBeUndefined();
    expect(r2Spy.ops.filter((o) => o.op === 'get')).toHaveLength(0);
    expect(httpLog.filter((h) => h.step === 'load-input')).toHaveLength(0);
    expect(httpLog.some((h) => h.path.includes('/files'))).toBe(false);

    const req = httpLog.find((h) => h.path.endsWith('/chat/completions'))!;
    const parts = ((req.body as { messages: Array<{ content: unknown }> }).messages[1]!.content) as Array<{ type: string; image_url?: { url: string; detail: string } }>;
    const imgPart = parts.find((p) => p.type === 'image_url');
    expect(imgPart?.image_url?.detail).toBe('high');
    expect(new URL(imgPart!.image_url!.url).searchParams.get('X-Amz-Expires')).toBe('180');
    expect(await env.R2_BUCKET!.head(imgKey)).toBeNull();
  });

  it('P1-2: rejects MIME spoofing (httpMetadata.contentType !== input.contentType) with 400 and cleans R2 + quota', async () => {
    const { launched, submit } = createFileApp('user_spoof');
    const spoofKey = 'tmp/grading-uploads/user_spoof/fake.pdf';
    await env.R2_BUCKET!.put(spoofKey, new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
      httpMetadata: { contentType: 'image/png' },
    });
    await submit('spoof-1', {
      r2UploadKey: spoofKey, filename: 'fake.pdf', contentType: 'application/pdf',
      question: 'Q', task: 'task2', type: 'opinion',
    });

    const outcome = await executeGradingWorkflow(launched[0]!, env as WorkerEnv, createMockStepRunner().step);
    expect(outcome).toEqual({ status: 'failed', errorCode: 'HTTP_400' });
    expect(await env.R2_BUCKET!.head(spoofKey)).toBeNull();
    expect((await getQuotaForUser(createD1Client(env.DB, 'first-primary'), 'user_spoof')).remaining).toBe(3);
  });
});
