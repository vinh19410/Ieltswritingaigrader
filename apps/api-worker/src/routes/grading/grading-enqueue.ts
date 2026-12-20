import { eq } from 'drizzle-orm';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { gradingJobAcceptedResponseSchema, type GradingJobKind } from '@writebuddy/contracts';
import { gradingJobs, toUtcIso24 } from '@writebuddy/db-d1';
import {
  buildRateLimitHeaders,
  getQuotaForUser,
  getUtcQuotaWindow,
  releaseSlots,
  reserveSlots,
  resolveDailyCapForUser,
  resolveFreeDailyLimit,
} from '../../services/quota-atomic';
import type { AppEnv, WorkerDeps } from '../../types';
import { compensateFailedGradingJob } from '../../workflows/grading-compensation';
import type { GradingWorkflowParams } from '../../workflows/grading-types';

const MAX_IDEMPOTENCY_KEY_LEN = 128;

function requireIdempotencyKey(c: Context<AppEnv>): string {
  const raw = c.req.header('idempotency-key')?.trim() ?? '';
  if (raw.length < 1 || raw.length > MAX_IDEMPOTENCY_KEY_LEN) {
    throw new HTTPException(400, {
      message: 'Idempotency-Key header is required (1-128 characters)',
    });
  }
  return raw;
}

function applyHeaders(c: Context<AppEnv>, headers: Record<string, string>): void {
  for (const [k, v] of Object.entries(headers)) {
    c.header(k, v);
  }
}

export interface EnqueueGradingJobOptions {
  userId: string;
  kind: GradingJobKind;
  quotaCost: number;
  r2UploadKey?: string;
  buildParams: (jobId: string) => GradingWorkflowParams;
  deps?: WorkerDeps;
}

export async function enqueueGradingJob(c: Context<AppEnv>, opts: EnqueueGradingJobOptions) {
  const { userId, kind, quotaCost, r2UploadKey, buildParams, deps } = opts;
  const rawKey = requireIdempotencyKey(c);
  const scopedKey = `${userId}:${kind}:${rawKey}`;
  const db = c.get('db');
  const now = deps?.now ? deps.now() : new Date();
  const nowIso = toUtcIso24(now);

  const existing = await db
    .select({ id: gradingJobs.id, status: gradingJobs.status })
    .from(gradingJobs)
    .where(eq(gradingJobs.idempotencyKey, scopedKey))
    .limit(1);

  if (existing[0]) {
    return c.json(
      gradingJobAcceptedResponseSchema.parse({ jobId: existing[0].id, status: existing[0].status }),
      202,
    );
  }

  const freeLimit = resolveFreeDailyLimit(c.env);
  let rateHeaders: Record<string, string>;
  let quotaDateKey: string;

  if (quotaCost > 0) {
    const cap = await resolveDailyCapForUser(db, userId, now, freeLimit);
    const reserved = await reserveSlots(db, userId, quotaCost, cap, now, freeLimit);
    rateHeaders = { ...buildRateLimitHeaders(reserved.total, reserved.remaining, reserved.resetAt) };
    quotaDateKey = reserved.dateKey;

    if (!reserved.allowed) {
      applyHeaders(c, rateHeaders);
      return c.json(
        {
          statusCode: 429,
          code: 'QUOTA_EXCEEDED',
          errorCode: 'QUOTA_EXCEEDED',
          resetAt: reserved.resetAt,
          message: 'Daily grading limit reached',
          error: 'Too Many Requests',
        },
        429,
      );
    }
  } else {
    const status = await getQuotaForUser(db, userId, now, freeLimit);
    rateHeaders = { ...buildRateLimitHeaders(status.total, status.remaining, status.resetAt) };
    quotaDateKey = getUtcQuotaWindow(now).dateKey;
  }

  const jobId = crypto.randomUUID();
  const inserted = await db
    .insert(gradingJobs)
    .values({
      id: jobId,
      userId,
      idempotencyKey: scopedKey,
      kind,
      status: 'queued',
      essayId: null,
      quotaCost,
      quotaDateKey,
      quotaReleased: 0,
      r2UploadKey: r2UploadKey ?? null,
      errorCode: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .onConflictDoNothing({ target: gradingJobs.idempotencyKey })
    .returning({ id: gradingJobs.id, status: gradingJobs.status });

  if (!inserted[0]) {
    if (quotaCost > 0) await releaseSlots(db, userId, quotaDateKey, quotaCost);
    const raced = await db
      .select({ id: gradingJobs.id, status: gradingJobs.status })
      .from(gradingJobs)
      .where(eq(gradingJobs.idempotencyKey, scopedKey))
      .limit(1);
    if (!raced[0]) throw new HTTPException(500, { message: 'Failed to resolve grading job' });
    return c.json(
      gradingJobAcceptedResponseSchema.parse({ jobId: raced[0].id, status: raced[0].status }),
      202,
    );
  }

  const params = buildParams(jobId);
  try {
    if (deps?.createGradingWorkflow) {
      await deps.createGradingWorkflow({ id: jobId, params }, c.env);
    } else if (c.env.GRADING_WORKFLOW) {
      await c.env.GRADING_WORKFLOW.create({ id: jobId, params });
    } else {
      throw new Error('GRADING_WORKFLOW binding is not configured');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await compensateFailedGradingJob(params, 'WORKFLOW_LAUNCH_FAILED', msg, c.env, deps);
    throw new HTTPException(503, { message: 'Grading workflow unavailable' });
  }

  applyHeaders(c, rateHeaders);
  return c.json(gradingJobAcceptedResponseSchema.parse({ jobId, status: 'queued' }), 202);
}
