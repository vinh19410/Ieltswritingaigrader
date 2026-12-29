---
phase: 1
title: "Dùng khóa và địa chỉ theo cặp"
status: completed
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Dùng khóa và địa chỉ theo cặp

## Goal
Viết lại bài không có ảnh không bao giờ gửi khóa AI tới địa chỉ của nhà cung cấp khác.

## Files to Create / Modify
- Modify: `apps/api-worker/test/grading-rewrite-provider.test.ts`, `apps/api-worker/src/workflows/grading-rewrite-openai.ts`, `apps/api-worker/README.md`, `apps/api-worker/.dev.vars.example`, `docs/deployment-guide.md`, `docs/system-architecture.md`, `docs/cloudflare-migration-maintenance-runbook.md`, `docs/project-changelog.md`

## Tasks & Steps

Chuẩn bị một lần: `pnpm exec turbo run build --filter='@writebuddy/api-worker^...'`.

### Task 1.1 — Test đỏ
- Goal: test tái hiện lỗi trên request gửi ra.
- Target files: `apps/api-worker/test/grading-rewrite-provider.test.ts`.
- Steps: gọi `runRewriteOpenAi` cho bài không có ảnh, với `fetchFn` ghi lại khóa và URL. Ba trường hợp: có khóa học liệu, địa chỉ để trống; có địa chỉ học liệu, khóa để trống; địa chỉ `https://api.deepseek.com`, không có khóa. Mỗi test đòi danh sách request rỗng và lỗi nêu tên biến thiếu.
- Success criteria: test lỗi vì request đã được gửi, không phải vì lỗi khác.
- Verify: `pnpm --filter @writebuddy/api-worker exec vitest run test/grading-rewrite-provider.test.ts` thoát khác 0, đúng 3 test lỗi, 9 đạt. Test đạt hết ở bước này là sai.

### Task 1.2 — Sửa
- Goal: khóa và địa chỉ luôn đi theo cặp.
- Target files: `apps/api-worker/src/workflows/grading-rewrite-openai.ts` (`resolveTextRewriteCredentials`).
- Steps:
  1. Đọc và trim `LEARNING_CONTENT_API_KEY`, `LEARNING_CONTENT_BASE_URL`.
  2. Đủ cả hai: trả về cặp đó.
  3. Chỉ có khóa: ném lỗi `LEARNING_CONTENT_BASE_URL is required when LEARNING_CONTENT_API_KEY is set`. Chỉ có địa chỉ: ném lỗi `LEARNING_CONTENT_API_KEY is required when LEARNING_CONTENT_BASE_URL is set`. Không đưa giá trị biến vào lỗi.
  4. Không có cả hai: giữ như cũ với `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OFFICIAL_OPENAI_BASE_URL`.
- Success criteria: chỉ hàm này đổi.
- Verify: `pnpm --filter @writebuddy/api-worker exec vitest run test/grading-rewrite-provider.test.ts test/grading-rewrite.test.ts` thoát 0; `pnpm --filter @writebuddy/api-worker run typecheck` thoát 0.

### Task 1.3 — Tài liệu
- Goal: người vận hành biết phải đặt đủ cặp.
- Steps: 
  1. `apps/api-worker/README.md`: cả hai nửa là Secret; nêu quy tắc cặp và việc phải đặt `LEARNING_CONTENT_MODEL`. `.dev.vars.example`: ghi chú quy tắc cặp.
  2. `docs/deployment-guide.md`: sửa câu sai ở dòng 92 (deploy không giữ biến thường trên Dashboard); thêm một dòng cho viết lại bài không có ảnh vào bảng cấu hình Worker; sửa câu về Worker ở "Post-grade rewrite model".
  3. `docs/system-architecture.md`: nêu khác biệt của Worker.
  4. Runbook, mục AI ở "Đối chiếu cấu hình Worker production": kiểm tra cặp, dạng Secret và model.
  5. Thêm mục changelog.
- Success criteria: các mục nói về API trên VPS không đổi nghĩa.
- Verify: `git diff --name-only` liệt kê đủ sáu tệp tài liệu ở trên; `grep -c "also keep plain variables" docs/deployment-guide.md` in ra `0`.

### Task 1.4 — Kiểm tra rộng
- Goal: không làm hỏng phần khác.
- Steps: chạy hai lệnh dưới đây.
- Success criteria: không có test, build hay typecheck nào lỗi.
- Verify: `pnpm --filter @writebuddy/api-worker run test` thoát 0; `pnpm run check` thoát 0.

### Task 1.5 — Sau khi merge
- Goal: biết bản sửa chạy đúng trên Staging.
- Steps: mở issue tiếp theo cho `resolveLearningContentRuntime` (làm trước khi merge). Người có quyền Cloudflare kiểm tra tên và dạng của các biến `LEARNING_CONTENT_*` trên Staging sau khi deploy, không đọc giá trị. Chấm một bài Task 2 mới trên Staging rồi xem bài viết lại.
- Success criteria: bài viết lại hiện ra; không có lỗi `LEARNING_CONTENT_... is required`.
- Verify: `ai_usage_logs` không có dòng mới nào với `type = 'rewrite'` và `error` chứa `LEARNING_CONTENT_`.

## Risk
- Staging hoặc máy dev đang đặt một nửa cặp: viết lại bài không có ảnh sẽ lỗi sau khi deploy, và bấm thử lại không giúp gì. Dấu hiệu: `LEARNING_CONTENT_... is required` trong `ai_usage_logs`. Cách xử lý: đặt đủ cả hai dưới dạng Secret, hoặc bỏ cả hai. Nếu địa chỉ được đặt là biến thường trên Dashboard, chính lần deploy này có thể xóa nó. Production chưa chạy Worker này.
- Hướng dẫn viết, collocation và bài mẫu vẫn nhận một nửa cặp, tới khi issue tiếp theo xong.

## Rollback
Revert commit. Không đổi dữ liệu hay cấu hình.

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
