import { and, eq } from 'drizzle-orm';
import {
  createD1Client,
  essays,
  gradingJobs,
  gradingResults,
  gradingRewrites,
  toUtcIso24,
} from '@writebuddy/db-d1';
import type { EssaySubmission, LogicAnalysisItem, SentenceCorrection } from '@writebuddy/contracts';
import { extractOriginalBandsFromGrading } from '@writebuddy/domain';
import { getReplayableRewriteCache } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import { prepareR2UploadForGrading } from '../extraction/openai-file-bridge';
import { safeParseJsonObject } from '../services/grading-payload-mapper';
import type { WorkerDeps } from '../types';
import { randomHex24 } from './grading-id';
import type { GradingWorkflowParams, LoadedGradingInput } from './grading-types';
import { resolveTask1VisualIdentity } from './grading-visual-identity';

/**
 * Step 1 (`load-input`): transitions `grading_jobs.status = 'running'` on `first-primary`.
 * For `from_file`: validates R2 ownership + `head()` (404/413/MIME), extracts DOCX locally (0 OpenAI calls),
 * and defers PDF/image OpenAI extraction to Step 2 (`call-openai`, `retries: 0`).
 */
export async function runLoadInputStep(
  params: GradingWorkflowParams,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'resolveVisualHash' | 'now'>,
): Promise<LoadedGradingInput> {
  const db = createD1Client(env.DB, 'first-primary');
  const nowIso = toUtcIso24(deps?.now ? deps.now() : new Date());

  await db
    .update(gradingJobs)
    .set({ status: 'running', updatedAt: nowIso })
    .where(and(eq(gradingJobs.id, params.jobId), eq(gradingJobs.userId, params.userId)));

  if (params.kind === 'single') {
    if (!params.essay) throw new Error('MISSING_ESSAY_PAYLOAD');
    const visual = await resolveTask1VisualIdentity(db, params.essay, env, deps);
    return {
      kind: 'single',
      essayId: randomHex24(),
      essay: params.essay,
      ...(visual ? { questionSourceHash: visual.hash } : {}),
    };
  }

  if (params.kind === 'from_file') {
    if (!params.fileMeta) throw new Error('MISSING_FILE_META');
    const prepared = await prepareR2UploadForGrading(
      {
        userId: params.userId,
        r2UploadKey: params.fileMeta.r2UploadKey,
        filename: params.fileMeta.filename,
        contentType: params.fileMeta.contentType,
      },
      env,
    );
    const essay: EssaySubmission = {
      content: prepared.extractedText ?? '',
      question: params.fileMeta.question,
      task: params.fileMeta.task,
      type: params.fileMeta.type,
      ...(params.fileMeta.questionId ? { questionId: params.fileMeta.questionId } : {}),
    };
    const visual = await resolveTask1VisualIdentity(db, essay, env, deps);
    return {
      kind: 'from_file',
      essayId: randomHex24(),
      essay,
      ...(visual ? { questionSourceHash: visual.hash } : {}),
      ...(prepared.extractedText === undefined
        ? {
            pendingFileExtraction: {
              userId: params.userId,
              r2UploadKey: prepared.safeKey,
              filename: params.fileMeta.filename,
              contentType: params.fileMeta.contentType,
            },
          }
        : {}),
    };
  }

  if (params.kind === 'full_test') {
    if (!params.fullTest) throw new Error('MISSING_FULL_TEST_PAYLOAD');
    const hasTask1 = params.fullTest.task1.content.trim().length > 0;
    const hasTask2 = params.fullTest.task2.content.trim().length > 0;
    const visual = hasTask1
      ? await resolveTask1VisualIdentity(db, params.fullTest.task1, env, deps)
      : undefined;

    return {
      kind: 'full_test',
      sessionId: randomHex24(),
      ...(hasTask1 ? { task1EssayId: randomHex24() } : {}),
      ...(hasTask2 ? { task2EssayId: randomHex24() } : {}),
      task1: params.fullTest.task1,
      task2: params.fullTest.task2,
      ...(visual ? { task1QuestionSourceHash: visual.hash } : {}),
    };
  }

  const submissionId = params.rewriteSubmissionId;
  if (!submissionId) throw new Error('MISSING_REWRITE_SUBMISSION_ID');

  const [essayRows, gradingRows, rewriteRows] = await db.batch([
    db
      .select()
      .from(essays)
      .where(and(eq(essays.id, submissionId), eq(essays.userId, params.userId)))
      .limit(1),
    db.select().from(gradingResults).where(eq(gradingResults.essayId, submissionId)).limit(1),
    db.select().from(gradingRewrites).where(eq(gradingRewrites.essayId, submissionId)).limit(1),
  ]);

  const essayRow = essayRows[0];
  const gradingRow = gradingRows[0];
  if (!essayRow || !gradingRow) throw new Error('SUBMISSION_NOT_FOUND');

  const parsedResult = safeParseJsonObject(gradingRow.resultJson);
  const parsedRewrite = rewriteRows[0] ? safeParseJsonObject(rewriteRows[0].rewriteJson) : null;
  const parsedScoreMeta = rewriteRows[0] ? safeParseJsonObject(rewriteRows[0].scoreMetaJson) : null;
  const cached = getReplayableRewriteCache({
    ...parsedResult,
    overallBand: gradingRow.overallBand,
    ...(parsedRewrite ?? {}),
    ...(parsedScoreMeta ?? {}),
  });

  const essay: EssaySubmission = {
    content: essayRow.content,
    question: essayRow.question,
    task: essayRow.task as 'task1' | 'task2',
    type: essayRow.type as EssaySubmission['type'],
    ...(essayRow.questionId ? { questionId: essayRow.questionId } : {}),
  };

  if (cached) {
    return {
      kind: 'rewrite',
      submissionId,
      essay,
      originalBands: null,
      sourceCompleteness: essay.task === 'task1' ? 'unverifiable' : 'text_only',
      cachedRewrite: {
        fullEssayRewrite: cached.fullEssayRewrite,
        topicCollocations: cached.improvedEssayCollocations,
        ...(cached.upgradedBands ? { upgradedBands: cached.upgradedBands } : {}),
        ...(cached.upgradedOverallBand ? { upgradedOverallBand: cached.upgradedOverallBand } : {}),
        ...(cached.wordCount ? { wordCount: cached.wordCount } : {}),
      },
    };
  }

  const visual = essay.task === 'task1' && essayRow.questionSourceHash
    ? await resolveTask1VisualIdentity(db, essay, env, deps)
    : undefined;
  const visualVerified = Boolean(visual && visual.hash === essayRow.questionSourceHash);

  return {
    kind: 'rewrite',
    submissionId,
    essay,
    originalBands: extractOriginalBandsFromGrading({
      ...parsedResult,
      taskResponse: { band: gradingRow.trBand },
      coherenceCohesion: { band: gradingRow.ccBand },
      lexicalResource: { band: gradingRow.lrBand },
      grammaticalRange: { band: gradingRow.grBand },
    }),
    ...(Array.isArray(parsedResult.sentenceCorrections)
      ? { sentenceCorrections: parsedResult.sentenceCorrections as SentenceCorrection[] }
      : {}),
    ...(Array.isArray(parsedResult.logicAnalysis)
      ? { logicAnalysis: parsedResult.logicAnalysis as LogicAnalysisItem[] }
      : {}),
    sourceCompleteness:
      essay.task === 'task2' ? 'text_only' : visualVerified ? 'verified_visual' : 'unverifiable',
    ...(visualVerified && visual ? { visualImageUrl: visual.url } : {}),
  };
}
