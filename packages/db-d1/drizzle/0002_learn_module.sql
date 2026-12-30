CREATE TABLE `learn_answers` (
	`user_id` text NOT NULL,
	`item_id` text NOT NULL,
	`correct` integer NOT NULL,
	`answered_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `item_id`),
	CONSTRAINT "chk_learn_answers_correct" CHECK(correct IN (0, 1)),
	CONSTRAINT "chk_learn_answers_answered_at_utc24" CHECK(length(answered_at) = 24 AND answered_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `learn_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`task_id` text NOT NULL,
	`draft_no` integer NOT NULL,
	`content` text NOT NULL,
	`paraphrases_json` text NOT NULL,
	`word_count` integer NOT NULL,
	`quota_date_key` text NOT NULL,
	`overall_band` real,
	`feedback_json` text,
	`created_at` text NOT NULL,
	CONSTRAINT "chk_learn_drafts_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_learn_drafts_user_task_draft` ON `learn_drafts` (`user_id`,`task_id`,`draft_no`);--> statement-breakpoint
CREATE TABLE `learn_lessons` (
	`user_id` text NOT NULL,
	`lesson_id` text NOT NULL,
	`sentence` text,
	`completed_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `lesson_id`),
	CONSTRAINT "chk_learn_lessons_completed_at_utc24" CHECK(length(completed_at) = 24 AND completed_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `learn_reminders` (
	`user_id` text PRIMARY KEY NOT NULL,
	`remind_at` text,
	`requested_at` text NOT NULL,
	`last_sent_at` text,
	CONSTRAINT "chk_learn_reminders_remind_at_utc24" CHECK(remind_at IS NULL OR (length(remind_at) = 24 AND remind_at LIKE '%Z')),
	CONSTRAINT "chk_learn_reminders_requested_at_utc24" CHECK(length(requested_at) = 24 AND requested_at LIKE '%Z'),
	CONSTRAINT "chk_learn_reminders_last_sent_at_utc24" CHECK(last_sent_at IS NULL OR (length(last_sent_at) = 24 AND last_sent_at LIKE '%Z'))
) STRICT;
