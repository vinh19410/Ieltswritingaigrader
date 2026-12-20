import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  gradingJobPollResponseSchema,
  type EssaySubmission,
  type FullTestTaskResult,
  type GradingJobKind,
  type GradingJobStatus,
} from '@writebuddy/contracts';
import {
  essays,
  fullTestSessions,
  gradingJobs,
  gradingResults,
  gradingRewrites,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import { mapGradingPayload, safeParseJsonObject } from '../../services/grading-payload-mapper';
import type { AppEnv, WorkerDeps } from '../../types';
import { createNoResponseGradingResult } from '../../workflows/grading-id';
import { requireUserId } from '../user/request-helpers';

async function loadSingleGradingResult(
  db: WriteBuddyD1Db,
  userId: string,
  essayId: string,
): Promise<Record<string, unknown> | null> {
  const [essayRows, gradingRows, rewriteRows] = await db.batch([
    db
      .select()
      .from(essays)
      .where(and(eq(essays.id, essayId), eq(essays.userId, userId)))
      .limit(1),
    db.select().from(gradingResults).where(eq(gradingResults.essayId, essayId)).limit(1),
    db.select().from(gradingRewrites).where(eq(gradingRewrites.essayId, essayId)).limit(1),
  ]);

  const essay = essayRows[0];
  if (!essay) return null;

  const mapped = mapGradingPayload(gradingRows[0], rewriteRows[0], {
    fallbackWordCount: essay.wordCount,
    submissionId: essay.id,
  });
  if (!mapped) return null;

  return {
    ...mapped,
    essay: {
      content: essay.content,
      question: essay.question,
      task: essay.task,
      type: essay.type,
      ...(essay.questionId ? { questionId: essay.questionId } : {}),
    },
    submissionId: essay.id,
  };
}

async function loadFullTestResult(
  db: WriteBuddyD1Db,
  userId: string,
  sessionId: string,
): Promise<Record<string, unknown> | null> {
  const sessionRows = await db
    .select()
    .from(fullTestSessions)
    .where(and(eq(fullTestSessions.id, sessionId), eq(fullTestSessions.userId, userId)))
    .limit(1);

  const session = sessionRows[0];
  if (!session) return null;

  const meta = safeParseJsonObject(session.metaJson);
  const task1Loaded = session.task1SubmissionId
    ? await loadSingleGradingResult(db, userId, session.task1SubmissionId)
    : null;
  const task2Loaded = session.task2SubmissionId
    ? await loadSingleGradingResult(db, userId, session.task2SubmissionId)
    : null;

  const task1Result: FullTestTaskResult | null =
    (task1Loaded as FullTestTaskResult | null)
    ?? (meta.task1NoResponseEssay
      ? createNoResponseGradingResult(meta.task1NoResponseEssay as EssaySubmission)
      : null);

  if (meta.status === 'partial' && typeof meta.task2Error === 'string') {
    return {
      status: 'partial',
      task1Result,
      task2Error: meta.task2Error,
      fullTestSessionId: session.id,
    };
  }

  const task2Result: FullTestTaskResult | null =
    (task2Loaded as FullTestTaskResult | null)
    ?? (meta.task2NoResponseEssay
      ? createNoResponseGradingResult(meta.task2NoResponseEssay as EssaySubmission)
      : null);

  return {
    status: 'completed',
    task1Result,
    task2Result,
    fullTestSessionId: session.id,
  };
}

async function loadRewriteResult(
  db: WriteBuddyD1Db,
  userId: string,
  submissionId: string,
): Promise<Record<string, unknown> | null> {
  const rows = await db
    .select()
    .from(gradingRewrites)
    .where(and(eq(gradingRewrites.essayId, submissionId), eq(gradingRewrites.userId, userId)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const rewrite = safeParseJsonObject(row.rewriteJson);
  const scoreMeta = safeParseJsonObject(row.scoreMetaJson);

  return {
    fullEssayRewrite: rewrite.fullEssayRewrite,
    topicCollocations: rewrite.improvedEssayCollocations,
    ...(scoreMeta.upgradedBands ? { upgradedBands: scoreMeta.upgradedBands } : {}),
    ...(typeof scoreMeta.upgradedOverallBand === 'number'
      ? { upgradedOverallBand: scoreMeta.upgradedOverallBand }
      : {}),
    ...(typeof scoreMeta.wordCount === 'number' ? { wordCount: scoreMeta.wordCount } : {}),
  };
}

export function createGradingJobRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.get('/grading/jobs/:id', auth, async (c) => {
    const userId = requireUserId(c);
    const jobId = c.req.param('id');
    const db = c.get('db');

    const rows = await db
      .select()
      .from(gradingJobs)
      .where(and(eq(gradingJobs.id, jobId), eq(gradingJobs.userId, userId)))
      .limit(1);

    const job = rows[0];
    if (!job) {
      throw new HTTPException(404, { message: 'Grading job not found' });
    }

    const base = {
      jobId: job.id,
      kind: job.kind as GradingJobKind,
      status: job.status as GradingJobStatus,
    };

    if (job.status === 'failed') {
      return c.json(gradingJobPollResponseSchema.parse({ ...base, errorCode: job.errorCode }), 200);
    }

    if (job.status !== 'completed' || !job.essayId) {
      return c.json(gradingJobPollResponseSchema.parse(base), 200);
    }

    let result: Record<string, unknown> | null = null;
    if (job.kind === 'single' || job.kind === 'from_file') {
      result = await loadSingleGradingResult(db, userId, job.essayId);
    } else if (job.kind === 'full_test') {
      result = await loadFullTestResult(db, userId, job.essayId);
    } else if (job.kind === 'rewrite') {
      result = await loadRewriteResult(db, userId, job.essayId);
    }

    return c.json(gradingJobPollResponseSchema.parse({ ...base, result }), 200);
  });

  return router;
}
