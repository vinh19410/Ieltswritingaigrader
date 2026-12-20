import { and, eq, ne } from 'drizzle-orm';
import { aiUsageLogs, createD1Client, gradingJobs, toUtcIso24 } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import { releaseSlots } from '../services/quota-atomic';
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
 * 3. Atomic `UPDATE grading_jobs SET status = 'failed', error_code = ?, quota_released = 1,
 *    updated_at = ? WHERE id = ? AND quota_released = 0 AND status != 'completed' RETURNING ...`
 *    -> calls `releaseSlots` AT MOST ONCE and never overwrites a completed job.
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

  const claimed = await db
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
    .returning({
      userId: gradingJobs.userId,
      quotaDateKey: gradingJobs.quotaDateKey,
      quotaCost: gradingJobs.quotaCost,
    });

  const row = claimed[0];
  if (!row) {
    return { released: false, releasedSlots: 0 };
  }

  const cost = Number(row.quotaCost) || 0;
  if (cost > 0) {
    await releaseSlots(db, row.userId, row.quotaDateKey, cost);
    return { released: true, releasedSlots: cost };
  }

  return { released: false, releasedSlots: 0 };
}
