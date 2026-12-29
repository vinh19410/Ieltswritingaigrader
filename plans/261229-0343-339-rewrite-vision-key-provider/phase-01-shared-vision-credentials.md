---
phase: 1
title: "Dùng chung cách ghép khóa và địa chỉ"
status: completed
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Dùng chung cách ghép khóa và địa chỉ

## Goal
Mọi lệnh gọi AI kèm ảnh Task 1 của Worker ghép khóa với đúng địa chỉ của khóa đó.

## Files to Create / Modify
- Create: `apps/api-worker/test/grading-rewrite-provider.test.ts`
- Modify: `apps/api-worker/src/workflows/grading-rewrite-openai.ts`, `apps/api-worker/src/services/task1-visual-inventory-ai.ts`, `apps/api-worker/README.md`, `docs/deployment-guide.md`, `docs/system-architecture.md`, `docs/project-changelog.md`

## Tasks & Steps

Chuẩn bị một lần: `pnpm exec turbo run build --filter='@writebuddy/api-worker^...'`.

### Task 1.1 — Test đỏ
- Goal: test tái hiện lỗi trên request gửi ra.
- Target files: `apps/api-worker/test/grading-rewrite-provider.test.ts`.
- Steps: gọi `runRewriteOpenAi` với `fetchFn` ghi lại URL cùng `authorization`.
  1. Bài có ảnh, sáu trường hợp: chỉ khóa chung; khóa chung + gateway; như vậy với biến vision để trống; khóa chung + địa chỉ vision; khóa vision cạnh gateway khác; khóa vision + địa chỉ vision.
  2. Bài không có ảnh, hai trường hợp phải đạt cả trước và sau khi sửa: đủ cặp `LEARNING_CONTENT_*`; khóa chung + gateway.
  3. Nhà cung cấp trả 401 có nhắc lại khóa: lỗi ném ra không chứa khóa.
- Verify: `pnpm --filter @writebuddy/api-worker exec vitest run test/grading-rewrite-provider.test.ts` thoát khác 0, đúng 3 test lỗi: 2 test nhận `https://api.openai.com/v1/chat/completions`, 1 test thấy khóa trong lỗi. Test đạt hết ở bước này là sai.

### Task 1.2 — Sửa
- Goal: một quy tắc duy nhất.
- Target files: `grading-rewrite-openai.ts` (`resolveVisionCredentials`, `runRewriteOpenAi`), `task1-visual-inventory-ai.ts`.
- Steps:
  1. Chuyển nguyên `resolveVisionCredentials` sang `grading-rewrite-openai.ts`, export, nhận `OpenAiOnlyEnv`. Câu báo lỗi khi thiếu khóa dùng được cho cả hai nơi.
  2. `runRewriteOpenAi`: bài có ảnh gọi hàm này; bài không có ảnh giữ nguyên quy tắc `LEARNING_CONTENT_*`.
  3. Tách đoạn che khóa của `callVisionModel` thành hàm dùng chung; `runRewriteOpenAi` dùng nó cho cả hai loại bài.
  4. `task1-visual-inventory-ai.ts` import các hàm này, xóa bản cũ và import thừa.
- Verify: `pnpm --filter @writebuddy/api-worker exec vitest run test/grading-rewrite-provider.test.ts test/task1-visual-inventory-provider.test.ts test/grading-rewrite.test.ts` thoát 0; `pnpm --filter @writebuddy/api-worker run typecheck` thoát 0.

### Task 1.3 — Tài liệu
- Goal: người vận hành biết khóa nào đi đâu.
- Steps: README của Worker nêu quy tắc cho cả viết lại bài Task 1 có ảnh, và gateway phải có model đọc được ảnh; `docs/deployment-guide.md` ghi mục "Post-grade rewrite model" là của API trên VPS và nêu thứ tự của Worker, thêm một dòng vào bảng cấu hình Worker; `docs/system-architecture.md` ghi rõ câu "never inherits" là của `apps/api`; thêm mục changelog.
- Verify: no verification needed.

### Task 1.4 — Kiểm tra rộng
- Verify: `pnpm --filter @writebuddy/api-worker run test` thoát 0; `pnpm run check` thoát 0.

## Risk
- Gateway ở `OPENAI_BASE_URL` không đọc được ảnh: viết lại bài có ảnh lỗi ở gateway, hoặc tệ hơn là gateway bỏ qua ảnh và bản viết lại đó được lưu cache. Bước đọc ảnh đề đã đi qua cùng gateway và model nên cũng gặp như vậy.
- Worker có khóa OpenAI thật nhưng `OPENAI_BASE_URL` là gateway chỉ xử lý văn bản: trước đây chạy được, giờ thì không.
- Cách xử lý cả hai: đặt `OPENAI_VISION_API_KEY` (đi với địa chỉ chính thức hoặc `OPENAI_VISION_BASE_URL`).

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
