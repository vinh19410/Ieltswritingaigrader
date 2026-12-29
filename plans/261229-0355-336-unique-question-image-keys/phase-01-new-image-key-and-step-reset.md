---
phase: 1
title: "Khoá mới và quên bước lỗi"
status: completed
priority: P2
effort: "2h"
dependencies: []
---

# Phase 1: Khoá mới và quên bước lỗi

## Goal
Ảnh thay mới có địa chỉ mới, và lượt tạo lại nội dung sau đó bắt đầu từ đầu.

## Files to Create / Modify
- Create: `tests/e2e/admin-question-image-replacement.spec.ts`
- Modify (API): `apps/api-worker/src/services/admin-r2-upload.ts`, `apps/api-worker/src/routes/admin/admin-writing-questions.ts`, `apps/api-worker/test/admin-questions.test.ts`, `apps/api-worker/test/admin-round2-hardening.test.ts`
- Modify (web): `apps/web/src/app/api-client.ts`, `apps/web/src/app/hooks/use-admin-question-mutations.ts`, `apps/web/src/app/components/admin-question-form.tsx`, `apps/web/src/app/components/admin-question-form-dialog.tsx`, `apps/web/src/app/components/admin-question-edit-page.tsx`, `apps/web/src/app/hooks/run-admin-question-regenerate-all-learning-content.ts`, `apps/web/src/app/hooks/use-admin-question-regenerate-all-learning-content.ts`, `apps/web/test/use-admin-question-regenerate-all-learning-content.test.ts`, `apps/web/src/app/components/admin-question-image-upload.test.ts`
- Modify (docs): `docs/project-changelog.md`

## Tasks & Steps

### Task 1.1 — Test đỏ
- Goal: test mô tả hành vi mới, chưa có mã.
- Target files: `admin-questions.test.ts`, `use-admin-question-regenerate-all-learning-content.test.ts`.
- Ca kiểm API: hai lần tải lên cùng `questionId`, lần hai gửi `existingImageUrl` là địa chỉ lần một: hai địa chỉ khác nhau, đều khớp `manual/q_upload_1-<uuid>.png`, tệp đầu còn nguyên byte. `questionId` là `../x`, `a/b`, `a?b` hoặc dài 65 ký tự trả 400.
- Ca kiểm web: `resetFailedStep` sau khi lỗi thì lần sau chạy từ `writing-guide`; gọi trong lúc đang chạy thì vẫn chặn lượt thứ hai, lượt đó dừng trước bước kế tiếp và không ghi nhớ bước; bài mẫu trả 409 thì lần sau chạy từ đầu; lỗi ném ra mang tên bước. `toUpdatePayload` không có `imageUrl` khi chưa tải ảnh lên.
- Verify: `pnpm --filter @writebuddy/api-worker exec vitest run test/admin-questions.test.ts` và `cd apps/web && node --import tsx --test test/use-admin-question-regenerate-all-learning-content.test.ts` đều exit khác 0 vì assertion (đỏ là đúng).

### Task 1.2 — Khoá mới ở API
- Goal: không lần tải lên nào ghi đè tệp có sẵn.
- Steps:
  1. Thay `resolveUploadKey` bằng `createUploadKey(questionId, ext)`; giữ kiểm tra `SAFE_QUESTION_ID_RE` trả 400; gắn `crypto.randomUUID()` vào mọi khoá.
  2. Bỏ `existingImageUrl` khỏi `uploadAdminQuestionImageToR2` và route. Giữ export `isReusableWritingQuestionsKey` (watermark, `/media` và `utils/local-dev.ts` dùng).
- Verify: `pnpm --filter @writebuddy/api-worker exec vitest run test/admin-questions.test.ts test/admin-round2-hardening.test.ts test/remove-watermark.test.ts` exits 0.

### Task 1.3 — Web
- Goal: web không gửi địa chỉ cũ và quên bước lỗi khi đề đổi.
- Steps:
  1. Bỏ `existingImageUrl` ở `api-client.ts`, `use-admin-question-mutations.ts`, form và dialog; bỏ nhánh `nextUrl === previous`.
  2. Runner: `resetFailedStep` xoá bước lỗi và đánh dấu lượt đang chạy là đã cũ; không mở khoá lượt đang chạy; lượt đã cũ dừng trước bước kế tiếp và không ghi nhớ bước. Bài mẫu trả 409 cũng không ghi nhớ. Lỗi ném ra là `RegenerateStepError` mang `step`.
  3. `AdminQuestionEditPage`: gọi `resetFailedStep` ngay khi request Save kết thúc, dù đạt hay lỗi, nếu `meta.essaySourceDirty` hoặc response có `cascade`; và khi xoá watermark kết thúc.
  4. Toast lỗi và cảnh báo đề published đọc bước từ lỗi, không đọc từ bộ nhớ.
  5. `toUpdatePayload` chỉ gửi `imageUrl` (kèm `sourceImageUrl: null`) khi `didManualUpload`.
- Verify: `cd apps/web && node --import tsx --test test/use-admin-question-regenerate-all-learning-content.test.ts src/app/components/admin-question-image-upload.test.ts` exits 0; `pnpm --filter @writebuddy/web typecheck` exits 0.

### Task 1.4 — Kịch bản thật trên Chromium
- Goal: collocations lỗi, thay ảnh, Save, bấm lại thì request đầu tiên là `generate-writing-guide`; không thay ảnh thì vẫn là `generate-collocations`.
- Target files: `tests/e2e/admin-question-image-replacement.spec.ts`, dùng `installUiMocks`.
- Chuẩn bị: cổng 9000 trống; chạy web của worktree này với `VITE_API_URL=http://localhost:9001`, dừng khi xong. CI không chạy bộ e2e này.
- Verify: `PLAYWRIGHT_AUTH_STATE=none pnpm exec playwright test --config=playwright.config.ts admin-question-image-replacement` exits 0; tạm bỏ lời gọi reset thì ca đầu đỏ.

### Task 1.5 — Changelog và kiểm tra toàn repo
- Verify: `ak host gate -- pnpm run test:ci` exits 0.

## Rollback
Revert merge rồi push `develop`. Ảnh đã tải lên với khoá mới vẫn dùng được vì địa chỉ nằm trong D1.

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
