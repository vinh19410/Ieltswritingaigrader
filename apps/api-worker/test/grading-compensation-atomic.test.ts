import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, gradingJobs } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { getQuotaForUser, reserveSlots } from '../src/services/quota-atomic';
import { compensateFailedGradingJob } from '../src/workflows/grading-compensation';
import { clearGradingTables, SAMPLE_ESSAY_TEXT } from './grading-test-helpers';

const USER = 'user_atomic';
const JOB = 'job-atomic';
const NOW = new Date('2026-12-23T10:00:00.000Z');
const NOW_ISO = '2026-12-23T10:00:00.000Z';
const DATE_KEY = '2026-12-23';
const PARAMS = { jobId: JOB, userId: USER, kind: 'single' as const };

const db = () => createD1Client(env.DB, 'first-primary');
const usedSlots = async (userId = USER, now = NOW) => {
  const { total, remaining } = await getQuotaForUser(db(), userId, now);
  return total - remaining;
};
const readJob = async () => (await db().select().from(gradingJobs).where(eq(gradingJobs.id, JOB)))[0]!;
const compensate = (workerEnv: WorkerEnv = env as WorkerEnv) =>
  compensateFailedGradingJob(PARAMS, 'GRADING_FAILED', 'boom', workerEnv, { now: () => NOW });

async function seedJob(quotaCost: number, status = 'running') {
  await db().insert(gradingJobs).values({
    id: JOB,
    userId: USER,
    idempotencyKey: `${USER}:single:${JOB}`,
    kind: 'single',
    status,
    essayId: null,
    quotaCost,
    quotaDateKey: DATE_KEY,
    quotaReleased: 0,
    r2UploadKey: null,
    errorCode: null,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  });
}

/** Rewrites that make an UPDATE break a constraint when it runs inside real D1. */
const BREAK = {
  refund: { match: /update\s+"user_daily_quotas"\s+set\s/iu, inject: '"date" = NULL, ' },
  claim: { match: /update\s+"grading_jobs"\s+set\s/iu, inject: '"kind" = NULL, ' },
};

/** Makes the first `times` runs of one write fail, sent alone or as part of a batch. */
function failWrite(which: keyof typeof BREAK, times: number) {
  const { match, inject } = BREAK[which];
  let failures = 0;
  const wrap = (target: D1Database): D1Database =>
    new Proxy(target, {
      get(obj, prop) {
        if (prop === 'withSession') {
          return (mode?: string) => wrap(obj.withSession(mode) as unknown as D1Database);
        }
        if (prop === 'prepare') {
          return (query: string) => {
            if (failures >= times || !match.test(query)) return obj.prepare(query);
            failures += 1;
            return obj.prepare(query.replace(match, (head) => head + inject));
          };
        }
        const value = Reflect.get(obj, prop, obj);
        return typeof value === 'function' ? value.bind(obj) : value;
      },
    });
  return {
    env: { ...env, DB: wrap(env.DB) } as WorkerEnv,
    failureCount: () => failures,
  };
}

describe('atomic quota compensation', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  it.each(['refund', 'claim'] as const)('refunds on retry when the %s write failed the first time', async (which) => {
    await reserveSlots(db(), USER, 2, 3, NOW);
    await seedJob(2);
    const broken = failWrite(which, 1);

    await expect(compensate(broken.env)).rejects.toThrow();
    expect(broken.failureCount()).toBe(1);
    // Nothing half-done: the job is still claimable and the slots are still reserved.
    expect(await readJob()).toMatchObject({ status: 'running', quotaReleased: 0, errorCode: null });
    expect(await usedSlots()).toBe(2);

    expect(await compensate(broken.env)).toEqual({ released: true, releasedSlots: 2 });
    expect(await readJob()).toMatchObject({
      status: 'failed',
      quotaReleased: 1,
      errorCode: 'GRADING_FAILED',
    });
    expect(await usedSlots()).toBe(0);
  });

  it('refunds only once across repeated and concurrent runs', async () => {
    // Another job holds one more slot, so a second refund would show up in the count.
    await reserveSlots(db(), USER, 2, 3, NOW);
    await seedJob(1);

    const outcomes = await Promise.all([compensate(), compensate(), compensate()]);
    expect(outcomes.filter((o) => o.released)).toEqual([{ released: true, releasedSlots: 1 }]);
    expect(await usedSlots()).toBe(1);

    expect(await compensate()).toEqual({ released: false, releasedSlots: 0 });
    expect(await usedSlots()).toBe(1);
  });

  it('neither refunds nor overwrites a completed job', async () => {
    await reserveSlots(db(), USER, 1, 3, NOW);
    await seedJob(1, 'completed');

    expect(await compensate()).toEqual({ released: false, releasedSlots: 0 });
    expect(await readJob()).toMatchObject({ status: 'completed', quotaReleased: 0, errorCode: null });
    expect(await usedSlots()).toBe(1);
  });

  it('marks a zero-cost job failed without refunding a slot', async () => {
    await reserveSlots(db(), USER, 1, 3, NOW);
    await seedJob(0);

    expect(await compensate()).toEqual({ released: false, releasedSlots: 0 });
    expect(await readJob()).toMatchObject({ status: 'failed', quotaReleased: 1 });
    expect(await usedSlots()).toBe(1);
  });

  it("leaves other learners' and other days' quota alone", async () => {
    const yesterday = new Date('2026-12-22T10:00:00.000Z');
    await reserveSlots(db(), USER, 1, 3, NOW);
    await reserveSlots(db(), USER, 1, 3, yesterday);
    await reserveSlots(db(), 'user_bystander', 1, 3, NOW);
    await seedJob(1);

    await compensate();
    expect(await usedSlots()).toBe(0);
    expect(await usedSlots(USER, yesterday)).toBe(1);
    expect(await usedSlots('user_bystander')).toBe(1);
  });
});

describe('workflow launch failure', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  const submit = (workerEnv: WorkerEnv) =>
    createApp({
      verifyClerkToken: async () => ({ sub: USER }),
      createGradingWorkflow: async () => {
        throw new Error('Workflows API down');
      },
    }).fetch(
      new Request('http://localhost/grading', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer tok',
          'Content-Type': 'application/json',
          'Idempotency-Key': 'launch-1',
        },
        body: JSON.stringify({
          essay: { content: SAMPLE_ESSAY_TEXT, question: 'Q', task: 'task2', type: 'opinion' },
        }),
      }),
      workerEnv,
    );

  it('retries a failed refund and still answers 503', async () => {
    const broken = failWrite('refund', 1);
    expect((await submit(broken.env)).status).toBe(503);
    expect(broken.failureCount()).toBe(1);

    expect(await usedSlots(USER, new Date())).toBe(0);
    expect((await db().select().from(gradingJobs))[0]).toMatchObject({
      status: 'failed',
      quotaReleased: 1,
      errorCode: 'WORKFLOW_LAUNCH_FAILED',
    });
  });

  it('answers 503, not 500, and leaves the job unreleased when every attempt fails', async () => {
    const broken = failWrite('refund', Number.POSITIVE_INFINITY);
    expect((await submit(broken.env)).status).toBe(503);
    expect(broken.failureCount()).toBe(3);
    expect((await db().select().from(gradingJobs))[0]).toMatchObject({
      status: 'queued',
      quotaReleased: 0,
    });
  });
});
