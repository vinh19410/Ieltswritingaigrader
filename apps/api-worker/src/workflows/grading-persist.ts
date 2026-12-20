import { and, eq } from 'drizzle-orm';
import { fullTestOverallBand } from '@writebuddy/contracts';
import {
  createD1Client,
  fullTestSessions,
  gradingJobs,
  toUtcIso24,
} from '@writebuddy/db-d1';
import { buildGradingReportEmailBreakdown } from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import {
  buildEssayAndResultStatements,
  buildPartialTask2RefundStatements,
  buildRewritePersistStatements,
} from './grading-persist-builders';
import { DEFAULT_GRADING_MODEL } from './grading-rewrite-openai';
import type {
  GradingWorkflowParams,
  LoadedGradingInput,
  OpenAiStepOutput,
  PersistedWorkflowSummary,
} from './grading-types';

/**
 * Step 3 (`persist-result`): executes **1 atomic `db.batch()`** on `first-primary`.
 */
export async function runPersistResultStep(
  params: GradingWorkflowParams,
  loaded: LoadedGradingInput,
  aiOut: OpenAiStepOutput,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'now'>,
): Promise<PersistedWorkflowSummary> {
  const db = createD1Client(env.DB, 'first-primary');
  const nowIso = toUtcIso24(deps?.now ? deps.now() : new Date());

  if (
    (loaded.kind === 'single' || loaded.kind === 'from_file')
    && (aiOut.kind === 'single' || aiOut.kind === 'from_file')
  ) {
    const essayToPersist = aiOut.extractedEssayContent
      ? { ...loaded.essay, content: aiOut.extractedEssayContent }
      : loaded.essay;
    const coreStmts = buildEssayAndResultStatements(db, {
      userId: params.userId,
      jobIdKey: params.jobId,
      essayId: loaded.essayId,
      essay: essayToPersist,
      questionSourceHash: loaded.questionSourceHash,
      graded: aiOut.graded,
      nowIso,
    });
    const jobStmt = db
      .update(gradingJobs)
      .set({ status: 'completed', essayId: loaded.essayId, updatedAt: nowIso })
      .where(and(eq(gradingJobs.id, params.jobId), eq(gradingJobs.userId, params.userId)));

    await db.batch([...coreStmts, jobStmt]);

    return {
      essayId: loaded.essayId,
      mode: 'single',
      sendKey: loaded.essayId,
      deepLinkSubmissionId: loaded.essayId,
      overallBand: aiOut.graded.overallBand,
      breakdown: buildGradingReportEmailBreakdown({
        mode: 'single',
        taskResponseBand: aiOut.graded.validated.taskResponse.band,
        coherenceCohesionBand: aiOut.graded.validated.coherenceCohesion.band,
        lexicalResourceBand: aiOut.graded.validated.lexicalResource.band,
        grammaticalRangeBand: aiOut.graded.validated.grammaticalRange.band,
      }),
    };
  }

  if (loaded.kind === 'rewrite' && aiOut.kind === 'rewrite') {
    const stmts = buildRewritePersistStatements(db, {
      userId: params.userId,
      jobId: params.jobId,
      submissionId: loaded.submissionId,
      rewrite: aiOut.rewrite,
      usage: aiOut.usage,
      nowIso,
    });
    await db.batch(stmts as unknown as readonly [(typeof stmts)[number], ...(typeof stmts)[number][]]);
    return { essayId: loaded.submissionId };
  }

  if (loaded.kind !== 'full_test' || aiOut.kind !== 'full_test') {
    throw new Error('MISMATCHED_WORKFLOW_STEP_STATE');
  }

  const batchStmts: unknown[] = [];
  if (aiOut.task1Graded && loaded.task1EssayId) {
    batchStmts.push(
      ...buildEssayAndResultStatements(db, {
        userId: params.userId,
        jobIdKey: `${params.jobId}:task1`,
        essayId: loaded.task1EssayId,
        essay: loaded.task1,
        questionSourceHash: loaded.task1QuestionSourceHash,
        graded: aiOut.task1Graded,
        nowIso,
      }),
    );
  }
  if (aiOut.task2Graded && loaded.task2EssayId) {
    batchStmts.push(
      ...buildEssayAndResultStatements(db, {
        userId: params.userId,
        jobIdKey: `${params.jobId}:task2`,
        essayId: loaded.task2EssayId,
        essay: loaded.task2,
        graded: aiOut.task2Graded,
        nowIso,
      }),
    );
  }

  const isPartialTask2Failure = Boolean(aiOut.task2Error && loaded.task2EssayId);
  const task1SubId = aiOut.task1Graded ? (loaded.task1EssayId ?? null) : null;
  const task2SubId = aiOut.task2Graded ? (loaded.task2EssayId ?? null) : null;
  const metaJson = JSON.stringify({
    status: aiOut.task2Error ? 'partial' : 'completed',
    ...(aiOut.task2Error ? { task2Error: aiOut.task2Error } : {}),
    ...(!task1SubId ? { task1NoResponseEssay: loaded.task1 } : {}),
    ...(!task2SubId && !aiOut.task2Error ? { task2NoResponseEssay: loaded.task2 } : {}),
  });

  batchStmts.push(
    db
      .insert(fullTestSessions)
      .values({
        id: loaded.sessionId,
        userId: params.userId,
        task1SubmissionId: task1SubId,
        task2SubmissionId: task2SubId,
        metaJson,
        createdAt: nowIso,
      })
      .onConflictDoUpdate({
        target: fullTestSessions.id,
        set: { task1SubmissionId: task1SubId, task2SubmissionId: task2SubId, metaJson },
      }),
  );

  if (isPartialTask2Failure) {
    batchStmts.push(
      ...buildPartialTask2RefundStatements(db, {
        userId: params.userId,
        jobId: params.jobId,
        model: env.OPENAI_MODEL?.trim() || DEFAULT_GRADING_MODEL,
        errorMessage: aiOut.task2FailureMessage || aiOut.task2Error || 'Task 2 grading failed',
        nowIso,
      }),
    );
  }

  // Must run AFTER partial quota refund so `EXISTS (... quota_released = 0)` fires at most once.
  batchStmts.push(
    db
      .update(gradingJobs)
      .set({
        status: 'completed',
        essayId: loaded.sessionId,
        ...(isPartialTask2Failure ? { quotaReleased: 1 } : {}),
        updatedAt: nowIso,
      })
      .where(and(eq(gradingJobs.id, params.jobId), eq(gradingJobs.userId, params.userId))),
  );

  await db.batch(batchStmts as unknown as readonly [never, ...never[]]);

  const deepLinkSubmissionId = task2SubId ?? task1SubId ?? undefined;
  const t1Band = aiOut.task1Graded ? aiOut.task1Graded.overallBand : 0;
  const t2Band = aiOut.task2Graded ? aiOut.task2Graded.overallBand : aiOut.task2Error ? null : 0;
  const combinedBand = t2Band !== null ? fullTestOverallBand(t1Band, t2Band) : undefined;

  return {
    essayId: loaded.sessionId,
    ...(deepLinkSubmissionId
      ? {
          mode: 'full-test' as const,
          sendKey: loaded.sessionId,
          deepLinkSubmissionId,
          ...(combinedBand !== undefined ? { overallBand: combinedBand } : {}),
          breakdown: buildGradingReportEmailBreakdown({
            mode: 'full-test',
            task1Band: t1Band,
            task2Band: t2Band,
          }),
        }
      : {}),
  };
}
