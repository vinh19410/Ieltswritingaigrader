import { sql } from 'drizzle-orm';
import {
  check,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const utc24 = (col: string) => sql.raw(`length(${col}) = 24 AND ${col} LIKE '%Z'`);
const nullableUtc24 = (col: string) =>
  sql.raw(`${col} IS NULL OR (length(${col}) = 24 AND ${col} LIKE '%Z')`);

/** One row per finished lesson. */
export const learnLessons = sqliteTable(
  'learn_lessons',
  {
    userId: text('user_id').notNull(),
    lessonId: text('lesson_id').notNull(),
    sentence: text('sentence'),
    completedAt: text('completed_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.lessonId] }),
    check('chk_learn_lessons_completed_at_utc24', utc24('completed_at')),
  ],
);

/** One row per question. `correct` goes from 0 to 1 when the learner gets it right in a later review. */
export const learnAnswers = sqliteTable(
  'learn_answers',
  {
    userId: text('user_id').notNull(),
    itemId: text('item_id').notNull(),
    correct: integer('correct').notNull(),
    answeredAt: text('answered_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.itemId] }),
    check('chk_learn_answers_correct', sql.raw('correct IN (0, 1)')),
    check('chk_learn_answers_answered_at_utc24', utc24('answered_at')),
  ],
);

/**
 * Paragraphs written for the course. They are not essays: history and progress never read them.
 * The row is written before the AI is asked, so a grading that dies half-way still leaves behind
 * which day's quota to give back. `feedback_json` stays NULL until the grading is finished.
 */
export const learnDrafts = sqliteTable(
  'learn_drafts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    taskId: text('task_id').notNull(),
    draftNo: integer('draft_no').notNull(),
    content: text('content').notNull(),
    paraphrasesJson: text('paraphrases_json').notNull(),
    wordCount: integer('word_count').notNull(),
    quotaDateKey: text('quota_date_key').notNull(),
    overallBand: real('overall_band'),
    feedbackJson: text('feedback_json'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('uq_learn_drafts_user_task_draft').on(t.userId, t.taskId, t.draftNo),
    check('chk_learn_drafts_created_at_utc24', utc24('created_at')),
  ],
);

/** The reminder each learner is waiting for; `remind_at` is NULL when there is none. */
export const learnReminders = sqliteTable(
  'learn_reminders',
  {
    userId: text('user_id').primaryKey(),
    remindAt: text('remind_at'),
    requestedAt: text('requested_at').notNull(),
    lastSentAt: text('last_sent_at'),
  },
  () => [
    check('chk_learn_reminders_remind_at_utc24', nullableUtc24('remind_at')),
    check('chk_learn_reminders_requested_at_utc24', utc24('requested_at')),
    check('chk_learn_reminders_last_sent_at_utc24', nullableUtc24('last_sent_at')),
  ],
);
