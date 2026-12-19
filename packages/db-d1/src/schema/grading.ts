import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

const utc24 = (col: string) => sql.raw(`length(${col}) = 24 AND ${col} LIKE '%Z'`);

export const essays = sqliteTable(
  'essays',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    questionId: text('question_id'),
    task: text('task').notNull(),
    type: text('type').notNull(),
    submittedAt: text('submitted_at').notNull(),
    content: text('content').notNull(),
    question: text('question').notNull(),
    wordCount: integer('word_count').notNull(),
    questionSourceHash: text('question_source_hash'),
    jobId: text('job_id').unique(),
  },
  (t) => [
    index('idx_essays_user_submitted').on(t.userId, t.submittedAt),
    index('idx_essays_user_question_submitted').on(t.userId, t.questionId, t.submittedAt),
    index('idx_essays_question_id').on(t.questionId),
    check('chk_essays_submitted_at_utc24', utc24('submitted_at')),
  ],
);

export const gradingResults = sqliteTable(
  'grading_results',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    essayId: text('essay_id')
      .notNull()
      .unique()
      .references(() => essays.id),
    task: text('task').notNull(),
    overallBand: real('overall_band').notNull(),
    trBand: real('tr_band').notNull(),
    ccBand: real('cc_band').notNull(),
    lrBand: real('lr_band').notNull(),
    grBand: real('gr_band').notNull(),
    errorSummaryJson: text('error_summary_json').notNull(),
    resultJson: text('result_json').notNull(),
    gradedAt: text('graded_at').notNull(),
  },
  (t) => [
    index('idx_grading_results_user_graded').on(t.userId, t.gradedAt),
    index('idx_grading_results_graded_user').on(t.gradedAt, t.userId),
    check('chk_grading_results_graded_at_utc24', utc24('graded_at')),
  ],
);

export const gradingRewrites = sqliteTable(
  'grading_rewrites',
  {
    essayId: text('essay_id')
      .primaryKey()
      .references(() => essays.id),
    userId: text('user_id').notNull(),
    rewriteJson: text('rewrite_json').notNull(),
    scoreMetaJson: text('score_meta_json').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  () => [check('chk_grading_rewrites_updated_at_utc24', utc24('updated_at'))],
);

export const fullTestSessions = sqliteTable(
  'full_test_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    task1SubmissionId: text('task1_submission_id'),
    task2SubmissionId: text('task2_submission_id'),
    metaJson: text('meta_json'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    index('idx_full_test_sessions_user_created').on(t.userId, t.createdAt),
    check('chk_full_test_sessions_created_at_utc24', utc24('created_at')),
  ],
);

export const userProgressStats = sqliteTable(
  'user_progress_stats',
  {
    userId: text('user_id').primaryKey(),
    overallBand: real('overall_band').notNull(),
    firstBand: real('first_band').notNull(),
    bandImprovement: real('band_improvement').notNull(),
    statsJson: text('stats_json').notNull(),
    lastUpdatedAt: text('last_updated_at').notNull(),
  },
  () => [check('chk_user_progress_stats_updated_at_utc24', utc24('last_updated_at'))],
);

export const gradingJobs = sqliteTable(
  'grading_jobs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    kind: text('kind').notNull(),
    status: text('status').notNull(),
    essayId: text('essay_id'),
    quotaCost: integer('quota_cost').notNull().default(1),
    quotaDateKey: text('quota_date_key').notNull(),
    quotaReleased: integer('quota_released').notNull().default(0),
    r2UploadKey: text('r2_upload_key'),
    errorCode: text('error_code'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('idx_grading_jobs_user_created').on(t.userId, t.createdAt),
    check('chk_grading_jobs_kind', sql.raw("kind IN ('single', 'from_file', 'full_test', 'rewrite')")),
    check('chk_grading_jobs_status', sql.raw("status IN ('queued', 'running', 'completed', 'failed')")),
    check('chk_grading_jobs_quota_released_bool', sql.raw('quota_released IN (0, 1)')),
    check('chk_grading_jobs_created_at_utc24', utc24('created_at')),
    check('chk_grading_jobs_updated_at_utc24', utc24('updated_at')),
  ],
);
