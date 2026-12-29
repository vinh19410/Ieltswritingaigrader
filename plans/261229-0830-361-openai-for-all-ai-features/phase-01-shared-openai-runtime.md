# Phase 1: Code và test

## Goal

Học liệu và viết lại bài không có ảnh lấy khóa, địa chỉ và model từ `OPENAI_*`.

## Tasks & Steps

### Task 1.1 — Test đỏ
- Goal: test mô tả hành vi mới và thất bại với code cũ.
- Target files: `apps/api/src/writing-questions/learning-content-openai-runtime.test.ts`, `apps/api/src/writing-questions/learning-content-completion-params.test.ts`, `apps/api-worker/test/grading-rewrite-provider.test.ts`, tệp mới `apps/api-worker/test/learning-content-provider.test.ts`.
- Steps:
  1. Runtime: mặc định `gpt-6-luna`; đọc `OPENAI_MODEL` có cắt khoảng trắng; địa chỉ mặc định là OpenAI chính thức; đặt cả ba `LEARNING_CONTENT_*` thì kết quả không đổi; thiếu `OPENAI_API_KEY` thì ném lỗi.
  2. Params: chỉ có `max_completion_tokens`. Đây là test giữ hành vi, xanh cả với code cũ vì nhánh không phải DeepSeek vốn đã đúng.
  3. Worker (viết lại bài và học liệu): ghi lại request thật, khẳng định URL, khóa và model khi còn đặt biến cũ.
- Success criteria: test mới đỏ vì hành vi, không phải vì lỗi cú pháp.
- Verify: chạy các tệp trên với code cũ, lệnh thoát khác 0 với lỗi assertion. Trừ test params, test mới mà xanh ở bước này là thất bại.

### Task 1.2 — Domain
- Goal: một nơi chọn khóa, địa chỉ và model cho học liệu, chỉ đọc `OPENAI_*`.
- Target files: `packages/domain/src/writing-questions/learning-content-openai-runtime.ts` (`resolveLearningContentRuntime`), `packages/domain/src/writing-questions/learning-content-completion-params.ts` (`buildLearningContentCompletionParams`), `packages/domain/src/writing-questions/writing-guide-prompt-builder.ts` (chú thích), `packages/domain/src/shared/model-pricing.ts` (chú thích).
- Steps:
  1. Đổi `LEARNING_CONTENT_DEFAULT_MODEL` thành `gpt-6-luna`; xóa `isOfficialDeepSeekHost`.
  2. `resolveLearningContentRuntime` trả `OPENAI_MODEL`, `OPENAI_API_KEY` và `OPENAI_BASE_URL` hoặc địa chỉ OpenAI chính thức.
  3. Xóa nhánh DeepSeek, `flattenMessages`, `baseURL`, `max_tokens` và `thinking` khỏi params.
- Success criteria: DeepSeek chỉ còn trong bảng giá.
- Verify: `grep -rli deepseek packages/domain/src` chỉ in `packages/domain/src/shared/model-pricing.ts`, và `pnpm --filter @writebuddy/domain build` thoát 0 (Worker và API đọc `dist`).

### Task 1.3 — Nơi gọi
- Goal: Worker và API VPS dùng runtime mới, bỏ tham số thừa.
- Target files: `apps/api-worker/src/services/learning-content-ai.ts` (`completeLearningChat`), `apps/api-worker/src/workflows/grading-rewrite-openai.ts` (`resolveTextRewriteCredentials`, `runRewriteOpenAi`), `apps/api-worker/src/env.ts`, `apps/api/src/grading/grading-rewrite.service.ts`, `apps/api/src/grading/grading-rewrite-generation.ts` (`providerBaseURL`), `apps/api/src/writing-questions/collocation.service.ts`, `apps/api/src/writing-questions/writing-guide.service.ts`, `apps/api/src/writing-questions/sample-essay-framework.service.ts`.
- Steps:
  1. Worker: bỏ ba trường `LEARNING_CONTENT_*` khỏi `WorkerEnv`; viết lại bài không có ảnh dùng `OPENAI_*`.
  2. API VPS: bỏ `providerBaseURL`, `textBaseURL` và các tham số `baseURL` truyền cho params.
  3. Bỏ test chỉ dành cho DeepSeek; đổi các test đang cấu hình qua `LEARNING_CONTENT_*` sang `OPENAI_MODEL`: `apps/api/src/grading/{grading-rewrite-generation,grading-rewrite.service}.test.ts` và `apps/api/src/writing-questions/{collocation,sample-essay-framework,writing-guide}.service.test.ts`.
- Success criteria: test của Task 1.1 xanh.
- Verify: `grep -rnE "LEARNING_CONTENT_(MODEL|API_KEY|BASE_URL)|api\.deepseek\.com" apps/*/src packages/*/src --include=*.ts --exclude=*.test.ts` không in gì.

### Task 1.4 — Kiểm tra toàn bộ
- Goal: không hỏng nơi khác.
- Target files: không sửa.
- Steps: chạy `ak host gate -- pnpm test`, rồi `ak host gate -- pnpm run check`.
- Success criteria: mọi gói đạt.
- Verify: cả hai lệnh thoát 0.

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
