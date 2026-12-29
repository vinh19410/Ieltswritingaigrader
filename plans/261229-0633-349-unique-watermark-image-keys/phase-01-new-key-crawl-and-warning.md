---
phase: 1
title: "Khoá mới, crawl và cảnh báo"
status: completed
priority: P3
effort: "2h"
dependencies: []
---

# Phase 1: Khoá mới, crawl và cảnh báo

## Goal
Ảnh đã xoá watermark có địa chỉ mới và được giữ qua các lần crawl; admin biết trước khi đề đang published tốn chi phí AI.

## Files to Modify
- API: `apps/api-worker/src/services/admin-r2-upload.ts`, `apps/api-worker/src/workflows/remove-watermark-workflow.ts`, `apps/api-worker/src/routes/internal/writing-questions-batch.ts`
- Test API: `apps/api-worker/test/remove-watermark.test.ts`, `apps/api-worker/test/internal-api-routes.test.ts`
- Web: `apps/web/src/app/components/admin-question-form.tsx`, `apps/web/src/app/components/admin-question-form-fields.tsx`, `apps/web/src/app/components/admin-question-image-upload.test.ts`
- E2E: `tests/e2e/admin-question-image-replacement.spec.ts`
- Docs: `docs/project-changelog.md`

## Tasks & Steps

### Task 1.1 — Test đỏ cho API
- Goal: test mô tả hành vi mới, chưa có mã.
- Steps:
  1. `remove-watermark.test.ts`: địa chỉ kết quả khớp `manual/<questionId>-<uuid>.png`. Ca mới: ảnh đang ở `writing-questions/<assetId>.png` trên R2, chạy hai lần; hai địa chỉ khác nhau, tệp ban đầu và tệp lần một còn nguyên byte.
  2. `internal-api-routes.test.ts`: đề có ảnh dưới `manual/`, crawl gửi `writing-questions/a1.png` cùng `contentHash`: giữ ảnh `manual/`. Đề có ảnh `writing-questions/a1.png`, crawl gửi địa chỉ R2 khác: nhận địa chỉ mới.
- Verify: `pnpm --filter @writebuddy/api-worker exec vitest run test/remove-watermark.test.ts test/internal-api-routes.test.ts` exits khác 0 vì assertion (đỏ là đúng).

### Task 1.2 — API
- Steps:
  1. `admin-r2-upload.ts`: đổi tên `createUploadKey` thành `createQuestionImageKey` và export; quy tắc khoá giữ nguyên.
  2. `runLoadWatermarkQuestionStep`: `r2Key = createQuestionImageKey(questionId, 'png')`; bỏ nhánh tính khoá cũ `R2_KEY_PREFIX`, import thừa và hàm `parseYoupassAssetId`. Sửa chú thích đã sai ở workflow và `task1-visual-inventory-surface.ts`. Giữ `shouldSelfHealSource` như cũ, tức vẫn cần biết ảnh đang dùng có nằm trên R2 không.
  3. `PRESERVE_R2_IMAGE_URL_SQL`: thêm nhánh giữ ảnh đang có khi `source_image_url LIKE '%/writing-questions/manual/%'`, đặt trước nhánh YouPass.
- Verify: lệnh ở Task 1.1 cùng `test/remove-watermark-hardening.test.ts test/admin-questions.test.ts test/admin-round2-hardening.test.ts` exits 0.

### Task 1.3 — Web
- Steps:
  1. `admin-question-form.tsx`: export `watermarkRemovalNeedsConfirm(question)`; `handleRemoveWatermark` gọi `window.confirm` khi hàm trả true, Hủy thì dừng.
  2. Bỏ `previewVersion` ở form và `QuestionImagePreview`.
- Test: hàm trả true cho Task 1 published có một nội dung AI bất kỳ; true cho Task 2 published có bài mẫu; false cho nháp, Task 2 chỉ có hướng dẫn, hoặc không có nội dung nào.
- Verify: `cd apps/web && node --import tsx --test src/app/components/admin-question-image-upload.test.ts` exits 0; `pnpm --filter @writebuddy/web typecheck` exits 0.

### Task 1.4 — Kịch bản trên Chromium
- Goal: đề published có nội dung AI: Hủy thì không có request `remove-watermark`; đồng ý thì có đúng một request và ảnh xem trước đổi sang địa chỉ mới.
- Chuẩn bị: cổng 9000 trống; chạy web của worktree này với `VITE_API_URL=http://localhost:9001`, dừng khi xong. CI không chạy bộ này.
- Verify: `PLAYWRIGHT_AUTH_STATE=none pnpm exec playwright test --config=playwright.config.ts admin-question-image-replacement` exits 0.

### Task 1.5 — Changelog và kiểm tra toàn repo
- Thêm mục #349; sửa dòng của #336 nói "Xóa watermark" vẫn ghi đè.
- Verify: `ak host gate -- pnpm run test:ci` exits 0.

## Rollback
Revert merge rồi push `develop`. Ảnh đã tạo vẫn dùng được vì địa chỉ nằm trong D1. Sau khi revert, lần crawl kế tiếp có thể đưa ảnh của crawler trở lại cho các đề đã xoá watermark.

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
