# Phase 1: Hợp đồng dữ liệu, D1 và API

## Goal
API lưu tiến độ, chấm bản nháp và nhắc học, có test chạy trên workerd.

## Files to Create or Modify
- Create: `packages/contracts/src/learn-contracts.ts`, `packages/contracts/test/learn-contracts.test.ts`
- Create: `packages/db-d1/src/schema/learn.ts`, `packages/db-d1/drizzle/0002_learn_module.sql` (+ meta)
- Create: `packages/domain/src/shared/learn-draft-prompt-builder.ts`, `learn-reminder-email-template.ts`
- Create: `apps/api-worker/src/routes/user/learn.ts`, `src/services/learn-progress-service.ts`, `src/services/learn-draft-grading.ts`, `src/queues/learn-reminder-handler.ts`, `test/learn-routes.test.ts`, `test/learn-reminder-queue.test.ts`
- Modify: các file index, `queue-types.ts`, `events-consumer.ts`, `src/index.ts`, `test/user-test-helpers.ts`

## Tasks & Steps

### Task 1.1 — Hợp đồng
- Goal: một nguồn duy nhất cho thứ tự bước, mã câu hỏi và luật mở khoá, dùng chung web và API.
- Steps: khai báo `LEARN_STEPS` = 1.1, 1.2, 1.3, 1.4, c1, 1.5, 1.6, c2; `LEARN_LESSON_ITEMS` (mã câu có tính điểm theo bài); `learnModuleStateSchema`; request schemas; `isLearnStepDone`, `isLearnStepUnlocked`, `getLearnGate`; `LEARN_ISSUE_LESSONS` (loại lỗi → bài học).
- Luật: bài học xong khi server ghi hoàn thành. Bài chấm xong khi có từ 2 bản nháp, hoặc bản nháp đầu không còn lỗi nào.
- Verify: `pnpm --filter @writebuddy/contracts test` exits 0.

### Task 1.2 — Bảng D1
- Bảng `learn_lessons` PK(user_id, lesson_id): sentence, completed_at. `learn_answers` PK(user_id, item_id): lesson_id, correct 0/1, answered_at. `learn_drafts` id, UNIQUE(user_id, task_id, draft_no): content, paraphrases_json, word_count, quota_date_key, overall_band, feedback_json (NULL khi đang chấm), created_at. `learn_reminders` PK user_id: remind_at (NULL khi không hẹn), requested_at, last_sent_at.
- Steps: viết schema, chạy `pnpm --filter @writebuddy/db-d1 db:generate --name learn_module`, thêm `STRICT` như các migration trước.
- Verify: `pnpm run lint:d1-migrations` exits 0, "3 file(s) checked".

### Task 1.3 — Tiến độ
- `GET /learn/module-1`; `POST /learn/lessons/:lessonId/complete` {answers, sentence?}.
- Ghi đáp án bằng một câu lệnh qua `json_each` (D1 giới hạn 100 tham số): `correct = MAX(cũ, mới)`. Mã câu lạ → 400. Bài chưa mở khoá → 409. Gửi lại cùng bài không đổi `completed_at`.
- Verify (test đỏ trước): `pnpm --filter @writebuddy/api-worker test learn-routes` exits 0.

### Task 1.4 — Chấm bản nháp
- `POST /learn/tasks/:taskId/drafts` {draftNo, content, paraphrases?}.
- Thứ tự: kiểm tra độ dài và mở khoá → số bản nháp phải là số đã chấm + 1 (bản cũ cùng nội dung thì trả lại, khác nội dung thì 409) → ghi hàng "đang chấm" kèm ngày của hạn mức → giữ 1 lượt → gọi AI (28 giây, không thử lại) → kiểm tra JSON → so trích dẫn (bỏ qua khác biệt dấu nháy, gạch, khoảng trắng, hoa thường) → lưu → trả lời. Lỗi ở bất kỳ bước nào đều xoá hàng và trả lượt.
- Gửi lại khi đang chấm: 202, web chờ `gradingDraft` trong `GET /learn/module-1`. Hàng "đang chấm" quá 90 giây được dọn và trả lượt ở lần đọc sau.
- Việc chấm chạy qua `waitUntil` để mất kết nối không làm mất lượt.
- Band tổng do server tính bằng `calculateOverallBand`, không lấy từ AI. Ghi `ai_usage_logs` loại `learn-draft`.
- Không ghi vào `essays`, `grading_results`, `user_progress_stats`.
- Verify: cùng file test; có ca hết lượt (429 QUOTA_EXCEEDED), AI hỏng (502, lượt trả lại), gửi trùng song song (một bản nháp, trừ một lượt).

### Task 1.5 — Nhắc học
- `PUT /learn/reminder` {remindAt} trong 48 giờ tới; `DELETE /learn/reminder`.
- Tin nhắn `learn.reminder` {userId, remindAt}. Consumer: hàng trong D1 không khớp `remindAt` hoặc đã gửi → bỏ; chưa tới giờ → gửi tiếp với `delaySeconds` ≤ 43200; đã học thêm sau khi đặt nhắc → bỏ; trễ quá 2 giờ → bỏ; còn lại giữ chỗ trong D1 rồi mới gửi, nhả chỗ khi lỗi tạm thời.
- Verify: `pnpm --filter @writebuddy/api-worker test learn-reminder` exits 0.

## Failure Protocol
If any Verify step does not meet its stated pass condition, STOP this phase.
Do not improvise a fix, retry blindly, or reason around the failure.
Spawn the `kongming` subagent for next-step counsel and pass:
- the phase and task id,
- what you attempted (the steps you ran),
- the exact command and its full output, with secrets, tokens and personal
  data redacted and each redaction named,
- the pass condition it failed to meet.
Apply kongming's guidance, then re-run the Verify step.
If `kongming` cannot be spawned in this environment, STOP and report the same
failure evidence to the user. Never continue by self-reasoning.
