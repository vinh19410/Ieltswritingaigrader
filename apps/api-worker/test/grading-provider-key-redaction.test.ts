import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aiUsageLogs, createD1Client } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { gradeEntryTest } from '../src/services/onboarding-service';
import type { FetchFn, WorkerDeps } from '../src/types';
import type { GradingWorkflowParams } from '../src/workflows/grading-types';
import { executeGradingWorkflow } from '../src/workflows/grading-workflow';
import {
  buildValidTask2AiJson,
  clearGradingTables,
  createMockStepRunner,
  SAMPLE_ESSAY_TEXT,
} from './grading-test-helpers';

const USER_ID = 'user_key_echo';
const API_KEY = 'secret-shared-key';
const REDACTED_ERROR = '401 Invalid API key: [redacted]';

const TASK2_ESSAY = {
  content: SAMPLE_ESSAY_TEXT,
  question: 'Discuss online education.',
  task: 'task2' as const,
  type: 'opinion' as const,
};

const rejectEchoingKey = () =>
  Response.json({ error: { message: `Invalid API key: ${API_KEY}` } }, { status: 401 });

const completion = (content: string) =>
  Response.json({ id: 'c1', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }] });

async function readStoredErrors(): Promise<string[]> {
  const rows = await createD1Client(env.DB, 'first-primary')
    .select({ error: aiUsageLogs.error })
    .from(aiUsageLogs)
    .where(eq(aiUsageLogs.userId, USER_ID));
  return rows.flatMap((row) => (row.error ? [row.error] : []));
}

/** Runs the whole workflow and returns the errors it left in D1. */
async function runAndReadStoredErrors(
  params: GradingWorkflowParams,
  deps: WorkerDeps,
  envOverrides: Partial<WorkerEnv> = {},
) {
  const workerEnv = {
    ...env,
    // Secrets are often stored with a trailing newline; the provider only ever sees the trimmed key.
    OPENAI_API_KEY: `${API_KEY}\n`,
    OPENAI_BASE_URL: 'https://gateway.example/v1',
    R2_ACCOUNT_ID: 'acc999',
    R2_BUCKET_NAME: 'writebuddy-media-staging',
    R2_ACCESS_KEY_ID: 'ak_test',
    R2_SECRET_ACCESS_KEY: 'sk_test',
    ...envOverrides,
  } as WorkerEnv;
  const outcome = await executeGradingWorkflow(params, workerEnv, createMockStepRunner().step, deps);
  return { outcome, errors: await readStoredErrors() };
}

async function fileParams(filename: string, contentType: string): Promise<GradingWorkflowParams> {
  const r2UploadKey = `tmp/grading-uploads/${USER_ID}/${filename}`;
  await env.R2_BUCKET!.put(r2UploadKey, new TextEncoder().encode('fake upload'), { httpMetadata: { contentType } });
  return {
    jobId: `job-${filename}`,
    userId: USER_ID,
    kind: 'from_file',
    r2UploadKey,
    fileMeta: {
      r2UploadKey,
      filename,
      contentType,
      question: TASK2_ESSAY.question,
      task: TASK2_ESSAY.task,
      type: TASK2_ESSAY.type,
    },
  } as GradingWorkflowParams;
}

describe('provider errors that echo the API key', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stores the grading error in D1 without the key', async () => {
    const { outcome, errors } = await runAndReadStoredErrors(
      { jobId: 'job-single', userId: USER_ID, kind: 'single', essay: TASK2_ESSAY },
      { fetchFn: async () => rejectEchoingKey() },
    );

    expect(outcome).toEqual({ status: 'failed', errorCode: 'GRADING_WORKFLOW_FAILED' });
    expect(errors).toEqual([`GRADING_WORKFLOW_FAILED: ${REDACTED_ERROR}`]);
  });

  it('stores the Task 2 error of a half-graded full test without the key', async () => {
    const task1 = {
      content: 'The bar chart compares energy consumption across five countries.',
      question: 'Marker chart question',
      task: 'task1' as const,
      type: 'bar chart' as const,
    };
    const task1Result = JSON.stringify({
      ...(JSON.parse(buildValidTask2AiJson('The bar chart compares')) as Record<string, unknown>),
      errors: [],
    });
    const fetchFn: FetchFn = async (_input, init) =>
      String(init?.body).includes(task1.question) ? completion(task1Result) : rejectEchoingKey();

    const { outcome, errors } = await runAndReadStoredErrors(
      { jobId: 'job-full', userId: USER_ID, kind: 'full_test', fullTest: { task1, task2: TASK2_ESSAY } },
      { fetchFn },
    );

    expect(outcome.status).toBe('completed');
    expect(errors).toEqual([`TASK2_PARTIAL_FAILED: ${REDACTED_ERROR}`]);
  });

  it.each([
    ['reading an image', 'scan.png', 'image/png', '/chat/completions'],
    ['uploading a PDF', 'upload.pdf', 'application/pdf', '/files'],
    ['reading a PDF', 'read.pdf', 'application/pdf', '/chat/completions'],
  ])('stores the error of %s without the key', async (_label, filename, contentType, rejectedPath) => {
    const calls: string[] = [];
    const fetchFn: FetchFn = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.startsWith('data:')) return new Response('');
      calls.push(`${init?.method ?? 'GET'} ${new URL(url).pathname}`);
      return url.endsWith(rejectedPath) ? rejectEchoingKey() : Response.json({ id: 'file_1', object: 'file' });
    };

    const { errors } = await runAndReadStoredErrors(await fileParams(filename, contentType), { fetchFn });

    expect(calls).toContain(`POST /v1${rejectedPath}`);
    expect(errors).toEqual([`GRADING_WORKFLOW_FAILED: ${REDACTED_ERROR}`]);
  });

  it('stores the onboarding entry test error without the key', async () => {
    vi.stubGlobal('fetch', async () => rejectEchoingKey());

    await expect(
      gradeEntryTest(
        createD1Client(env.DB, 'first-primary'),
        { ...env, OPENAI_API_KEY: API_KEY } as WorkerEnv,
        undefined,
        SAMPLE_ESSAY_TEXT,
        USER_ID,
      ),
    ).rejects.toMatchObject({ status: 500 });

    expect(await readStoredErrors()).toEqual([REDACTED_ERROR]);
  });

  it('keeps the missing-key error readable when a file needs the provider', async () => {
    const params = await fileParams('no-key.pdf', 'application/pdf');
    const { outcome, errors } = await runAndReadStoredErrors(params, {}, { OPENAI_API_KEY: ' ' });

    expect(outcome).toEqual({ status: 'failed', errorCode: 'HTTP_503' });
    expect(errors).toEqual(['HTTP_503: AI extraction service is not configured']);
  });
});
