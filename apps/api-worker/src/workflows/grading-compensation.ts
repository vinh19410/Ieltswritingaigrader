import { sql } from 'drizzle-orm';
import { aiUsageLogs, createD1Client, toUtcIso24 } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import { releaseSlots } from '../services/quota-atomic';
import type { WorkerDeps } from '../types';
import type { GradingWorkflowParams } from './grading-types';

interface ClaimedFailedJobRow {
  user_id: string;
  quota_date_key: string;
  quota_cost: number;
}

export interface CompensationOutcome {
  released: boolean;
  releasedSlots: number;
}

/**
 * Compensates a failed `GradingWorkflow` or failed workflow launch:
 * 1. Best-effort delete of any temporary R2 upload key.
 * 2. Best-effort failed `ai_usage_logs` audit row.
 * 3. Atomic `UPDATE grading_jobs SET status = 'failed', error_code = ?1,
 *    quota_released = 1, updated_at = ?2 WHERE id = ?3 AND quota_released = 0
 *    RETURNING user_id, quota_date_key, quota_cost` -> calls `releaseSlots` AT MOST ONCE.
 */
export async function compensateFailedGradingJob(
  params: Pick<GradingWorkflowParams, 'jobId' | 'userId' | 'kind' | 'r2UploadKey'>,
  errorCode: string,
  errorMessage: string,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'now'>,
): Promise<CompensationOutcome> {
  if (params.r2UploadKey && env.R2_BUCKET) {
    await env.R2_BUCKET.delete(params.r2UploadKey).catch(() => undefined);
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

  const claimed = await db.all<ClaimedFailedJobRow>(
    sql`UPDATE grading_jobs
        SET status = 'failed',
            error_code = ${safeErrorCode},
            quota_released = 1,
            updated_at = ${nowIso}
        WHERE id = ${params.jobId} AND quota_released = 0
        RETURNING user_id, quota_date_key, quota_cost`,
  );

  const row = claimed[0];
  if (!row) {
    return { released: false, releasedSlots: 0 };
  }

  const cost = Number(row.quota_cost) || 0;
  if (cost > 0) {
    await releaseSlots(db, row.user_id, row.quota_date_key, cost);
    return { released: true, releasedSlots: cost };
  }

  return { released: false, releasedSlots: 0 };
}
