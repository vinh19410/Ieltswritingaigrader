---
phase: 1
title: "Che khóa ở mọi bước chấm bài"
status: completed
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Che khóa ở mọi bước chấm bài

## Goal
Không lệnh gọi AI nào của bước chấm bài để lọt khóa vào `ai_usage_logs.error`.

## Files to Create / Modify
- Create: `apps/api-worker/test/grading-provider-key-redaction.test.ts`
- Modify: `apps/api-worker/src/workflows/grading-rewrite-openai.ts`, `apps/api-worker/src/workflows/grading-openai.ts`, `apps/api-worker/src/extraction/openai-file-bridge.ts`, `apps/api-worker/src/services/onboarding-service.ts`, `docs/project-changelog.md`

## Tasks & Steps

Chuẩn bị một lần: `pnpm --filter '@writebuddy/api-worker^...' run build`.

### Task 1.1 — Test đỏ
- Goal: test tái hiện khóa nằm trong D1.
- Target files: `apps/api-worker/test/grading-provider-key-redaction.test.ts`.
- Steps:
  1. Chạy `executeGradingWorkflow` với `fetchFn` trả 401 có khóa: chấm một bài; Full Test chỉ hỏng Task 2; đọc ảnh; tải PDF; đọc PDF.
  2. Chạy `gradeEntryTest` với `fetch` toàn cục trả cùng lỗi.
  3. Tải PDF khi khóa để trống: câu lỗi giữ nguyên. Test này đạt cả trước và sau khi sửa.
  4. Khóa trong cấu hình test có ký tự xuống dòng ở cuối, để bắt lỗi che bằng khóa chưa `trim`.
  5. Mỗi test so cả câu lỗi đọc lại từ `ai_usage_logs`.
- Verify: `pnpm --filter @writebuddy/api-worker exec vitest run test/grading-provider-key-redaction.test.ts` thoát khác 0, đúng 6 test lỗi vì thấy khóa, 1 test đạt. Test đạt hết ở bước này là sai.

### Task 1.2 — Sửa
- Goal: lỗi rời lệnh gọi AI mà không còn khóa.
- Target files: `redactApiKey`, `runSingleGradingOpenAi`, `extractBinaryViaOpenAi`, `runEntryTestCompletion`.
- Steps:
  1. `redactApiKey`: nhận cả `undefined`; chỉ sửa `message` khi có khóa và `message` chứa khóa.
  2. `runSingleGradingOpenAi` và `runEntryTestCompletion`: thêm `.catch` ném lại `redactApiKey(error, apiKey)` sau `chat.completions.create`, như `runRewriteOpenAi`.
  3. `extractBinaryViaOpenAi`: bọc hai nhánh ảnh và PDF trong `try/catch`, ném `redactApiKey(error, env.OPENAI_API_KEY?.trim())` (đúng giá trị đã gửi đi).
- Success criteria: `error` vẫn là đối tượng cũ, nên `HTTPException` và mã lỗi không đổi.
- Verify: lệnh của Task 1.1 thoát 0, 7 test đạt; `pnpm --filter @writebuddy/api-worker run typecheck` thoát 0.

### Task 1.3 — Changelog
- Goal: người vận hành biết cần kiểm tra dữ liệu cũ.
- Steps: thêm mục #344 ở đầu `docs/project-changelog.md`.
- Verify: no verification needed.

### Task 1.4 — Kiểm tra rộng
- Verify: `pnpm --filter @writebuddy/api-worker run test` thoát 0; `pnpm run check` thoát 0.

## Risk
- Nhà cung cấp nhắc lại khóa ở dạng khác (cắt bớt, mã hóa) thì không che được; giới hạn này có sẵn trong `redactApiKey`.
- `redactApiKey` chỉ sửa `message`. `stack` và phần thân lỗi trong đối tượng vẫn có khóa. Chúng không được lưu vào D1; chưa kiểm được Cloudflare Workflows có giữ chúng trong trạng thái của lượt chạy lỗi hay không.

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
