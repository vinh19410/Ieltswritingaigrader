import { and, eq } from 'drizzle-orm';
import type { EssaySubmission, GradingRewriteResponse } from '@writebuddy/contracts';
import {
  aiUsageLogs,
  essays,
  gradingJobs,
  gradingResults,
  gradingRewrites,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import { buildWordCountWarning } from '@writebuddy/domain';
import { buildErrorSummaryJson } from './grading-id';
import type { SingleGradedPayload, TokenUsageSummary } from './grading-types';

export interface EssayResultStmtInput {
  userId: string;
  jobIdKey: string;
  essayId: string;
  essay: EssaySubmission;
  questionSourceHash?: string;
  graded: SingleGradedPayload;
  nowIso: string;
}

export function buildEssayAndResultStatements(
  db: WriteBuddyD1Db,
  opts: EssayResultStmtInput,
) {
  const { userId, jobIdKey, essayId, essay, questionSourceHash, graded, nowIso } = opts;
  const wordCountWarning = buildWordCountWarning(essay.task, graded.wordCount);
  const errorSummaryJson = buildErrorSummaryJson(graded.validated.errors);
  const resultPayload = {
    ...graded.validated,
    overallBand: graded.overallBand,
    wordCount: graded.wordCount,
    ...(wordCountWarning ? { wordCountWarning } : {}),
  };

  const essayStmt = db
    .insert(essays)
    .values({
      id: essayId,
      userId,
      questionId: essay.questionId ?? null,
      task: essay.task,
      type: essay.type,
      submittedAt: nowIso,
      content: essay.content,
      question: essay.question,
      wordCount: graded.wordCount,
      questionSourceHash: questionSourceHash ?? null,
      jobId: jobIdKey,
    })
    .onConflictDoUpdate({
      target: essays.jobId,
      set: {
        content: essay.content,
        wordCount: graded.wordCount,
        questionSourceHash: questionSourceHash ?? null,
      },
    });

  const resultStmt = db
    .insert(gradingResults)
    .values({
      id: crypto.randomUUID(),
      userId,
      essayId,
      task: essay.task,
      overallBand: graded.overallBand,
      trBand: graded.validated.taskResponse.band,
      ccBand: graded.validated.coherenceCohesion.band,
      lrBand: graded.validated.lexicalResource.band,
      grBand: graded.validated.grammaticalRange.band,
      errorSummaryJson,
      resultJson: JSON.stringify(resultPayload),
      gradedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: gradingResults.essayId,
      set: {
        overallBand: graded.overallBand,
        trBand: graded.validated.taskResponse.band,
        ccBand: graded.validated.coherenceCohesion.band,
        lrBand: graded.validated.lexicalResource.band,
        grBand: graded.validated.grammaticalRange.band,
        errorSummaryJson,
        resultJson: JSON.stringify(resultPayload),
        gradedAt: nowIso,
      },
    });

  const usageStmt = db.insert(aiUsageLogs).values({
    id: crypto.randomUUID(),
    userId,
    type: 'grading',
    referenceId: essayId,
    model: graded.usage.model,
    promptTokens: graded.usage.promptTokens,
    completionTokens: graded.usage.completionTokens,
    totalTokens: graded.usage.totalTokens,
    error: graded.degradeError ?? null,
    createdAt: nowIso,
  });

  return [essayStmt, resultStmt, usageStmt] as const;
}

export function buildRewritePersistStatements(
  db: WriteBuddyD1Db,
  opts: {
    userId: string;
    jobId: string;
    submissionId: string;
    rewrite: GradingRewriteResponse;
    usage: TokenUsageSummary | null;
    nowIso: string;
  },
) {
  const { userId, jobId, submissionId, rewrite, usage, nowIso } = opts;
  const rewriteJson = JSON.stringify({
    fullEssayRewrite: rewrite.fullEssayRewrite,
    improvedEssayCollocations: rewrite.topicCollocations,
  });
  const scoreMetaJson = JSON.stringify({
    ...(rewrite.upgradedBands ? { upgradedBands: rewrite.upgradedBands } : {}),
    ...(rewrite.upgradedOverallBand ? { upgradedOverallBand: rewrite.upgradedOverallBand } : {}),
    ...(rewrite.wordCount ? { wordCount: rewrite.wordCount } : {}),
  });

  return [
    db
      .insert(gradingRewrites)
      .values({ essayId: submissionId, userId, rewriteJson, scoreMetaJson, updatedAt: nowIso })
      .onConflictDoUpdate({
        target: gradingRewrites.essayId,
        set: { rewriteJson, scoreMetaJson, updatedAt: nowIso },
      }),
    ...(usage
      ? [
          db.insert(aiUsageLogs).values({
            id: crypto.randomUUID(),
            userId,
            type: 'rewrite',
            referenceId: submissionId,
            model: usage.model,
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            totalTokens: usage.totalTokens,
            error: null,
            createdAt: nowIso,
          }),
        ]
      : []),
    db
      .update(gradingJobs)
      .set({ status: 'completed', essayId: submissionId, updatedAt: nowIso })
      .where(and(eq(gradingJobs.id, jobId), eq(gradingJobs.userId, userId))),
  ];
}
