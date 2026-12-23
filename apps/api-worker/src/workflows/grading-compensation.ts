import { and, eq, ne, sql } from 'drizzle-orm';
import {
  aiUsageLogs,
  createD1Client,
  gradingJobs,
  toUtcIso24,
  userDailyQuotas,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import type { GradingWorkflowParams } from './grading-types';

export interface CompensationOutcome {
  released: boolean;
  releasedSlots: number;
}

/**
 * Compensates a failed `GradingWorkflow` or failed workflow launch:
 * 1. Best-effort delete of any temporary R2 upload key (`r2UploadKey` or `fileMeta.r2UploadKey`).
 * 2. Best-effort failed `ai_usage_logs` audit row.
 * 3. One atomic `db.batch()` that refunds the reserved slots and marks the job
 *    `failed` / `quota_released = 1`. Both writes commit together or not at all, so a retry
 *    after a failed attempt still finds an unreleased job and refunds it.
 *
 * Safe to repeat: slots are refunded AT MOST ONCE, and a completed job is never overwritten.
 */
export async function compensateFailedGradingJob(
  params: Pick<GradingWorkflowParams, 'jobId' | 'userId' | 'kind' | 'r2UploadKey' | 'fileMeta'>,
  errorCode: string,
  errorMessage: string,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'now'>,
): Promise<CompensationOutcome> {
  const uploadKey = params.r2UploadKey ?? params.fileMeta?.r2UploadKey;
  if (uploadKey && env.R2_BUCKET) {
    await env.R2_BUCKET.delete(uploadKey).catch(() => undefined);
  }

  const db = createD1Client(env.DB, 'first-primary');
  const nowIso = toUtcIso24(deps?.now ? deps.now() : new Date());
  const safeErrorCode = errorCode.trim().slice(0, 64) || 'GRADING_FAILED';
  const safeErrorMsg = errorMessage.trim().slice(0, 500) || safeErrorCode;

  try {
    await db.insert(aiUsageLogs).values({
      id: crypto.randomUUID(),
      userId: params.userId,
      type: params.kind === 'rewrite' ? 'rewrite' : 'grading',
      referenceId: params.jobId,
      model: env.OPENAI_MODEL?.trim() || 'gpt-6-luna',
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      error: `${safeErrorCode}: ${safeErrorMsg}`,
      createdAt: nowIso,
    });
  } catch (err) {
    console.warn(
      '[grading-compensation] Failed to record ai_usage_logs error row:',
      err instanceof Error ? err.message : String(err),
    );
  }

  // The refund must run before the claim: it only applies while the job is still unreleased,
  // using the same condition as the claim below.
  const refundStmt = db
    .update(userDailyQuotas)
    .set({
      count: sql`MAX(0, ${userDailyQuotas.count} - (SELECT quota_cost FROM grading_jobs WHERE id = ${params.jobId}))`,
    })
    .where(
      sql`EXISTS (
        SELECT 1 FROM grading_jobs
        WHERE grading_jobs.id = ${params.jobId}
          AND grading_jobs.quota_released = 0
          AND grading_jobs.status != 'completed'
          AND grading_jobs.quota_cost > 0
          AND grading_jobs.user_id = ${userDailyQuotas.userId}
          AND grading_jobs.quota_date_key = ${userDailyQuotas.date}
      )`,
    );

  const claimStmt = db
    .update(gradingJobs)
    .set({
      status: 'failed',
      errorCode: safeErrorCode,
      quotaReleased: 1,
      updatedAt: nowIso,
    })
    .where(
      and(
        eq(gradingJobs.id, params.jobId),
        eq(gradingJobs.quotaReleased, 0),
        ne(gradingJobs.status, 'completed'),
      ),
    )
    .returning({ quotaCost: gradingJobs.quotaCost });

  const [, claimed] = await db.batch([refundStmt, claimStmt]);

  const releasedSlots = claimed[0]?.quotaCost ?? 0;
  return releasedSlots > 0
    ? { released: true, releasedSlots }
    : { released: false, releasedSlots: 0 };
}

const LAUNCH_COMPENSATION_ATTEMPTS = 3;
const LAUNCH_COMPENSATION_RETRY_MS = 100;

/**
 * Compensation for a job whose workflow never started. There is no Workflow step to retry it,
 * so it is retried here. Never throws: the caller still has to answer the learner with a 503.
 */
export async function compensateFailedLaunch(
  params: Parameters<typeof compensateFailedGradingJob>[0],
  errorMessage: string,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'now'>,
): Promise<void> {
  for (let attempt = 1; attempt <= LAUNCH_COMPENSATION_ATTEMPTS; attempt += 1) {
    try {
      await compensateFailedGradingJob(params, 'WORKFLOW_LAUNCH_FAILED', errorMessage, env, deps);
      return;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      if (attempt === LAUNCH_COMPENSATION_ATTEMPTS) {
        console.error(
          `[grading-compensation] Slots NOT refunded for job ${params.jobId} after ${attempt} attempts:`,
          reason,
        );
        return;
      }
      console.warn(`[grading-compensation] Attempt ${attempt} failed for job ${params.jobId}:`, reason);
      await new Promise((resolve) => setTimeout(resolve, LAUNCH_COMPENSATION_RETRY_MS * attempt));
    }
  }
}
