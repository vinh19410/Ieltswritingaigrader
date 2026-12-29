# Báo cáo Audit Kỹ thuật Backend/API (`apps/api`) — Chuẩn bị Migrate VPS → Cloudflare

- **Ngày kiểm chứng:** 2026-12-18
- **Repository:** `/data/projects/Ieltswritingaigrader` (nhánh `feat/vps-apply-caddy-action`)
- **Mục tiêu:** Kiểm toán toàn bộ cấu trúc runtime, hạ tầng triển khai hiện tại, endpoints/auth/webhooks, trạng thái in-memory, cron jobs, timeout AI, native dependencies và biến môi trường của `apps/api` để phục vụ quyết định kiến trúc và lập kế hoạch migrate lên Cloudflare.

---

## 1. Thực trạng Triển khai & Hạ tầng Hiện tại (`VPS` + `Cloudflare Web/Maintenance`)

1. **Runtime & Container (`apps/api/Dockerfile`, `apps/api/src/main.ts`):**
   - NestJS 11 (`@nestjs/common`/`@nestjs/core` `^11.1.24`) + `@nestjs/platform-express` + Node 22 trên nền `alpine:3.22` (`apps/api/Dockerfile#L1-L57`), lắng nghe `PORT ?? 9001` (`apps/api/src/main.ts#L33`, `EXPOSE 9001`, `CMD ["node", "dist/main.js"]`).
   - Kích hoạt `NestFactory.create(AppModule, { rawBody: true })` (`apps/api/src/main.ts#L19`), `GlobalExceptionFilter`, `ZodExceptionFilter`, và `app.enableCors({ origin, credentials: true, exposedHeaders: ['X-RateLimit-Remaining', 'X-RateLimit-Reset'] })` (`apps/api/src/main.ts#L21-L32`).
   - Khởi tạo Sentry qua `@sentry/node` nếu có `SENTRY_DSN` (`apps/api/src/main.ts#L9-L15`).
2. **PHÁT HIỆN TRỌNG YẾU — Database đang self-hosted trên VPS, CHƯA nằm trên MongoDB Atlas:**
   - `deploy/vps-docker-compose.yml` (`#L1-L32`) chạy **cả** service `api` (bind `127.0.0.1:${API_HOST_PORT:-9001}:9001`) **lẫn** service `mongodb` (`image: mongo:7`, volume `mongodb_data:/data/db`) trên cùng VPS `116.118.9.81`.
   - `docs/deployment-guide.md#L107-L108` xác nhận cấu hình production hiện dùng `MONGODB_URI=mongodb://mongodb:27017` và `MONGODB_DB_NAME=writebuddy`.
   - **Hệ quả bắt buộc:** Không thể rút VPS `116.118.9.81` hoặc chỉ di chuyển `apps/api` lên Cloudflare nếu chưa tách MongoDB ra khỏi VPS (ví dụ migrate sang MongoDB Atlas Singapore) trước hoặc theo cutover 2 chặng.
3. **CI/CD hiện tại (`.github/workflows/deploy-api.yml`):**
   - Chạy trên **`runs-on: [self-hosted, Linux, X64]`** (`.github/workflows/deploy-api.yml#L35`, `#L118`, `#L285`) — cần xác minh runner self-hosted này có đang nằm ngay trên VPS `116.118.9.81` hay máy khác trước khi ngắt VPS.
   - Quy trình: `pnpm install --frozen-lockfile` → `pnpm run test:ci` → build `apps/api/Dockerfile` (`linux/amd64`) → push Docker Hub `${DOCKERHUB_USERNAME}/writebuddy-api:latest` & `:<github-sha>` → SSH (`appleboy/ssh-action@v1`) vào `VPS_HOST` `/opt/writebuddy` → đối chiếu `MONGODB_DB_NAME` với `PRODUCTION_MONGODB_DB_NAME` → `docker compose up -d api` (kèm rollback tag nếu fail) → check `GET /health` (`"mongo": "connected"`) và `GET /version` (`RELEASE_SHA`) → gửi Discord webhook (`notify_discord`).
4. **Hạ tầng Frontend & Trang Bảo Trì (đã có sẵn trong repo):**
   - Frontend (`apps/web/wrangler.toml#L1-L21`) đã deploy trên **Cloudflare Workers Static Assets** (`not_found_handling = "single-page-application"`).
   - Cơ chế Bảo trì 2 lớp (`plans/261218-0738-maintenance-mode-page/plan.md`):
     - Edge Worker `deploy/maintenance/src/worker.js` + `deploy/maintenance/wrangler.toml` (`writebuddy-maintenance`, `compatibility_date = "2026-05-05"`, hiện comment `routes` cho `api.writebuddy.io.vn/*`, hỗ trợ optional `MAINTENANCE_KV`, bypass cookie/header/IP, `/_maintenance/status`, trả `503` kèm header `X-WriteBuddy-Maintenance: 1` và `body.maintenance: true`).
     - VPS Caddy fallback (`deploy/maintenance/Caddyfile.maintenance.example`) và workflow `.github/workflows/vps-maintenance.yml`.
     - In-app `<MaintenanceGate>` trong `apps/web` chỉ kích hoạt runtime maintenance khi thấy chữ ký tường minh (`X-WriteBuddy-Maintenance: 1` hoặc `body.maintenance === true`) để **không** nhầm với HTTP `503` nghiệp vụ từ endpoint `sample-essay` (`apps/api/src/writing-questions/writing-questions.controller.ts#L55,#L70,#L85,#L100,#L115`).

---

## 2. Kiểm kê Module, Controller, Auth & Webhooks

### 2.1. NestJS Modules (`apps/api/src/app.module.ts`)
- `apps/api/src/` có **26 file `*.module.ts`** (1 `app.module.ts` + 25 module con):
  - `AppModule` (`apps/api/src/app.module.ts#L38-L79`) import `ConfigModule.forRoot` (`isGlobal: true`), `EventEmitterModule.forRoot()`, `ThrottlerModule.forRoot`, `ScheduleModule.forRoot()`, đăng ký `APP_GUARD` toàn cục = `ThrottlerGuard`, và nạp **22 feature/infra modules**: `AuthModule`, `DatabaseModule`, `AiUsageLogModule`, `GradingModule`, `WritingQuestionsModule`, `SubmissionsModule`, `UserSettingsModule`, `TrackingModule`, `OnboardingModule`, `QuotaModule`, `ThrottleConfigModule`, `LeaderboardModule`, `PaymentModule`, `SubscriptionModule`, `NotificationModule`, `SchedulerModule`, `VocabularyModule`, `EmailLeadsModule`, `SharedSubmissionsModule`, `FeedbackModule`, `AdminModule`, `TelemetryModule`.
  - **3 module không import trực tiếp trong `AppModule`**: `ThrottleModule` (được `GradingModule` import tại `apps/api/src/grading/grading.module.ts#L20`), `CommandsModule` (entrypoint CLI `apps/api/src/cli.ts`), và `WritingQuestionCrawlerModule` (import trong `AdminModule` / `CommandsModule`).

### 2.2. Danh sách 19 Controllers, Endpoints & Cơ chế Auth

| Controller (`file:line`) | Method & Path | Auth / Role / Throttle | Ghi chú vận hành |
| :--- | :--- | :--- | :--- |
| `AppController` (`apps/api/src/app.controller.ts#L27-L56`) | `GET /version`, `GET /health` | Public | `/health` chạy `db.command({ ping: 1 })` trả `mongo: "connected" \| "disconnected"` |
| `GradingController` (`apps/api/src/grading/grading.controller.ts#L101-L373`) | `POST /grading`, `POST /grading/from-file`, `POST /grading/full-test`, `POST /grading/:submissionId/rewrite` | `AuthGuard`; `full-test` gắn `@QuotaCost(2)`; `from-file` dùng `ReleaseReservedQuotaOnErrorFilter` + `FileInterceptor` | `GradingService.gradeEssay` phát event `grading.completed`; controller gọi fire-and-forget `autoSendSingleReport`/`autoSendFullTestReport` |
| `WritingQuestionsController` (`apps/api/src/writing-questions/writing-questions.controller.ts#L7-L118`) | `GET /writing-questions`, `GET /writing-questions/:id`, `GET /writing-questions/:id/writing-guide`, `GET /writing-questions/:id/collocations`, `GET /writing-questions/:id/sample-essay` | Public | 3 route learning content có lazy AI generation + in-memory in-flight dedupe `Map`; lỗi sinh trả HTTP `503` nghiệp vụ |
| `SubmissionsController` (`apps/api/src/submissions/submissions.controller.ts#L6-L35`) | `GET /submissions`, `GET /submissions/question/:questionId`, `GET /submissions/:id` | `AuthGuard` | Scope theo `userId` |
| `SharedSubmissionsController` (`apps/api/src/shared-submissions/shared-submissions.controller.ts#L29-L119`) | `GET/PUT /submissions/:submissionId/share`, `GET /shared-submissions/:shareToken`, `GET/POST /shared-submissions/:shareToken/comments`, `PATCH/DELETE /shared-submissions/:shareToken/comments/:commentId` | `AuthGuard` (class-level); ghi comment dùng `@SkipThrottle()` + `SharedCommentThrottleGuard` | Bảo vệ thao tác comment |
| `TrackingController` (`apps/api/src/tracking/tracking.controller.ts#L6-L15`) | `GET /tracking/progress` | `AuthGuard` | Đọc `user_progress_stats` |
| `UserSettingsController` (`apps/api/src/user-settings/user-settings.controller.ts#L7-L22`) | `GET /user-settings`, `PATCH /user-settings` | `AuthGuard` | — |
| `OnboardingController` (`apps/api/src/onboarding/onboarding.controller.ts#L7-L40`) | `GET /onboarding/status`, `POST /onboarding/complete`, `POST /onboarding/skip`, `POST /onboarding/entry-test` | `AuthGuard` | `entry-test` gọi OpenAI (`timeout: 25_000`) |
| `QuotaController` (`apps/api/src/quota/quota.controller.ts#L9-L22`) | `GET /quota` | `AuthGuard` | — |
| `LeaderboardController` (`apps/api/src/leaderboard/leaderboard.controller.ts#L8-L20`) | `GET /leaderboard` | `OptionalAuthGuard` (`apps/api/src/leaderboard/optional-auth.guard.ts#L8-L32`) | Public nếu thiếu Bearer token; resolve user từ Clerk API + `LeaderboardCacheService` in-memory |
| `PaymentController` (`apps/api/src/payment/payment.controller.ts#L29-L104`) | `POST /payment/orders`, `GET /payment/orders/:id`, `POST /payment/orders/:id/cancel`, `Sse /payment/orders/:id/stream`, `POST /payment/webhook/sepay` | `AuthGuard` cho 4 route orders; `webhook/sepay` Public + `@SkipThrottle()` + `Apikey` | `@Sse` stream dùng RxJS `Observable` + `PaymentEventService` in-memory (`Map`) |
| `SepayPublicWebhookController` (`apps/api/src/payment/sepay-public-webhook.controller.ts#L6-L20`) | `POST /sepay-payment` | Public, `@SkipThrottle()` | **KHÔNG kiểm tra API key / chữ ký** *(Xem mục 2.3)* |
| `SubscriptionController` (`apps/api/src/subscription/subscription.controller.ts#L13-L42`) | `GET /subscription`, `PATCH /subscription`, `POST /subscription/cancel`, `GET /subscription/transactions` | `AuthGuard` (class-level) | — |
| `VocabularyController` (`apps/api/src/vocabulary/vocabulary.controller.ts#L5-L15`) | `POST /vocabulary/lookup` | Public | — |
| `EmailLeadsController` (`apps/api/src/email-leads/email-leads.controller.ts#L10-L20`) | `POST /email-leads` | Public | — |
| `FeedbackController` (`apps/api/src/feedback/feedback.controller.ts#L15-L25`) | `POST /feedback` | `AuthGuard` | — |
| `TelemetryController` (`apps/api/src/telemetry/telemetry.controller.ts#L20-L35`) | `POST /telemetry/wait-event` | `AuthGuard`, `@SkipThrottle()` + `WaitEventThrottleGuard` | — |
| `AdminController` (`apps/api/src/admin/admin.controller.ts#L34-L138`) | `GET /admin/me` (`admin`, `content-editor`), `GET/PATCH /admin/feedback*`, `GET /admin/users*` | `AuthGuard` + `AdminGuard` | Mặc định chỉ `['admin']`; `/admin/me` mở thêm `'content-editor'` |
| `AdminWritingQuestionsController` (`apps/api/src/admin/admin-writing-questions.controller.ts#L72-L390`) | `GET/POST/PATCH/DELETE /admin/questions*`, `POST /admin/questions/crawl` (`202`), `GET /admin/questions/crawl-status`, `POST /admin/questions/upload-image`, `POST /admin/questions/:id/remove-watermark`, `POST /admin/questions/:id/generate-*` | `AuthGuard` + `AdminGuard` + `@RequireAdminRoles('admin', 'content-editor')`; `generate-*` có `@Throttle(...)` | `POST /crawl` chạy nền + flag `this.crawl.isRunning` in-memory; `remove-watermark` dùng GPT Image 2 (`180_000 ms`) |
| `AiUsageStatsController` (`apps/api/src/ai-usage-log/ai-usage-stats.controller.ts#L7-L16`) | `GET /admin/usage-stats` | `AuthGuard` + `AdminGuard` | Chỉ `['admin']` |
| `ClerkWebhookController` (`apps/api/src/notification/clerk-webhook.controller.ts#L81-L139`) | `POST /clerk-webhook` | Public, `@SkipThrottle()`, Svix signature | Cần `req.rawBody` + `CLERK_WEBHOOK_SECRET` |

**Cơ chế Auth Guards:**
- `AuthGuard` (`apps/api/src/auth/auth.guard.ts#L12-L45`): verify JWT Bearer bằng `verifyToken(token, { secretKey: CLERK_SECRET_KEY })` (`@clerk/backend`), gán `request.userId = payload.sub`.
- `AdminGuard` (`apps/api/src/auth/admin.guard.ts#L20-L74`): đọc CSV `ADMIN_USER_IDS` và `CONTENT_EDITOR_USER_IDS` **một lần khi khởi tạo** (`apps/api/src/auth/admin-user-ids.ts#L5-L24`), fail-closed khi rỗng (thay đổi env bắt buộc khởi động lại instance).

### 2.3. Webhooks & Phát hiện Bảo mật P0
1. **`POST /clerk-webhook` (`apps/api/src/notification/clerk-webhook.controller.ts#L22-L139`):**
   - Dùng `toWebRequest(req)` lấy `req.rawBody ?? Buffer.alloc(0)` (nhờ `rawBody: true` trong `main.ts#L19`) đưa cho `verifyWebhook` (`@clerk/backend/webhooks`) với `CLERK_WEBHOOK_SECRET` (fail-closed `401`).
   - Khi `event.type === 'user.created'`, gọi `NotificationService.sendDiscordMessage(...)` tới `DISCORD_WEBHOOK_URL` (`AbortSignal.timeout(5_000)`, `apps/api/src/notification/notification.service.ts#L122-L147`).
2. **`POST /payment/webhook/sepay` (`apps/api/src/payment/payment.controller.ts#L82-L103`):**
   - Kiểm tra header `Authorization: Apikey <SEPAY_WEBHOOK_KEY>` bằng `crypto.timingSafeEqual` (`#L88-L95`), không cần `rawBody`.
3. **PHÁT HIỆN BẢO MẬT P0 — `POST /sepay-payment` (`apps/api/src/payment/sepay-public-webhook.controller.ts#L6-L20`):**
   - Endpoint public `@SkipThrottle()` này chỉ parse `sepayWebhookSchema.safeParse(body)` rồi gọi thẳng `this.paymentService.handleWebhook(result.data)` mà **KHÔNG kiểm tra chữ ký hay API key**.
   - **Bắt buộc** kiểm tra xem SePay Dashboard trên production có còn trỏ vào `/sepay-payment` hay đã dùng `/payment/webhook/sepay`, và gỡ bỏ hoặc bổ sung xác thực trước/trong quá trình migrate lên edge công khai.

---

## 3. Ràng buộc Runtime, Native Binary & Trạng thái Process-Local

### 3.1. MongoDB Driver & Index Initialization
- `DatabaseModule` (`apps/api/src/database/database.module.ts#L20-L53`) dùng `mongodb` v7 (`MongoClient` persistent connection pool kết nối khi boot, `client.close()` khi `onModuleDestroy`), không dùng transaction (`startTransaction`/`withTransaction`).
- `EnsureIndexesService` (`apps/api/src/database/ensure-indexes.service.ts#L6-L138`) chạy `Promise.all([...createIndex(...)])` trên ~15 collections ngay trong `onModuleInit()` — tức sẽ **chạy lại mỗi lần container cold-start**.

### 3.2. Native Binary: ImageMagick 7 (`magick`)
- `apps/api/Dockerfile#L47` cài `imagemagick imagemagick-jpeg imagemagick-webp`.
- `apps/api/src/writing-question-crawler/image-watermark-pipeline.ts#L181-L200` gọi `execFileAsync('magick', [inPath, '-fuzz', '3%', '-fill', '#FFFBFB', '-opaque', '#F5F1F1', outPath], { timeout: MAGICK_TIMEOUT_MS })` (`MAGICK_TIMEOUT_MS = 120_000`) qua file tạm `tmpdir()`.
- Chỉ dùng cho pipeline crawl YouPass (`POST /admin/questions/crawl`, CLI `crawl:youpass-*` / `crawl:writing-questions` và script backfill). Lưu ý: route `POST /admin/questions/:id/remove-watermark` dùng GPT Image 2 (`GPT_IMAGE_2_OPENAI_TIMEOUT_MS = 180_000`, `apps/api/src/admin/remove-watermark-via-gpt-image-2.ts#L4`), **không** gọi `magick`.
- Tuy nhiên, nếu giữ nguyên NestJS trong Docker trên Cloudflare Containers thì ImageMagick chạy bình thường; ngược lại không thể chạy trực tiếp trong Cloudflare Workers isolate.

### 3.3. Upload & File Extraction (`multer`, `mammoth`)
- `POST /grading/from-file` (`apps/api/src/grading/grading.controller.ts#L47-L55,#L143-L166`): `FileInterceptor('file')` memory storage giới hạn `10 MB`, `files: 1`, `fields: 4`, `parts: 5`.
- `POST /admin/questions/upload-image` (`apps/api/src/admin/admin-writing-questions.controller.ts#L180-L196`): giới hạn `10 MB`, `files: 1`.
- `FileExtractionService` (`apps/api/src/grading/file-extraction.service.ts#L56-L78`): `.docx` parse in-memory bằng `mammoth`; ảnh (`.jpg/.jpeg/.png/.webp/.heic`) và `.pdf` encode base64 gửi OpenAI (`timeout: 13_000`).

### 3.4. Trạng thái In-Memory (Process-Local) — Cản trở Scale-to-Zero & Multi-Replica
1. **`PaymentEventService` (`apps/api/src/payment/payment-event.service.ts#L11-L102`):**
   - Lưu `private readonly listeners = new Map<string, Set<OrderListener>>()` trong RAM phục vụ `@Sse('payment/orders/:id/stream')` (auto-close 16 phút, heartbeat 30s).
   - Nếu chạy nhiều replica hoặc container ngủ giữa lúc chờ chuyển khoản, `POST /payment/webhook/sepay` và kết nối SSE có thể không nằm cùng process, làm rớt realtime notification (dù client/DB vẫn đối soát được qua `GET /payment/orders/:id`).
2. **`LeaderboardCacheService` (`apps/api/src/leaderboard/leaderboard-cache.service.ts#L25-L154`):**
   - Lưu `payloads`, `ranks`, `identities` bằng 3 `Map` trong RAM (TTL 300–600s / 3600s) kèm fire-and-forget `this.refreshCache(...)` (`apps/api/src/leaderboard/leaderboard.service.ts#L43`).
3. **`ThrottlerModule` & `ThrottleConfigService`:**
   - `ThrottlerModule.forRoot` (`apps/api/src/app.module.ts#L42-L47`) dùng **in-memory storage mặc định**.
   - `ThrottleConfigService` (`apps/api/src/throttle-config/throttle-config.service.ts#L17-L52`) cache `throttle_config` trong RAM `60_000 ms` (chú ý `ThrottleGuard` đọc/cộng atomic quota ngày `user_daily_quotas` trên MongoDB tại `apps/api/src/throttle/throttle.guard.ts#L60-L64`).
4. **Background Fire-and-Forget sau Response:**
   - `EventEmitter2` phát `grading.completed` (`apps/api/src/grading/grading.service.ts#L247`) → `TrackingStatsService.handleGradingCompleted` (`@OnEvent('grading.completed', { async: true })`, `apps/api/src/tracking/tracking-stats.service.ts#L26-L49`) tính lại `user_progress_stats` bất đồng bộ sau khi response đã trả về.
   - `GradingController.autoSendSingleReport` & `autoSendFullTestReport` (`apps/api/src/grading/grading.controller.ts#L283-L326`) gọi `void this.gradingEmailService.autoSendAfterGrade(...)` không `await`.
   - Nếu container bị cắt điện/sleep quá nhanh sau HTTP response, các tác vụ nền này có nguy cơ đứt ngang.
5. **In-Flight Dedupe & Crawl Mutex:**
   - `CrawlWritingQuestionsService.running` (`apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts#L97-L120`).
   - `inFlight` Maps trong `GradingRewriteService` (`#L35`), `WritingGuideService`, `CollocationService`, `SampleEssayService`.

---

## 4. Cron Jobs (`@nestjs/schedule`) & Xung đột Scale-to-Zero

`SchedulerModule` có **4 cron jobs** đang chạy trong process NestJS:
1. `ExpireOrdersScheduler.expireOrders` (`apps/api/src/scheduler/expire-orders.scheduler.ts#L12-L26`): `@Cron('* * * * *')` (**mỗi 1 phút**) — `updateMany` trên `orders` (`status: 'pending'`, `expiresAt <= now`).
2. `SubscriptionLifecycleScheduler` (`apps/api/src/scheduler/subscription-lifecycle.scheduler.ts`):
   - `handleExpiry` (`#L19`): `@Cron('5 0 * * *')` (00:05 hằng ngày) — hạ cấp subscription hết hạn.
   - `handleReminders` (`#L30`): `@Cron('0 9 * * *')` (09:00 hằng ngày) — lưu ý `#L34-L35` dùng `today.setHours(0, 0, 0, 0)` phụ thuộc timezone container, gửi email Resend tuần tự.
   - `handleReconcile` (`#L63`): `@Cron('30 0 * * *')` (00:30 hằng ngày).

**Xung đột kiến trúc:** Nếu chạy Cloudflare Container với `scale-to-zero`, `@nestjs/schedule` ngừng chạy khi container ngủ. Ngược lại, nếu dùng Cloudflare Cron Trigger gọi vào container mỗi 1 phút (`* * * * *`) cho `expireOrders`, container sẽ **không bao giờ ngủ** (tương đương always-on 730 giờ/tháng). Nếu muốn scale-to-zero, phải chuyển `expireOrders` sang Cloudflare Cron Trigger + MongoDB/lazy expiry khi đọc, hoặc chấp nhận chạy Always-On (`1× basic`).

---

## 5. Ngân sách Timeout AI & External Calls

| Tác vụ / Endpoint | Timeout & Retry cấu hình trong code | Nguồn kiểm chứng |
| :--- | :--- | :--- |
| `POST /grading` (`gradeEssay`) | `GRADING_OPENAI_TIMEOUT_MS = 120_000`, `MAX_RETRIES = 1`, `MAX_ATTEMPTS = 2` (tối đa > 120–240s+ nếu retry) | `apps/api/src/grading/grading-openai-runtime.ts#L3-L10,#L112` |
| `POST /grading/full-test` | `Promise.all` chạy song song Task 1 + Task 2 (`gradeEssay`) | `apps/api/src/grading/grading.controller.ts#L220-L223` |
| `POST /grading/from-file` | Extract OpenAI (`timeout: 13_000`) + `gradeEssay` (`120_000` × retry) | `apps/api/src/grading/file-extraction.service.ts#L59` |
| `POST /admin/questions/:id/remove-watermark` | `GPT_IMAGE_2_OPENAI_TIMEOUT_MS = 180_000`, `retries = 0` | `apps/api/src/admin/remove-watermark-via-gpt-image-2.ts#L4,#L71` |
| `POST /onboarding/entry-test` | `timeout: 25_000` | `apps/api/src/onboarding/onboarding.service.ts#L33` |
| `POST /clerk-webhook` → Discord | `AbortSignal.timeout(5_000)` | `apps/api/src/notification/notification.service.ts#L134` |
| YouPass image pipeline | Download `60_000`, `magick` `120_000`, R2 `60_000` | `apps/api/src/writing-question-crawler/image-watermark-pipeline.ts#L34-L36` |
| MongoDB `serverSelectionTimeoutMS` | `Number(MONGODB_TIMEOUT_MS) \|\| 10000` | `apps/api/src/config/database-config.ts#L7` |

---

## 6. Kiểm kê Biến Môi trường & Secrets (`apps/api`)

Tổng hợp từ `apps/api/.env.example`, `docs/deployment-guide.md#L103-L154`, `apps/api/src/config/*.ts` và quét `apps/api/src/`:

- **Core / Runtime / Database:** `NODE_ENV`, `PORT` (`9001`), `MONGODB_URI`, `MONGODB_DB_NAME`, `MONGODB_TIMEOUT_MS`, `CORS_ORIGIN`, `SENTRY_DSN`, `WEB_APP_ORIGIN`, `THROTTLE_TTL`, `THROTTLE_LIMIT`, `DAILY_GRADING_LIMIT`.
- **AI Providers:** `OPENAI_API_KEY` *(bắt buộc lúc boot — fail-closed nếu thiếu)*, `OPENAI_BASE_URL`, `OPENAI_MODEL` (`gpt-6-luna`), `OPENAI_MODEL_TASK1`, `OPENAI_VISION_BASE_URL`, `LEARNING_CONTENT_MODEL` (`deepseek-v4-flash` trong code; prod đang ghim `gpt-5.6-luna` theo `docs/deployment-guide.md#L120`), `LEARNING_CONTENT_BASE_URL`, `LEARNING_CONTENT_API_KEY`, `SAMPLE_ESSAY_IMAGE_HOSTS`.
- **Auth / Admin / Webhooks:** `CLERK_SECRET_KEY` *(bắt buộc lúc boot)*, `CLERK_PUBLISHABLE_KEY`, `CLERK_WEBHOOK_SECRET`, `ADMIN_USER_IDS`, `CONTENT_EDITOR_USER_IDS`, `DISCORD_WEBHOOK_URL`.
- **Payment / Email / Cloudflare R2:** `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER`, `SEPAY_API_TOKEN`, `SEPAY_WEBHOOK_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`.
- **Build Metadata (Dockerfile ARGs):** `APP_VERSION`, `GIT_SHA`, `BUILD_AT`.
