import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import { HTTPException } from 'hono/http-exception';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import { compensateFailedGradingJob } from './grading-compensation';
import {
  runCallOpenAiStep,
  runLoadInputStep,
  runPersistResultStep,
  runPostActionsStep,
} from './grading-steps';
import type {
  GradingWorkflowParams,
  PersistedWorkflowSummary,
  WorkflowStepLike,
} from './grading-types';

export interface GradingWorkflowRunOutcome {
  status: 'completed' | 'failed';
  essayId?: string;
  errorCode?: string;
}

function classifyWorkflowErrorCode(err: unknown): string {
  if (err instanceof HTTPException) {
    if (err.status === 413) return 'PAYLOAD_TOO_LARGE';
    if (err.status === 422) return 'EXTRACTION_EMPTY';
    if (err.status === 403) return 'UPLOAD_KEY_FORBIDDEN';
    if (err.status === 404) return 'UPLOAD_NOT_FOUND';
    return `HTTP_${err.status}`;
  }
  if (err instanceof Error) {
    if (err.message.startsWith('REWRITE_INVALID:')) return 'REWRITE_VALIDATION_FAILED';
    if (err.name === 'GradingResponseRejection') return 'AI_RESPONSE_INVALID';
    if (err.message === 'SUBMISSION_NOT_FOUND') return 'SUBMISSION_NOT_FOUND';
  }
  return 'GRADING_WORKFLOW_FAILED';
}

/**
 * Testable core of `GradingWorkflow`:
 * - Step 1 (`load-input`): mark running + load minimal D1/R2 input
 * - Step 2 (`call-openai`): `retries: { limit: 0 }`, ZERO D1 calls (`env` omits `DB`)
 * - Step 3 (`persist-result`): 1 atomic `db.batch()` on `first-primary`
 * - Step 4 (`post-actions`): best-effort R2 delete + `grading.completed` enqueue
 * - Failure compensation: marks failed, logs AI usage, refunds quota AT MOST ONCE.
 */
export async function executeGradingWorkflow(
  params: GradingWorkflowParams,
  env: WorkerEnv,
  step: WorkflowStepLike,
  deps?: WorkerDeps,
): Promise<GradingWorkflowRunOutcome> {
  let persisted: PersistedWorkflowSummary;

  try {
    const loaded = await step.do('load-input', () => runLoadInputStep(params, env, deps));

    const { DB: _forbiddenDb, ...openAiOnlyEnv } = env;
    const aiOut = await step.do(
      'call-openai',
      { retries: { limit: 0, delay: '1 second' } },
      () => runCallOpenAiStep(loaded, openAiOnlyEnv, deps),
    );

    persisted = await step.do('persist-result', () =>
      runPersistResultStep(params, loaded, aiOut, env, deps),
    );
  } catch (err) {
    const errorCode = classifyWorkflowErrorCode(err);
    const errorMessage = err instanceof Error ? err.message : String(err);
    await step.do('compensate-failure', () =>
      compensateFailedGradingJob(params, errorCode, errorMessage, env, deps),
    );
    return { status: 'failed', errorCode };
  }

  await step.do('post-actions', () => runPostActionsStep(params, persisted, env));
  return { status: 'completed', essayId: persisted.essayId };
}

export class GradingWorkflow extends WorkflowEntrypoint<WorkerEnv, GradingWorkflowParams> {
  async run(
    event: Readonly<WorkflowEvent<GradingWorkflowParams>>,
    step: WorkflowStep,
  ): Promise<GradingWorkflowRunOutcome> {
    return executeGradingWorkflow(event.payload, this.env, step as unknown as WorkflowStepLike);
  }
}
