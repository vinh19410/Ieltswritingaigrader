# Báo cáo Khảo sát Portability (`apps/api`) cho Rewrite toàn bộ sang Hono + Native Cloudflare Workers

- **Ngày kiểm chứng:** 2026-12-19
- **Repository:** `/data/projects/Ieltswritingaigrader`
- **Phạm vi:** Khảo sát chỉ đọc toàn bộ `apps/api/src/`, `packages/contracts/`, `apps/web/src/app/api-client.ts` (không chỉnh sửa mã nguồn hay kế hoạch Containers cũ).

---

## 1. Phân loại Kích thước & Khả năng Tái sử dụng (28 thư mục module trong `apps/api/src/`)

Đo trực tiếp trên `apps/api/src/` (không tính `scripts/`, `grading-evals/`):
- **Tổng file `.ts` runtime (không gồm `*.test.ts`/`*.spec.ts`):** 232 file trong `apps/api/src/` (**19,646 LOC** runtime ngoài `scripts/` & `grading-evals/`).
- **File thuần TypeScript domain (0 `@nestjs`, 0 `mongodb`, 0 `express`):** **76 file** — nổi bật nhất là **~4.428+ LOC lõi domain IELTS** có thể tách sang `packages/domain` dùng chung cho cả NestJS và Hono trong suốt quá trình Strangler Fig.
- **File chạm `@nestjs/`:** 107 file.
- **File chạm `express` / `multer`:** chỉ **16 file**.

### 1.1. Nhóm Pure Domain TypeScript (Tái sử dụng thẳng sang Hono / `packages/domain`)
- **`ielts-writing-framework/`** (7/8 file pure, ~863/913 LOC): `ielts-writing-framework.ts` (117), `ielts-writing-overview-figure-lint.ts` (36), `ielts-writing-structure-validator.ts` (146), `multimodal-source-policy.ts` (96), `task1-error-taxonomy.ts` (249), `task2-tr-error-taxonomy.ts` (125), `validated-writing-generation.ts` (102). *(Chỉ `sample-source-identity.ts` 50 LOC dùng `node:crypto` → đổi sang Web Crypto).*
- **`grading/`** (13/26 file pure, ~2.189/4.109 LOC): `grading-prompt-builder.ts` (615), `grading-rewrite-prompt-builder.ts` (388), `grading-response-validation.ts` (319), `grading-output-script-sanitizer.ts` (161), `grading-generated-rewrite-response.ts` (147), `grading-error-normalization.ts` (133), `grading-openai-runtime.ts` (116), `grading-rewrite-cache.ts` (107), `file-extraction-usage.ts` (96), `grading-rewrite-score-metadata.ts` (83), `word-count-warning.ts` (45), `grading-report-email-breakdown.ts` (42), `grading-band-scores.ts` (18).
- **`writing-questions/`** (14/26 file pure, ~1.376/3.825 LOC): `writing-guide-model-output.ts` (171), `writing-guide-prompt-builder.ts` (164), `writing-guide-echo-detector.ts` (160), `task2-sample-template-selector.ts` (153), `task1-visual-inventory.ts` (133), `sample-essay-prompt-builder.ts` (112), `writing-guide-language-check.ts` (95), `sample-essay-model-output.ts` (91), `writing-guide-task2-template-example.ts` (76), `learning-content-completion-params.ts` (75), `task2-sample-prompt-blocks.ts` (59), `writing-guide-task1-system-prompt.ts` (54), `writing-guide-script-check.ts` (53), `learning-content-openai-runtime.ts` (52).
- **Helper pure rải rác:** `notification/` (3/6 file), `payment/` (1/6), `quota/` (1/6), `submissions/` (1/5), `telemetry/` (1/6), `vocabulary/` (1/4).
- **`leaderboard/`** (0/7 file pure strict, 724 LOC): `leaderboard-aggregation-builder.ts` (113) và `backfill-task-field.ts` (92) chỉ import type `mongodb`; `leaderboard-cache.service.ts` (155) chỉ dùng `@nestjs/common`.

### 1.2. Nhóm NestJS/Express HTTP & DI glue (Port sang Hono + Cloudflare bindings)
25 module runtime còn lại + root (`app.controller.ts`, `app.module.ts`, `main.ts`, `global-exception-filter.ts`, `zod-exception-filter.ts`): `admin/`, `ai-usage-log/`, `auth/`, `config/`, `database/`, `email-leads/`, `feedback/`, `grading/` (controller/service/extraction), `leaderboard/`, `notification/`, `onboarding/`, `payment/`, `quota/`, `scheduler/`, `shared-submissions/`, `submissions/`, `subscription/`, `telemetry/`, `throttle/`, `throttle-config/`, `tracking/`, `user-settings/`, `vocabulary/`, `writing-questions/` (controller/service/prewarm).

### 1.3. Nhóm CLI / Offline Crawler (Giữ trên Node CLI / GitHub Actions — KHÔNG port lên Workers)
- `commands/` (544 LOC), `writing-question-crawler/` (1.132 LOC), `writing-question-importer/` (947 LOC), `cli.ts` (7 LOC) = **2.630 LOC**, cộng `scripts/` và `grading-evals/`.
- **Coupling bắt buộc phải gỡ ở nhánh Admin:**
  - `apps/api/src/admin/admin-writing-questions.controller.ts#L47-L50`
  - `apps/api/src/admin/admin-writing-questions.service.ts#L35-L47`
  - `apps/api/src/admin/admin-crawl-run-mapper.ts#L10`
  - `apps/api/src/admin/admin.module.ts#L5-L14,#L32-L51`
  - Các file trên đang import trực tiếp từ `writing-question-crawler/` và `writing-question-importer/`, kéo theo `@aws-sdk/client-s3` và `node:child_process` (`magick`).
- **Xác minh quan trọng về `remove-watermark` (đính chính giả định trong báo cáo research):**
  - Theo [admin.module.ts#L38-L40](file:///data/projects/Ieltswritingaigrader/apps/api/src/admin/admin.module.ts#L38-L40) và [remove-watermark-via-gpt-image-2.ts#L1-L35](file:///data/projects/Ieltswritingaigrader/apps/api/src/admin/remove-watermark-via-gpt-image-2.ts#L1-L35), endpoint `POST /admin/questions/:id/remove-watermark` dùng **OpenAI GPT Image 2 HTTP API** (`gpt-image-2`, `180_000 ms`, `retries = 0`), **KHÔNG** gọi `magick`! Nó chỉ tái sử dụng `IMAGE_PIPELINE_FACTORY` để download/upload ảnh R2.
  - Chỉ `POST /admin/questions/crawl` và CLI YouPass crawler mới dùng ImageMagick (`magick`). Do đó, khi tách YouPass crawler sang GitHub Actions / CLI local và thay phần download/upload R2 bằng **Cloudflare R2 native binding (`env.R2_BUCKET`)**, **toàn bộ API online chạy 100% Native Workers mà KHÔNG cần bất kỳ Cloudflare Container nào.**

---

## 2. Kiểm kê API Phụ thuộc Node / Express (Ngoài CLI, Scripts, Evals)

| Nhóm API | Vị trí (`apps/api/src/...`) | Giải pháp port sang Hono / Workers |
| :--- | :--- | :--- |
| **`express` (`Request`/`Response`)** | `auth/authenticated-request.interface.ts:1`, `auth/auth.guard.ts:9`, `auth/user-id.decorator.ts:2`, `leaderboard/optional-auth.guard.ts:4`, `leaderboard/leaderboard.controller.ts:2`, `onboarding/onboarding.controller.ts:5`, `notification/clerk-webhook.controller.ts:3`, `global-exception-filter.ts:11`, `zod-exception-filter.ts:2`, `grading/release-reserved-quota-on-error.filter.ts:2`, `telemetry/wait-event-throttle.guard.ts:12`, `shared-submissions/shared-comment-throttle.guard.ts:12` | Hono `Context` (`c.req`, `c.header()`, `c.json()`, `c.get('userId')`) và `app.onError()` |
| **`multer` (`FileInterceptor`)** | `grading/grading.module.ts:2,23`, `grading/grading.controller.ts:17,147,149`, `admin/admin-writing-questions.controller.ts:22,182,184` | Web Standard `FormData` / `request.body` streaming lên R2 |
| **`rawBody`** | `main.ts:19`, `notification/clerk-webhook.controller.ts:31` | `c.req.raw` / `await c.req.text()` truyền vào Svix `verifyWebhook` |
| **`node:fs` / `node:path`** | `app.controller.ts:1-2`, `app.module.ts:1`, `grading/file-extraction.service.ts:10`, `writing-questions/learning-content-prewarm-report.ts:1-3` | Import JSON/env binding tĩnh; `split('.').pop()` thay `path.extname` |
| **`node:crypto`** | `payment/payment.controller.ts:16` (`timingSafeEqual`), `admin/admin-writing-questions.service.ts:12` (`randomUUID`), `grading/grading-question-source-identity.ts:3`, `grading/question-visual-content-identity.ts:1`, `ielts-writing-framework/sample-source-identity.ts:1` | `crypto.randomUUID()`, `crypto.subtle.digest('SHA-256', ...)`, `crypto.subtle.timingSafeEqual` (so độ dài hoặc SHA-256 trước) |
| **`Buffer`** | `payment/payment.controller.ts:88-89`, `notification/clerk-webhook.controller.ts:31`, `grading/question-visual-content-identity.ts:89-112`, `admin/admin-writing-questions.service.ts:463`, `admin/remove-watermark-via-gpt-image-2.ts:76-143` | `Uint8Array` / `ArrayBuffer` / `TextEncoder` + base64 Web API |
| **`mammoth`** | `grading/file-extraction.service.ts:11,181` — **CHỈ gọi duy nhất `mammoth.extractRawText({ buffer: file.buffer })`** (0 options, 0 plugins) | Thay bằng `fflate` (chỉ giải nén `word/document.xml`, `< 5 MB` RAM) + giới hạn ZIP-bomb |
| **`rxjs`** | `payment/payment-event.service.ts:2`, `payment/payment.controller.ts:15` | Thay `@Sse` bằng Durable Object (SSE hoặc WebSocket Hibernation) |
| **`@nestjs/event-emitter`** | `app.module.ts:4,41`, `grading/grading.service.ts:5`, `tracking/tracking-stats.service.ts:3,26` | **Cloudflare Queues** (hoặc `ctx.waitUntil` chỉ cho tác vụ không quan trọng) |
| **`@sentry/node`** | `main.ts:2,10`, `global-exception-filter.ts:9` | `@sentry/cloudflare` + `@sentry/hono` |
| **`@aws-sdk/client-s3`** | `writing-question-crawler/image-watermark-pipeline.ts:25`, `scripts/purge-grading-pdf-artifacts.ts:5` *(Admin gọi gián tiếp qua crawler)* | **Cloudflare R2 native binding (`env.R2_BUCKET`)** (+ `aws4fetch` nếu cần presigned URL) |

*(Ghi chú: `node:os` và `node:child_process` chỉ nằm trong `writing-question-crawler/`, `writing-question-importer/`, `grading-evals/`, không có trong runtime API.)*

---

## 3. Tương thích `packages/contracts` & `apps/web/src/app/api-client.ts`

- **`packages/contracts`** ([package.json](file:///data/projects/Ieltswritingaigrader/packages/contracts/package.json), [tsconfig.json](file:///data/projects/Ieltswritingaigrader/packages/contracts/tsconfig.json)):
  - `"type": "module"`, `"zod": "^4.4.3"`, `"module": "NodeNext"`, `"moduleResolution": "NodeNext"`, output ESM + `.d.ts` trong `dist/`.
  - **0 import Node API** (`node:*`, `Buffer`, `process`) trong toàn bộ `packages/contracts/src/` → dùng thẳng trên Hono + Workers (`@hono/zod-validator`).
- **Headers & CORS bắt buộc giữ nguyên:**
  - `credentials: true`, explicit `CORS_ORIGIN` (không dùng `*`).
  - `allowHeaders`: `Authorization`, `Content-Type`, `ngrok-skip-browser-warning` (`api-client.ts:16`), `X-Maintenance-Bypass`.
  - `exposeHeaders`: `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `X-RateLimit-Limit` (`quota.guard.ts`, `wait-event-throttle.guard.ts`, `shared-comment-throttle.guard.ts`), `X-WriteBuddy-Maintenance`, `Retry-After` (`api-client.ts:37`, `maintenance-recovery.ts:110,139`).
- **Điểm chạm Contract phía Frontend (`apps/web/src/app/api-client.ts`) nếu đổi Async / Direct Upload:**
  - `POST /grading` (`:220`), `POST /grading/from-file` (`:255`, multipart), `POST /grading/full-test` (`:282`), `POST /grading/:submissionId/rewrite` (`:668`): nếu chuyển Async Workflows → `202 Accepted` + `{ jobId }` kèm `GET /grading/jobs/:id`.
  - `POST /admin/questions/upload-image` (`:1132`) & `/grading/from-file`: giữ multipart stream lên R2 hoặc đổi sang R2 presigned PUT.
  - `GET /payment/orders/:id/stream` (`:614`, `checkout.tsx:62-109`): sửa bug không fallback polling khi `done: true` / `!res.ok` (hoặc nâng cấp sang WebSocket Hibernation).

---

## 4. Bản đồ 21 Controllers & Đề xuất 5 Wave Strangler Fig

*(Tổng cộng 21 `@Controller` = 19 feature controllers + `AppController` + `SepayPublicWebhookController`.)*

| Wave | Rủi ro | Controllers & Routes | Runtime LOC ước lượng | Ghi chú chuyển đổi |
| :--- | :---: | :--- | :---: | :--- |
| **Wave 1: Public / Read** | Thấp nhất | `AppController` (`/version`, `/health`), `WritingQuestionsController` (`GET /writing-questions*`), `LeaderboardController` (`GET /leaderboard`), `VocabularyController` (`POST /vocabulary/lookup`), `EmailLeadsController` (`POST /email-leads`) | **~2.716 LOC** *(14 file pure dùng lại)* | Validate `packages/domain`, MongoDB-in-DO pool, KV/Cache API cho leaderboard |
| **Wave 2: User CRUD & Auth** | Thấp–TB | `AuthGuard`/`OptionalAuthGuard`, `UserSettings`, `Onboarding`, `Submissions`, `SharedSubmissions`, `Feedback`, `Tracking`, `Telemetry`, `Quota` | **~2.537 LOC** | Port Clerk JWT middleware + Edge Rate Limiting + throttle headers |
| **Wave 3: Payment / Sub / Webhooks / Cron** | Trung bình | `PaymentController` (`/payment/orders*`, `SSE /stream`, `/webhook/sepay`), **xóa P0 `SepayPublicWebhookController`**, `SubscriptionController`, `ClerkWebhookController` (`/clerk-webhook`), `scheduler/` (4 crons) | **~1.419 LOC** | Cắt **atomic** Payment SSE + SePay webhook + 4 crons (`0 2 * * *` UTC = 09:00 VN); Svix `c.req.raw` |
| **Wave 4: Grading & File Upload** | Cao | `GradingController` (`POST /grading`, `/from-file`, `/full-test`, `/:submissionId/rewrite`) | **~4.109 LOC** *(~2.189 LOC pure TS dùng lại)* | Cloudflare Workflows (`202` + polling), `fflate` DOCX + stream R2, Queues cho `grading.completed`/email |
| **Wave 5: Admin** | Cao | `AdminController` (`/admin/me`, `/feedback*`, `/users*`), `AdminWritingQuestionsController` (`/admin/questions*`), `AiUsageStatsController` (`/admin/usage-stats`) | **~2.670 LOC** *(admin 2.446 + ai-usage-log 224)* | Gỡ coupling `writing-question-crawler`; R2 binding cho upload ảnh; Workflow cho GPT Image 2 `remove-watermark` (180s); crawl YouPass chạy GitHub Actions |
