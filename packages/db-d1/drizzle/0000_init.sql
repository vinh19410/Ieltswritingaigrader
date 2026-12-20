CREATE TABLE `leaderboard_user_identities` (
	`user_id` text PRIMARY KEY NOT NULL,
	`display_name` text,
	`avatar_url` text,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_leaderboard_identities_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `throttle_config` (
	`plan` text PRIMARY KEY NOT NULL,
	`daily_soft_cap` integer NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_throttle_config_enabled_bool" CHECK(enabled IN (0, 1)),
	CONSTRAINT "chk_throttle_config_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `user_daily_quotas` (
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `date`),
	CONSTRAINT "chk_user_daily_quotas_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_user_daily_quotas_created_at` ON `user_daily_quotas` (`created_at`);--> statement-breakpoint
CREATE TABLE `user_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`target_band` real,
	`current_band` real,
	`email_grading_pdf` integer DEFAULT 1 NOT NULL,
	`onboarding_completed` integer DEFAULT 0 NOT NULL,
	`onboarding_json` text,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_user_settings_email_pdf_bool" CHECK(email_grading_pdf IN (0, 1)),
	CONSTRAINT "chk_user_settings_onboarding_completed_bool" CHECK(onboarding_completed IN (0, 1)),
	CONSTRAINT "chk_user_settings_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`clerk_id` text NOT NULL,
	`tier` text DEFAULT 'free' NOT NULL,
	`renewal_reminder_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_users_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z'),
	CONSTRAINT "chk_users_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z'),
	CONSTRAINT "chk_users_renewal_reminder_utc24" CHECK(renewal_reminder_at IS NULL OR (length(renewal_reminder_at) = 24 AND renewal_reminder_at LIKE '%Z'))
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `users_clerk_id_unique` ON `users` (`clerk_id`);--> statement-breakpoint
CREATE TABLE `essays` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`question_id` text,
	`task` text NOT NULL,
	`type` text NOT NULL,
	`submitted_at` text NOT NULL,
	`content` text NOT NULL,
	`question` text NOT NULL,
	`word_count` integer NOT NULL,
	`question_source_hash` text,
	`job_id` text,
	CONSTRAINT "chk_essays_submitted_at_utc24" CHECK(length(submitted_at) = 24 AND submitted_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `essays_job_id_unique` ON `essays` (`job_id`);--> statement-breakpoint
CREATE INDEX `idx_essays_user_submitted` ON `essays` (`user_id`,`submitted_at`);--> statement-breakpoint
CREATE INDEX `idx_essays_user_question_submitted` ON `essays` (`user_id`,`question_id`,`submitted_at`);--> statement-breakpoint
CREATE INDEX `idx_essays_question_id` ON `essays` (`question_id`);--> statement-breakpoint
CREATE TABLE `full_test_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`task1_submission_id` text,
	`task2_submission_id` text,
	`meta_json` text,
	`created_at` text NOT NULL,
	CONSTRAINT "chk_full_test_sessions_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_full_test_sessions_user_created` ON `full_test_sessions` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `grading_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`essay_id` text,
	`quota_cost` integer DEFAULT 1 NOT NULL,
	`quota_date_key` text NOT NULL,
	`quota_released` integer DEFAULT 0 NOT NULL,
	`r2_upload_key` text,
	`error_code` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_grading_jobs_kind" CHECK(kind IN ('single', 'from_file', 'full_test', 'rewrite')),
	CONSTRAINT "chk_grading_jobs_status" CHECK(status IN ('queued', 'running', 'completed', 'failed')),
	CONSTRAINT "chk_grading_jobs_quota_released_bool" CHECK(quota_released IN (0, 1)),
	CONSTRAINT "chk_grading_jobs_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z'),
	CONSTRAINT "chk_grading_jobs_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `grading_jobs_idempotency_key_unique` ON `grading_jobs` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `idx_grading_jobs_user_created` ON `grading_jobs` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `grading_results` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`essay_id` text NOT NULL,
	`task` text NOT NULL,
	`overall_band` real NOT NULL,
	`tr_band` real NOT NULL,
	`cc_band` real NOT NULL,
	`lr_band` real NOT NULL,
	`gr_band` real NOT NULL,
	`error_summary_json` text NOT NULL,
	`result_json` text NOT NULL,
	`graded_at` text NOT NULL,
	FOREIGN KEY (`essay_id`) REFERENCES `essays`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "chk_grading_results_graded_at_utc24" CHECK(length(graded_at) = 24 AND graded_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `grading_results_essay_id_unique` ON `grading_results` (`essay_id`);--> statement-breakpoint
CREATE INDEX `idx_grading_results_user_graded` ON `grading_results` (`user_id`,`graded_at`);--> statement-breakpoint
CREATE INDEX `idx_grading_results_graded_user` ON `grading_results` (`graded_at`,`user_id`);--> statement-breakpoint
CREATE TABLE `grading_rewrites` (
	`essay_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`rewrite_json` text NOT NULL,
	`score_meta_json` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`essay_id`) REFERENCES `essays`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "chk_grading_rewrites_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `user_progress_stats` (
	`user_id` text PRIMARY KEY NOT NULL,
	`overall_band` real NOT NULL,
	`first_band` real NOT NULL,
	`band_improvement` real NOT NULL,
	`stats_json` text NOT NULL,
	`last_updated_at` text NOT NULL,
	CONSTRAINT "chk_user_progress_stats_updated_at_utc24" CHECK(length(last_updated_at) = 24 AND last_updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `crawl_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`idempotency_key` text,
	`status` text NOT NULL,
	`stats_json` text NOT NULL,
	`orphan_candidates_json` text,
	`started_at` text NOT NULL,
	`finished_at` text,
	CONSTRAINT "chk_crawl_runs_started_at_utc24" CHECK(length(started_at) = 24 AND started_at LIKE '%Z'),
	CONSTRAINT "chk_crawl_runs_finished_at_utc24" CHECK(finished_at IS NULL OR (length(finished_at) = 24 AND finished_at LIKE '%Z'))
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `crawl_runs_idempotency_key_unique` ON `crawl_runs` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `idx_crawl_runs_finished_at` ON `crawl_runs` (`finished_at`);--> statement-breakpoint
CREATE TABLE `writing_question_raw_payloads` (
	`question_id` text PRIMARY KEY NOT NULL,
	`raw_payload_json` text,
	`raw_payload_r2_key` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`question_id`) REFERENCES `writing_questions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "chk_wq_raw_payloads_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `writing_question_surfaces` (
	`question_id` text NOT NULL,
	`surface_type` text NOT NULL,
	`version` text NOT NULL,
	`source_hash` text NOT NULL,
	`generated_at` text NOT NULL,
	`payload_json` text NOT NULL,
	PRIMARY KEY(`question_id`, `surface_type`, `version`),
	FOREIGN KEY (`question_id`) REFERENCES `writing_questions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "chk_wq_surfaces_generated_at_utc24" CHECK(length(generated_at) = 24 AND generated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `writing_questions` (
	`id` text PRIMARY KEY NOT NULL,
	`content_hash` text NOT NULL,
	`task` text NOT NULL,
	`type` text DEFAULT '' NOT NULL,
	`status` text NOT NULL,
	`title` text NOT NULL,
	`prompt_text` text NOT NULL,
	`source_url` text,
	`source_image_url` text,
	`tags_json` text DEFAULT '[]' NOT NULL,
	`visual_inventory_json` text,
	`meta_json` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_writing_questions_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z'),
	CONSTRAINT "chk_writing_questions_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `writing_questions_content_hash_unique` ON `writing_questions` (`content_hash`);--> statement-breakpoint
CREATE INDEX `idx_writing_questions_task_status` ON `writing_questions` (`task`,`status`);--> statement-breakpoint
CREATE INDEX `idx_writing_questions_status_created` ON `writing_questions` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_writing_questions_status_task_created_id` ON `writing_questions` (`status`,`task`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_writing_questions_status_task_type_created_id` ON `writing_questions` (`status`,`task`,`type`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_writing_questions_source_url` ON `writing_questions` (`source_url`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`order_code` text NOT NULL,
	`user_id` text NOT NULL,
	`tier` text NOT NULL,
	`period` text NOT NULL,
	`amount` integer NOT NULL,
	`status` text NOT NULL,
	`expires_at` text NOT NULL,
	`completed_at` text,
	`created_at` text NOT NULL,
	CONSTRAINT "chk_orders_expires_at_utc24" CHECK(length(expires_at) = 24 AND expires_at LIKE '%Z'),
	CONSTRAINT "chk_orders_completed_at_utc24" CHECK(completed_at IS NULL OR (length(completed_at) = 24 AND completed_at LIKE '%Z')),
	CONSTRAINT "chk_orders_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_order_code_unique` ON `orders` (`order_code`);--> statement-breakpoint
CREATE INDEX `idx_orders_user_status` ON `orders` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_orders_status_expires_at` ON `orders` (`status`,`expires_at`);--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`tier` text NOT NULL,
	`period` text NOT NULL,
	`status` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`auto_renew` integer DEFAULT 1 NOT NULL,
	`last_reminder_sent` text,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_subscriptions_auto_renew_bool" CHECK(auto_renew IN (0, 1)),
	CONSTRAINT "chk_subscriptions_start_date_utc24" CHECK(length(start_date) = 24 AND start_date LIKE '%Z'),
	CONSTRAINT "chk_subscriptions_end_date_utc24" CHECK(length(end_date) = 24 AND end_date LIKE '%Z'),
	CONSTRAINT "chk_subscriptions_last_reminder_utc24" CHECK(last_reminder_sent IS NULL OR (length(last_reminder_sent) = 24 AND last_reminder_sent LIKE '%Z')),
	CONSTRAINT "chk_subscriptions_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `subscriptions_user_id_unique` ON `subscriptions` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_subscriptions_status_end_date` ON `subscriptions` (`status`,`end_date`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`sepay_id` text NOT NULL,
	`user_id` text,
	`order_id` text,
	`order_code` text,
	`amount` integer NOT NULL,
	`status` text NOT NULL,
	`transaction_date` text NOT NULL,
	`raw_payload_json` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "chk_transactions_status" CHECK(status IN ('received', 'activated', 'unmatched', 'manual_review')),
	CONSTRAINT "chk_transactions_date_utc24" CHECK(length(transaction_date) = 24 AND transaction_date LIKE '%Z'),
	CONSTRAINT "chk_transactions_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_sepay_id_unique` ON `transactions` (`sepay_id`);--> statement-breakpoint
CREATE INDEX `idx_transactions_user_date` ON `transactions` (`user_id`,`transaction_date`);--> statement-breakpoint
CREATE INDEX `idx_transactions_order_id` ON `transactions` (`order_id`);--> statement-breakpoint
CREATE TABLE `email_lead_sources` (
	`email` text NOT NULL,
	`source` text NOT NULL,
	PRIMARY KEY(`email`, `source`),
	FOREIGN KEY (`email`) REFERENCES `email_leads`(`email`) ON UPDATE no action ON DELETE no action
) STRICT;
--> statement-breakpoint
CREATE TABLE `email_leads` (
	`email` text PRIMARY KEY NOT NULL,
	`primary_source` text NOT NULL,
	`submission_count` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_email_leads_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z'),
	CONSTRAINT "chk_email_leads_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`type` text NOT NULL,
	`status` text NOT NULL,
	`message` text NOT NULL,
	`context_json` text,
	`created_at` text NOT NULL,
	`processed_at` text,
	CONSTRAINT "chk_feedback_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z'),
	CONSTRAINT "chk_feedback_processed_at_utc24" CHECK(processed_at IS NULL OR (length(processed_at) = 24 AND processed_at LIKE '%Z'))
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_feedback_created_at` ON `feedback` (`created_at`);--> statement-breakpoint
CREATE TABLE `share_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`share_id` text NOT NULL,
	`commenter_user_id` text NOT NULL,
	`identity_mode` text NOT NULL,
	`display_name` text,
	`avatar_url` text,
	`content` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`share_id`) REFERENCES `submission_shares`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "chk_share_comments_identity_mode" CHECK(identity_mode IN ('public', 'anonymous')),
	CONSTRAINT "chk_share_comments_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z'),
	CONSTRAINT "chk_share_comments_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_share_comments_share_created` ON `share_comments` (`share_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `submission_shares` (
	`id` text PRIMARY KEY NOT NULL,
	`share_token` text NOT NULL,
	`submission_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_submission_shares_status" CHECK(status IN ('active', 'disabled')),
	CONSTRAINT "chk_submission_shares_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z'),
	CONSTRAINT "chk_submission_shares_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `submission_shares_share_token_unique` ON `submission_shares` (`share_token`);--> statement-breakpoint
CREATE UNIQUE INDEX `submission_shares_submission_id_unique` ON `submission_shares` (`submission_id`);--> statement-breakpoint
CREATE TABLE `vocabulary_cache` (
	`word` text NOT NULL,
	`direction` text NOT NULL,
	`payload_json` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`word`, `direction`),
	CONSTRAINT "chk_vocabulary_cache_updated_at_utc24" CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE TABLE `ai_usage_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`type` text NOT NULL,
	`reference_id` text,
	`model` text NOT NULL,
	`prompt_tokens` integer NOT NULL,
	`completion_tokens` integer NOT NULL,
	`total_tokens` integer NOT NULL,
	`error` text,
	`created_at` text NOT NULL,
	CONSTRAINT "chk_ai_usage_logs_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_ai_usage_logs_user_created` ON `ai_usage_logs` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_ai_usage_logs_created_model` ON `ai_usage_logs` (`created_at`,`model`);--> statement-breakpoint
CREATE TABLE `grading_email_daily_counters` (
	`user_id` text NOT NULL,
	`date_key` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`user_id`, `date_key`)
) STRICT;
--> statement-breakpoint
CREATE TABLE `grading_email_sends` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`send_key` text NOT NULL,
	`status` text NOT NULL,
	`error_message` text,
	`created_at` text NOT NULL,
	CONSTRAINT "chk_grading_email_sends_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_grading_email_sends_user_key` ON `grading_email_sends` (`user_id`,`send_key`);--> statement-breakpoint
CREATE TABLE `telemetry_wait_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`kind` text NOT NULL,
	`payload_json` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT "chk_telemetry_wait_events_created_at_utc24" CHECK(length(created_at) = 24 AND created_at LIKE '%Z')
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_telemetry_wait_events_created_at` ON `telemetry_wait_events` (`created_at`);