---
phase: 1
title: "Một nơi tạo client, lọc khóa trong fetch"
status: completed
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Một nơi tạo client, lọc khóa trong fetch

## Goal
Khóa AI không vào được bất kỳ đối tượng lỗi nào do client OpenAI của Worker tạo ra.

## Files to Create / Modify
- Create: `apps/api-worker/src/utils/openai-client.ts`, `apps/api-worker/test/openai-client.test.ts`, `scripts/test/worker-openai-client.test.mjs`, `apps/api-worker/test/learning-content-key-redaction.test.ts`
- Modify: `apps/api-worker/src/services/learning-content-ai.ts`, `apps/api-worker/src/services/onboarding-service.ts`, `apps/api-worker/src/services/task1-visual-inventory-ai.ts`, `apps/api-worker/src/workflows/grading-rewrite-openai.ts`, `apps/api-worker/src/workflows/grading-openai.ts`, `apps/api-worker/src/extraction/openai-file-bridge.ts`, `apps/api-worker/README.md`, `docs/project-changelog.md`

## Tasks & Steps

Chuẩn bị một lần: `pnpm exec turbo run build --filter='./packages/*'`.

### Task 1.1 — Test đỏ cho ba route
- Goal: test tái hiện khóa trong log.
- Target files: `apps/api-worker/test/learning-content-key-redaction.test.ts`.
- Steps: `fetch` toàn cục trả 401 có khóa; gọi `/writing-guide`, `/collocations`, `/sample-essay`; ghép mọi tham số của `console.error`; đòi có `401 Invalid API key: [redacted]` và không có khóa. Khóa trong cấu hình có ký tự xuống dòng ở cuối. Thêm một ca: có sẵn hướng dẫn, collocation lỗi 401, kiểm tra đối tượng lỗi trong `console.warn`.
- Verify: `pnpm --filter @writebuddy/api-worker exec vitest run test/learning-content-key-redaction.test.ts` thoát khác 0, cả 4 test lỗi vì thấy khóa. Test đạt ở bước này là sai.

### Task 1.2 — Hàm tạo client
- Goal: `createWorkerOpenAi` trả client có `fetch` đã lọc khóa.
- Target files: `apps/api-worker/src/utils/openai-client.ts`, `apps/api-worker/test/openai-client.test.ts`.
- Steps:
  1. Chuyển `OFFICIAL_OPENAI_BASE_URL` về file này, bỏ các bản sao.
  2. Cắt khoảng trắng của khóa một lần, rỗng thì báo lỗi, dùng đúng chuỗi đó để gửi đi và để lọc. `createWorkerOpenAi({ apiKey, baseURL, timeout?, maxRetries?, fetchFn? })`: `baseURL` trống thì dùng địa chỉ chính thức; `timeout` và `maxRetries` bỏ trống thì theo mặc định của SDK; không có `fetchFn` thì gọi `fetch` toàn cục lúc chạy, không giữ tham chiếu lúc tạo client.
  3. Phản hồi `ok`: trả nguyên đối tượng, không đọc.
  4. Phản hồi lỗi: đọc văn bản (đọc hỏng, hoặc SDK hủy vì hết timeout, thì coi như rỗng); parse được JSON thì lọc từng chuỗi rồi `JSON.stringify`; lọc cả văn bản; lọc giá trị header; bỏ `content-encoding` và `content-length`; trả `Response` mới cùng `status`, `statusText`. Văn bản rỗng thì body là `null`. Không đường nào trả phản hồi lỗi gốc.
  5. Test: quét `message`, `stack`, `error`, `headers`, `cause` cho JSON thường, JSON có `\/`, khóa là tên trường, văn bản thường, header có khóa; đọc phản hồi hỏng; 500 vẫn thử lại đúng số lần và theo `x-should-retry`; phản hồi thành công trả về nguyên đối tượng; phản hồi 200 không phải JSON không lộ trọn khóa dài; khóa rỗng báo lỗi.
- Verify: `pnpm --filter @writebuddy/api-worker exec vitest run test/openai-client.test.ts` thoát 0.

### Task 1.3 — Chuyển các nơi gọi
- Goal: chỉ còn một `new OpenAI(`.
- Steps:
  1. `completeLearningChat`: dùng hàm mới, truyền `deps?.fetchFn`; giữ timeout và số lần thử lại mặc định.
  2. `runEntryTestCompletion`: `timeout: 25_000`, số lần thử lại mặc định.
  3. `createZeroRetryOpenAi`: gọi hàm mới với `maxRetries: 0`, `timeout: GRADING_OPENAI_TIMEOUT_MS`.
  4. `createExtractionOpenAi`: `maxRetries: 0`, `timeout: EXTRACTION_TIMEOUT_MS`.
  5. Thêm `scripts/test/worker-openai-client.test.mjs`: chỉ `utils/openai-client.ts` được có `new OpenAI(`.
  6. Xóa `redactApiKey` và năm chỗ gọi. `extractBinaryViaOpenAi` bỏ `try/catch`.
- Verify: `grep -rn "new OpenAI(" apps/api-worker/src` in đúng một dòng; `grep -rn redactApiKey apps/api-worker/src` không in gì; lệnh của Task 1.1 thoát 0; `vitest run test/grading-provider-key-redaction.test.ts test/grading-rewrite-provider.test.ts test/task1-visual-inventory-provider.test.ts` thoát 0; `pnpm --filter @writebuddy/api-worker run typecheck` thoát 0.

### Task 1.4 — Tài liệu
- Steps: một dòng trong `apps/api-worker/README.md` yêu cầu dùng `createWorkerOpenAi`; mục #356 ở đầu `docs/project-changelog.md`.
- Verify: no verification needed.

### Task 1.5 — Kiểm tra rộng
- Verify: `pnpm --filter @writebuddy/api-worker run test` thoát 0; `pnpm run check` thoát 0.

## Risk
- Nhà cung cấp gửi header 429/5xx rồi treo phần nội dung: lần thử lại phải chờ tới timeout, trước đây thử lại ngay. Đổi lại, lỗi 401 bị treo nay cũng dừng ở timeout. Chấp nhận vì hiếm.
- Khóa bị cắt bớt hoặc mã hóa khác thì không nhận ra được.
- Phản hồi 200 báo là JSON nhưng nội dung không phải JSON: SDK ném `SyntaxError` có trích một đoạn nội dung. Đoạn đó chỉ có khóa nếu nhà cung cấp trả lỗi kèm khóa dưới mã 200. Chấp nhận, vì lọc phản hồi thành công sẽ đổi cách tính timeout.
- Phiên bỏ `LEARNING_CONTENT_*` sửa cùng `learning-content-ai.ts` và `grading-rewrite-openai.ts`. Bên merge sau gộp `develop` và xử lý xung đột.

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
