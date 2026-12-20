import { sql } from 'drizzle-orm';
import {
  check,
  index,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

const utc24 = (col: string) => sql.raw(`length(${col}) = 24 AND ${col} LIKE '%Z'`);
const nullableUtc24 = (col: string) =>
  sql.raw(`${col} IS NULL OR (length(${col}) = 24 AND ${col} LIKE '%Z')`);

export const writingQuestions = sqliteTable(
  'writing_questions',
  {
    id: text('id').primaryKey(),
    contentHash: text('content_hash').notNull().unique(),
    task: text('task').notNull(),
    type: text('type').notNull().default(''),
    status: text('status').notNull(),
    title: text('title').notNull(),
    promptText: text('prompt_text').notNull(),
    sourceUrl: text('source_url'),
    sourceImageUrl: text('source_image_url'),
    tagsJson: text('tags_json').notNull().default('[]'),
    visualInventoryJson: text('visual_inventory_json'),
    metaJson: text('meta_json'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('idx_writing_questions_task_status').on(t.task, t.status),
    index('idx_writing_questions_status_created').on(t.status, t.createdAt),
    index('idx_writing_questions_status_task_created_id').on(t.status, t.task, t.createdAt, t.id),
    index('idx_writing_questions_status_task_type_created_id').on(
      t.status,
      t.task,
      t.type,
      t.createdAt,
      t.id,
    ),
    index('idx_writing_questions_source_url').on(t.sourceUrl),
    check('chk_writing_questions_created_at_utc24', utc24('created_at')),
    check('chk_writing_questions_updated_at_utc24', utc24('updated_at')),
  ],
);

export const writingQuestionSurfaces = sqliteTable(
  'writing_question_surfaces',
  {
    questionId: text('question_id')
      .notNull()
      .references(() => writingQuestions.id),
    surfaceType: text('surface_type').notNull(),
    version: text('version').notNull(),
    sourceHash: text('source_hash').notNull(),
    generatedAt: text('generated_at').notNull(),
    payloadJson: text('payload_json').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.questionId, t.surfaceType, t.version] }),
    check('chk_wq_surfaces_generated_at_utc24', utc24('generated_at')),
  ],
);

export const writingQuestionRawPayloads = sqliteTable(
  'writing_question_raw_payloads',
  {
    questionId: text('question_id')
      .primaryKey()
      .references(() => writingQuestions.id),
    rawPayloadJson: text('raw_payload_json'),
    rawPayloadR2Key: text('raw_payload_r2_key'),
    updatedAt: text('updated_at').notNull(),
  },
  () => [check('chk_wq_raw_payloads_updated_at_utc24', utc24('updated_at'))],
);

export const crawlRuns = sqliteTable(
  'crawl_runs',
  {
    id: text('id').primaryKey(),
    idempotencyKey: text('idempotency_key').unique(),
    status: text('status').notNull(),
    statsJson: text('stats_json').notNull(),
    orphanCandidatesJson: text('orphan_candidates_json'),
    startedAt: text('started_at').notNull(),
    finishedAt: text('finished_at'),
  },
  (t) => [
    index('idx_crawl_runs_finished_at').on(t.finishedAt),
    check('chk_crawl_runs_started_at_utc24', utc24('started_at')),
    check('chk_crawl_runs_finished_at_utc24', nullableUtc24('finished_at')),
  ],
);
