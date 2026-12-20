import type { WorkerEnv } from '../env';
import type { GradingWorkflowParams, PersistedWorkflowSummary } from './grading-types';

export { runLoadInputStep } from './grading-load';
export { runCallOpenAiStep } from './grading-openai';
export { runPersistResultStep } from './grading-persist';

/**
 * Step 4 (`post-actions`): best-effort R2 temporary upload cleanup and
 * `grading.completed` queue enqueue (skipped for `rewrite` jobs).
 */
export async function runPostActionsStep(
  params: GradingWorkflowParams,
  persisted: PersistedWorkflowSummary,
  env: WorkerEnv,
): Promise<void> {
  const uploadKey = params.r2UploadKey ?? params.fileMeta?.r2UploadKey;
  if (uploadKey && env.R2_BUCKET) {
    await env.R2_BUCKET.delete(uploadKey).catch((err) => {
      console.warn(
        `[grading-workflow] Best-effort R2 delete failed for ${uploadKey}:`,
        err instanceof Error ? err.message : String(err),
      );
    });
  }

  if (params.kind === 'rewrite' || !env.EVENTS_QUEUE) return;
  if (!persisted.mode || !persisted.sendKey || !persisted.deepLinkSubmissionId) return;

  try {
    await env.EVENTS_QUEUE.send({
      type: 'grading.completed',
      userId: params.userId,
      mode: persisted.mode,
      sendKey: persisted.sendKey,
      deepLinkSubmissionId: persisted.deepLinkSubmissionId,
      overallBand: persisted.overallBand,
      breakdown: persisted.breakdown,
    });
  } catch (err) {
    console.warn(
      `[grading-workflow] Best-effort grading.completed enqueue failed for ${params.jobId}:`,
      err instanceof Error ? err.message : String(err),
    );
  }
}
