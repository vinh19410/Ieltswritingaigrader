# Phase 01: Siết cứng Runtime Có chọn lọc, Hạ tầng Cloudflare Containers & Kiểm thử Staging

- **Mục tiêu:** Triển khai toàn bộ các hạng mục siết cứng mã nguồn bắt buộc (giữ nguyên 100% API contract giữa `apps/web` và `apps/api`), dựng Cloudflare API Gateway Worker + Primary Durable Object (`1× basic` Always-On, `apac-se`, `APAC`), tích hợp Service Binding vào `deploy/maintenance`, và vượt qua toàn bộ 5 Go/No-Go Hard Gates trên môi trường Staging riêng (`api-staging.writebuddy.io.vn` + Atlas staging).
- **Thời lượng dự kiến:** 5–7 ngày.
- **Phụ thuộc:** Phase 00 hoàn tất (PR #1 đã merge, VPS chạy ổn trên Atlas 24–48h, `ORPHAN_TRANSACTIONS=0`).
- **Hard Gates bắt buộc vượt qua để mở Phase 02:** **Gate 1 (SSE fallback `<= 5s`)**, **Gate 2 (Runtime & Cold-Start `<= 5s`)**, **Gate 3 (Memory `< 75%`, `0` OOM, grading >100s)**, **Gate 4 (RTT p95 `< 250ms`)**, **Gate 5 (Svix `rawBody` & CORS trên Staging)**.

---

## 1. Phân quyền Sở hữu File Độc quyền (3 Track Song song — Zero Overlap)

Mọi file code mới đặt tên `kebab-case`, **`< 200` LOC**. Ba track dưới đây không chạm chung bất kỳ file nào nên có thể thực thi song song hoặc nối tiếp gọn trong PR #2:

| Track | Vai trò | Danh sách file ĐỘC QUYỀN | Ước lượng LOC (file mới) |
| :--- | :--- | :--- | :---: |
| **P1-Dev-A (`apps/api`)** | `Fullstack Dev (WriteBuddy)` | • `apps/api/src/common/client-ip-throttler.guard.ts` *(mới)*<br>• `apps/api/src/common/client-ip-throttler.guard.test.ts` *(mới)*<br>• `apps/api/src/common/runtime-flags.ts` *(mới)*<br>• `apps/api/src/common/runtime-flags.test.ts` *(mới)*<br>• `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/src/app.controller.ts`, `apps/api/src/app.controller.test.ts`<br>• `apps/api/src/database/database.module.ts`, `apps/api/src/database/ensure-indexes.service.ts`<br>• `apps/api/src/subscription/subscription.service.ts`<br>• `apps/api/src/payment/payment-event.service.ts`, `apps/api/src/payment/payment-event.service.test.ts`<br>• `apps/api/src/admin/admin-writing-questions.controller.ts`, `apps/api/src/admin/admin-writing-questions.controller.test.ts`<br>• `apps/api/src/grading/grading.controller.ts` + test liên quan<br>• `apps/api/src/feedback/feedback.service.ts`, `apps/api/src/quota/quota.service.ts`, `apps/api/src/grading/grading-email.service.ts`, `apps/api/src/grading/full-test-session.service.ts`<br>• `apps/api/Dockerfile`, `apps/api/package.json`, `apps/api/.env.example` | `~60 LOC`<br>`~95 LOC`<br>`~55 LOC`<br>`~80 LOC` |
| **P1-Dev-B (`apps/web`)** | `Fullstack Dev (WriteBuddy)` | • `apps/web/src/app/checkout-order-stream.ts` *(mới)*<br>• `apps/web/src/routes/_fullscreen/checkout.tsx` *(sửa)*<br>• `apps/web/test/checkout-order-stream.test.ts` *(mới)* | `~130 LOC`<br>`~150 LOC` |
| **P1-Dev-C (`deploy/cloudflare-api` & `deploy/maintenance`)** | `Fullstack Dev (WriteBuddy)` | • `deploy/cloudflare-api/package.json` *(mới)*<br>• `deploy/cloudflare-api/wrangler.toml` *(mới)*<br>• `deploy/cloudflare-api/src/env-forwarder.js` *(mới)*<br>• `deploy/cloudflare-api/src/readiness-probe.js` *(mới)*<br>• `deploy/cloudflare-api/src/api-container-do.js` *(mới)*<br>• `deploy/cloudflare-api/src/worker.js` *(mới)*<br>• `deploy/cloudflare-api/tests/worker.test.mjs` *(mới)*<br>• `deploy/maintenance/src/config.js`, `deploy/maintenance/src/worker.js`, `deploy/maintenance/wrangler.toml`, `deploy/maintenance/tests/worker.test.mjs` | `~85 LOC`<br>`~85 LOC`<br>`~140 LOC`<br>`~120 LOC`<br>`~165 LOC` |
| **P1-QA & P1-Review** | `Tester` / `Code Reviewer` | `plans/261218-1654-backend-api-cloudflare-migration/reports/qa-phase-01.md`<br>`.../reports/review-phase-01.md` | Read-only code |

---

## 2. Đặc tả Chi tiết Track P1-Dev-A (`apps/api` Runtime Hardening)

### 2.1. Chống Loopback IP Collapse trên `ThrottlerGuard` & `@SkipThrottle()` cho `/health`
1. **Tạo `apps/api/src/common/client-ip-throttler.guard.ts` (`~60 LOC`):**
   - Kế thừa `ThrottlerGuard` (`@nestjs/throttler`), override `protected async getTracker(req: Record<string, any>): Promise<string>`:
     - Ưu tiên đọc header `cf-connecting-ip` (single valid non-empty string, trim).
     - Fallback sang IP đầu tiên trong `x-forwarded-for` (tách dấu phẩy, trim).
     - Cuối cùng mới dùng `req.ips?.[0] || req.ip || 'unknown'`.
   - Trong [apps/api/src/app.module.ts#L73-L78](file:///data/projects/Ieltswritingaigrader/apps/api/src/app.module.ts#L73-L78), đổi `useClass: ThrottlerGuard` → `useClass: ClientIpThrottlerGuard`.
2. **Cập nhật [apps/api/src/main.ts#L19-L36](file:///data/projects/Ieltswritingaigrader/apps/api/src/main.ts#L19-L36):**
   - Dùng `NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true })`.
   - Gọi `app.set('trust proxy', 1)` để Express `req.ip` nhất quán sau proxy/DO.
   - Bật `app.enableShutdownHooks()` để `SIGTERM` gọi sạch `DatabaseModule.onModuleDestroy()` (`client.close()`).
   - Đổi `await app.listen(port)` → `await app.listen(port, '0.0.0.0')`.
3. **Cập nhật `GET /health` trong [apps/api/src/app.controller.ts#L41-L56](file:///data/projects/Ieltswritingaigrader/apps/api/src/app.controller.ts#L41-L56):**
   - Gắn `@SkipThrottle()` lên `getHealth()` (không ăn quota rate limit từ DO readiness probe, cron keep-warm `*/5m` hay client `checkMaintenanceRecovery()`).
   - Khi `mongo !== 'connected'`: đặt HTTP status **`503`** (qua `@Res({ passthrough: true }) res: Response` hoặc `ServiceUnavailableException`) và trả `{ ok: false, service: 'writebuddy-api', mongo: 'disconnected', uptime, checkedAt }`.
   - **QUAN TRỌNG (Đối chiếu tương thích đã xác minh):**
     - **KHÔNG** gắn header `X-WriteBuddy-Maintenance` và **KHÔNG** đặt `maintenance: true` trong body → `detectMaintenanceResponse()` trong `apps/web/src/app/api-client.ts` không bật nhầm trang bảo trì toàn app khi DB chập chờn.
     - [apps/web/src/app/maintenance-recovery.ts#L120-L125](file:///data/projects/Ieltswritingaigrader/apps/web/src/app/maintenance-recovery.ts#L120-L125) kiểm `res.status === 503 || !res.ok || body?.mongo !== 'connected'` trả `still_maintenance` → **tương thích 100%**.
     - `.github/workflows/deploy-api.yml` dùng `curl -fsS .../health` fail sạch trên `503` → **tương thích 100%**.
   - Cập nhật [apps/api/src/app.controller.test.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/app.controller.test.ts) test cả 2 nhánh `200` (`mongo: 'connected'`) và `503` (`mongo: 'disconnected'`), và verify metadata `@SkipThrottle()`.

### 2.2. Connection Pool Cap & Env Flag `SCHEDULER_ENABLED`
1. **Tạo `apps/api/src/common/runtime-flags.ts` (`~55 LOC`):**
   - `isSchedulerEnabled(env = process.env): boolean` — mặc định **`true`**; chỉ trả `false` khi `env.SCHEDULER_ENABLED?.trim().toLowerCase() === 'false'` hoặc `'0'`.
   - `isOnlineCrawlEnabled(env = process.env): boolean` — mặc định `true` cho local/VPS nếu unset; trả `false` khi `env.ENABLE_ONLINE_CRAWL?.trim().toLowerCase() === 'false'` hoặc `'0'` *(Cloudflare `wrangler.toml` đặt tường minh `ENABLE_ONLINE_CRAWL = "false"`)*.
   - `getFromFileMaxConcurrency(env = process.env): number` — mặc định **`3`**, clamp `[1, 4]`.
   - `getMongoMaxPoolSize(env = process.env): number` — mặc định **`20`**, clamp `[5, 50]`.
2. **Cập nhật [apps/api/src/database/database.module.ts#L25-L28](file:///data/projects/Ieltswritingaigrader/apps/api/src/database/database.module.ts#L25-L28):**
   - Thêm `maxPoolSize: getMongoMaxPoolSize()` (`20`) vào `new MongoClient(uri, { appName, serverSelectionTimeoutMS: timeoutMs, maxPoolSize })`.
3. **Cập nhật [apps/api/src/app.module.ts#L58,#L64](file:///data/projects/Ieltswritingaigrader/apps/api/src/app.module.ts#L58-L64):**
   - Chỉ nạp `ScheduleModule.forRoot()` và `SchedulerModule` khi `isSchedulerEnabled()` là `true`:
     ```ts
     ...(isSchedulerEnabled() ? [ScheduleModule.forRoot(), SchedulerModule] : []),
     ```
   - Đảm bảo VPS standby (đặt `SCHEDULER_ENABLED=false`) hoặc mọi bản sao phụ **không bao giờ** chạy `ExpireOrdersScheduler` hay `SubscriptionLifecycleScheduler`.

### 2.3. Triệt tiêu Cold-Start Storm (`<= 5s` p95)
1. **Tách `reconcileTierMismatch()` khỏi `SubscriptionService.onModuleInit()` ([subscription.service.ts#L13,#L18-L23](file:///data/projects/Ieltswritingaigrader/apps/api/src/subscription/subscription.service.ts#L13-L23)):**
   - Gỡ `implements OnModuleInit` và phương thức `onModuleInit()` khỏi `SubscriptionService` (hàm `reconcileTierMismatch()` đã chạy hằng ngày lúc `00:30` qua [SubscriptionLifecycleScheduler.handleReconcile](file:///data/projects/Ieltswritingaigrader/apps/api/src/scheduler/subscription-lifecycle.scheduler.ts#L63-L71)).
2. **Thêm index `users.clerkId` & gom tối ưu khởi tạo index trong [ensure-indexes.service.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/database/ensure-indexes.service.ts):**
   - Bổ sung `this.db.collection('users').createIndex({ clerkId: 1 }, { unique: true, sparse: true, background: true })` (loại bỏ full-collection scan N+1 trong `reconcileTierMismatch()` và `activate()`).
   - Gom các index rải rác từ `FeedbackService` (trùng `feedback.createdAt`), `QuotaService` (`user_daily_quotas`), `GradingEmailService` (`grading_email_counters`, `grading_email_sent_log`), `FullTestSessionService` (`full_test_sessions`) về duy nhất `EnsureIndexesService` (gỡ lời gọi `createIndex` trùng lặp trong `onModuleInit` / constructor của 4 service trên để tránh 30+ round-trip nối tiếp lúc boot).
   - **Tối ưu tốc độ boot:** Chạy toàn bộ nhóm `createIndex` qua 1 `Promise.allSettled` theo batch hoặc cho phép cờ `ENSURE_INDEXES_ON_BOOT=background` (khởi chạy nền không chặn `app.listen()`, vẫn log rõ khi hoàn tất; mặc định trong test chạy đồng bộ hoặc `await` nhanh nhờ Atlas đã có sẵn index từ Stage 1). Đo thực tế trên Staging phải đạt cold-start → `/health 200 connected` **`<= 5s` (p95)**.

### 2.4. Hạ SSE Server Timeout `<= 14 phút`
- Cập nhật [apps/api/src/payment/payment-event.service.ts#L74-L77](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment-event.service.ts#L74-L77): đổi auto-close timeout từ `16 * 60 * 1000` xuống **`14 * 60 * 1000`** (`export const PAYMENT_SSE_TIMEOUT_MS = 14 * 60 * 1000`) để luôn đóng sạch dưới ngưỡng bảo vệ 15 phút của Durable Object.
- Cập nhật [apps/api/src/payment/payment-event.service.test.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment-event.service.test.ts) xác nhận hằng số `<= 14 * 60 * 1000` và phát `{ event: 'timeout' }`.

### 2.5. Cô lập ImageMagick Crawler, Concurrency `/grading/from-file` & Dockerfile Target `production-cf`
1. **Chặn crawl online trên Cloudflare prod ([admin-writing-questions.controller.ts#L107-L132](file:///data/projects/Ieltswritingaigrader/apps/api/src/admin/admin-writing-questions.controller.ts#L107-L132)):**
   - Ngay đầu `triggerCrawl()`: nếu `!isOnlineCrawlEnabled()`, ném `ServiceUnavailableException({ started: false, running: false, message: 'Online YouPass crawl is disabled on this runtime. Run via GitHub Actions workflow_dispatch or local CLI.' })` (`503`, không có `X-WriteBuddy-Maintenance` header).
2. **Giới hạn concurrency & giải phóng RAM buffer trên `POST /grading/from-file` ([grading.controller.ts#L143-L196](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/grading.controller.ts#L143-L196)):**
   - Dùng gói **`p-limit`** đã cài sẵn trong [apps/api/package.json#L49](file:///data/projects/Ieltswritingaigrader/apps/api/package.json#L49) (0 gói npm mới!) tạo limiter `pLimit(getFromFileMaxConcurrency())` (mặc định `3`) bọc giai đoạn extract (`this.fileExtractionService.extractText(file, userId)`).
   - Ngay sau khi `extractText()` trả về chuỗi `content`, giải phóng tham chiếu `file.buffer` (`(file as { buffer?: Buffer }).buffer = undefined`) **trước** khi `await this.gradingService.gradeEssay(...)` (30–120s) để GC thu hồi ngay 10 MB buffer thay vì giữ suốt thời gian chờ OpenAI.
3. **Cập nhật [apps/api/Dockerfile](file:///data/projects/Ieltswritingaigrader/apps/api/Dockerfile):**
   - Thêm target **`production-cf`** ngay sau `build` (và giữ nguyên target `production` ở cuối có `imagemagick*` cho VPS/CLI):
     ```dockerfile
     FROM alpine:3.22 AS production-cf
     RUN apk add --no-cache nodejs tzdata
     WORKDIR /app
     COPY --from=build /app/pruned ./
     ARG APP_VERSION=0.0.0
     ARG GIT_SHA=unknown
     ARG BUILD_AT=unknown
     ENV APP_VERSION=${APP_VERSION}
     ENV GIT_SHA=${GIT_SHA}
     ENV BUILD_AT=${BUILD_AT}
     ENV TZ=Asia/Ho_Chi_Minh
     EXPOSE 9001
     CMD ["node", "dist/main.js"]
     ```
     *(Lưu ý: giá trị `ENV TZ` sẽ khớp kết quả Pre-flight #6 và vẫn cho phép override qua `wrangler.toml` `TZ`.)*
   - Cũng thêm `tzdata` vào stage `production` để VPS/CLI nhất quán.
4. **Cập nhật [apps/api/package.json#L19](file:///data/projects/Ieltswritingaigrader/apps/api/package.json#L19):** bổ sung `src/common/*.test.ts` vào script `"test"` để `pnpm run test:ci` chạy tự động mọi test mới.

---

## 3. Đặc tả Chi tiết Track P1-Dev-B (`apps/web` — Sửa Bug Payment SSE `checkout.tsx`)

1. **Tạo helper thuần `apps/web/src/app/checkout-order-stream.ts` (`~130 LOC`):**
   - Hàm `watchOrderStatusStream({ orderId, streamUrl, getAuthHeaders, getOrderStatus, signal, onConfirmed, onExpired, pollIntervalMs = 5000, fetchImpl = fetch })`:
     - **Fix #1 (Non-2xx check):** `if (!res.ok || !res.body) throw new Error(\`SSE HTTP ${res.status}\`)` → chuyển ngay sang `startPolling()`.
     - **Fix #2 (Streaming UTF-8 & line buffering):** Khởi tạo `let buffer = ''`; đọc bằng `buffer += decoder.decode(value, { stream: true })`, tách theo `\n`, giữ mảnh cuối chưa đủ dòng trong `buffer` sang chunk TCP kế tiếp; xử lý phần dư `buffer` sau `done: true`.
     - **Fix #3 (Xử lý event `timeout`):** Khi nhận `data.event === 'timeout'` → chuyển sang `startPolling()` (kiểm tra trạng thái cuối trên DB thay vì đóng băng màn hình QR, vì SePay có thể đang retry webhook).
     - **Fix #4 (Fallback trên clean EOF `done: true`):** Dùng cờ `let terminalReached = false`. Khi vòng lặp `while (true)` kết thúc (`done: true`) mà `!terminalReached && !signal.aborted` (ví dụ Container bị rollout/eviction đóng TCP gọn) → gọi `startPolling()` ngay lập tức (lần poll đầu chạy ngay hoặc sau `<= 2s`, chu kỳ `5000ms`, đảm bảo phát hiện kết quả `<= 5s`).
     - Tránh tạo trùng timer polling (`if (pollStarted || signal.aborted) return`).
2. **Cập nhật [apps/web/src/routes/_fullscreen/checkout.tsx#L56-L117](file:///data/projects/Ieltswritingaigrader/apps/web/src/routes/_fullscreen/checkout.tsx#L56-L117):** thay thế khối `connectStream()` inline bằng lời gọi `watchOrderStatusStream(...)` + dọn dẹp qua `AbortController`.
3. **Tạo unit test `apps/web/test/checkout-order-stream.test.ts` (`~150 LOC`):**
   - Test 1: Response `503`/`502` không có body SSE → fallback polling và gọi `onConfirmed`.
   - Test 2: Stream đóng sạch (`done: true`) trước khi có terminal event (giả lập DO rollout) → fallback polling ngay và gọi `onConfirmed` trong `<= 5s`.
   - Test 3: Chunk JSON SSE bị xé đôi giữa 2 mảnh UTF-8/TCP → line buffer ghép đúng và gọi `onConfirmed`.
   - Test 4: Nhận `event: "timeout"` → chuyển sang polling để xác nhận trạng thái thực tế (`completed` vs `expired`).

---

## 4. Đặc tả Chi tiết Track P1-Dev-C (Cloudflare API Gateway + Service Binding + Staging)

### 4.1. Dựng `deploy/cloudflare-api/` (Native Durable Object Container API — GA 2026)
Nằm ngoài `pnpm-workspace.yaml` (cùng mẫu `deploy/maintenance/`, 0 thay đổi `pnpm-lock.yaml`), gồm 4 file source nhỏ `< 200 LOC`:

1. **`deploy/cloudflare-api/src/env-forwarder.js` (`~85 LOC`):**
   - Ánh xạ danh sách tường minh toàn bộ biến/secret (xem `plan.md#Mục-6`) từ Worker `env` sang object truyền vào `ctx.container.start({ enableInternet: true, env })`.
   - Fail-fast rõ ràng nếu thiếu `MONGODB_URI`, `MONGODB_DB_NAME`, `OPENAI_API_KEY`, hoặc `CLERK_SECRET_KEY`.
   - Luôn ép mặc định `ENABLE_ONLINE_CRAWL: env.ENABLE_ONLINE_CRAWL ?? 'false'`, `SCHEDULER_ENABLED: env.SCHEDULER_ENABLED ?? 'true'`, `PORT: '9001'`.
2. **`deploy/cloudflare-api/src/readiness-probe.js` (`~85 LOC`):**
   - Vòng lặp retry `waitForContainerReady(tcpPort, { maxAttempts: 20, perAttemptTimeoutMs: 1000, delayMs: 250 })`:
     - Gọi `tcpPort.fetch('http://container/health', { signal: AbortSignal.timeout(1000) })`.
     - Chỉ coi là **Ready** khi `res.status === 200` **VÀ** JSON `body.mongo === 'connected'`.
     - Nếu hết retry, trả HTTP `503` JSON `{ ok: false, code: 'UPSTREAM_STARTING' }` **TUYỆT ĐỐI KHÔNG** có header `X-WriteBuddy-Maintenance: 1` và **KHÔNG** có `maintenance: true`.
3. **`deploy/cloudflare-api/src/api-container-do.js` (`~140 LOC`):**
   - Export class `WriteBuddyApiContainer extends DurableObject`:
     - Đảm bảo container đang chạy: `this.ctx.container.start({ enableInternet: true, env: buildContainerEnv(this.env) })` và gọi `this.ctx.container.setInactivityTimeout(15 * 60 * 1000)` (15 phút).
     - Chạy `waitForContainerReady(port)` nếu container vừa khởi động / chưa ready (cache trạng thái `ready` theo lifecycle instance, reset khi `monitor()` báo container exit).
     - Forward nguyên `request` chưa đọc body sang `port.fetch(request)` — bảo toàn 100% `rawBody` byte-for-byte cho Clerk Svix và giữ nguyên header `X-RateLimit-*` từ NestJS.
4. **`deploy/cloudflare-api/src/worker.js` (`~120 LOC`):**
   - `fetch(request, env)`:
     - Định tuyến 100% traffic vào **1 Primary Durable Object duy nhất**:
       ```js
       const id = env.API_CONTAINER.idFromName('primary')
       const stub = env.API_CONTAINER.get(id, { locationHint: 'apac-se' })
       return stub.fetch(request)
       ```
     - Bọc `try/catch`: nếu DO/Container lỗi, trả HTTP `503` JSON sạch (không gắn `X-WriteBuddy-Maintenance: 1`), giữ nguyên CORS header nếu request có `Origin` thuộc allowlist để client đọc được lỗi đúng chuẩn.
   - `scheduled(_event, env, ctx)`:
     - Trigger `*/5 * * * *` (5 phút/lần) gọi `stub.fetch(new Request('http://internal/health', { method: 'GET' }))` qua `ctx.waitUntil(...)` giữ Container luôn ấm 24/7 và tự phục hồi nhanh sau bảo trì node.
5. **`deploy/cloudflare-api/wrangler.toml`:**
   - Khai báo `name = "writebuddy-api-gateway"`, `main = "src/worker.js"`, `compatibility_date = "2026-08-04"` (hoặc mới nhất hỗ trợ GA Containers).
   - Khai báo `[[containers]]` với `class_name = "WriteBuddyApiContainer"`, `instance_type = "basic"`, `max_instances = 1`, `image = "../../apps/api/Dockerfile"` *(kèm target `production-cf`; kiểm chứng cờ `image_build_target` / `target` của phiên bản `wrangler` lúc triển khai — nếu phiên bản wrangler chưa hỗ trợ `target` trong `wrangler.toml`, tạo file Dockerfile mỏng `deploy/cloudflare-api/Dockerfile` ~55 LOC sao chép đúng stage `build` → `production-cf` để `wrangler deploy` build chính xác image không `imagemagick*`)*.
   - Khai báo `placement = { mode = "smart" }` / `regions = ["APAC"]` theo cú pháp Containers Placement 2026.
   - Khai báo `[triggers] crons = ["*/5 * * * *"]`.
   - Khai báo `[env.staging]` (`name = "writebuddy-api-gateway-staging"`, `MONGODB_DB_NAME = "writebuddy_staging"`, `CORS_ORIGIN` cho staging, `SCHEDULER_ENABLED = "true"`, `ENABLE_ONLINE_CRAWL = "false"`).
6. **`deploy/cloudflare-api/tests/worker.test.mjs` (`~165 LOC`):**
   - Unit test chạy bằng `node --test`: xác minh `rawBody` giữ nguyên byte-for-byte (kể cả ký tự Unicode/khoảng trắng JSON), `readiness-probe` chỉ pass khi `200` + `mongo === 'connected'`, lỗi container trả `503` **không có** `X-WriteBuddy-Maintenance: 1`, `scheduled()` gọi `/health` trên `primary`, `env-forwarder` fail-fast khi thiếu `MONGODB_DB_NAME`.

### 4.2. Nối Service Binding vào `deploy/maintenance` (Single Public Route Owner)
1. **Cập nhật [deploy/maintenance/src/config.js](file:///data/projects/Ieltswritingaigrader/deploy/maintenance/src/config.js):**
   - Thêm trường `apiBackend: 'vps'` vào `DEFAULT_CONFIG` (`'vps' | 'cloudflare'`).
   - Đọc `API_BACKEND` từ `env` và cho phép ghi đè từ KV `maintenance_config.apiBackend` (chỉ chấp nhận `'vps'` hoặc `'cloudflare'`; giá trị lạ fallback về `base.apiBackend`).
2. **Cập nhật [deploy/maintenance/src/worker.js#L121-L156](file:///data/projects/Ieltswritingaigrader/deploy/maintenance/src/worker.js#L121-L156):**
   - Trong `handleMaintenanceRequest(request, env = {}, originFetch = fetch)`:
     - Chọn `const upstreamFetch = config.apiBackend === 'cloudflare' && env.WRITEBUDDY_API?.fetch ? (req) => env.WRITEBUDDY_API.fetch(req) : originFetch`.
     - Dùng `upstreamFetch(request)` tại cả 4 nhánh pass-through (`!config.maintenanceMode`, `isBypassIpAllowed`, `scope === 'login'`, `bypass.action === 'allow'`).
     - **Cam kết bất biến:** `handleMaintenanceRequest` **tuyệt đối không** đọc `request.body`/`text()`/`json()`; giữ nguyên header `Vary: Accept, Origin`, `Access-Control-Allow-Headers` (`Content-Type, Authorization, X-Maintenance-Bypass, ngrok-skip-browser-warning`), `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After` ([http-headers.js#L26-L31](file:///data/projects/Ieltswritingaigrader/deploy/maintenance/src/http-headers.js#L26-L31)), và không chỉnh sửa `X-RateLimit-*` trên response từ upstream.
3. **Cập nhật [deploy/maintenance/wrangler.toml](file:///data/projects/Ieltswritingaigrader/deploy/maintenance/wrangler.toml):**
   - Thêm `API_BACKEND = "vps"` trong `[vars]` (mặc định an toàn khi deploy trước Stage-2 Cutover).
   - Thêm Service Binding:
     ```toml
     [[services]]
     binding = "WRITEBUDDY_API"
     service = "writebuddy-api-gateway"
     ```
   - Thêm block `[env.staging]` gắn route `api-staging.writebuddy.io.vn/*`, `API_HOSTS = "api-staging.writebuddy.io.vn"`, `API_BACKEND = "cloudflare"`, Service Binding `WRITEBUDDY_API` → `writebuddy-api-gateway-staging`.
4. **Cập nhật `deploy/maintenance/tests/worker.test.mjs`:** bổ sung test cho `API_BACKEND=cloudflare` (gọi `env.WRITEBUDDY_API.fetch` với nguyên body/headers), `API_BACKEND=vps` (gọi `originFetch`), KV override `apiBackend`, fallback an toàn khi thiếu binding, và preflight `OPTIONS` với `ngrok-skip-browser-warning` + `X-Maintenance-Bypass`.

---

## 5. Bước 1.4 — Dựng Staging & Chạy Toàn bộ 5 Hard Gates (Bắt buộc)

1. **Deploy Staging:**
   - Nạp đầy đủ secrets vào `writebuddy-api-gateway-staging` (trỏ vào MongoDB Atlas staging DB `writebuddy_staging`, Clerk test/staging webhook secret, OpenAI key).
   - Deploy `deploy/cloudflare-api` (`--env staging`) và `deploy/maintenance` (`--env staging`) lên route `https://api-staging.writebuddy.io.vn/*`.
2. **Chạy Ma trận Kiểm chứng Staging (Bắt buộc PASS 100% và lưu chứng cứ vào `reports/qa-phase-01.md`):**

| Test ID | Gate | Kịch bản kiểm chứng trên `api-staging.writebuddy.io.vn` | Ngưỡng Pass |
| :--- | :---: | :--- | :--- |
| **STG-01** | Gate 2 | Cold-start container (10 lần sau khi stop/redeploy) → đo thời gian tới `GET /health` trả `200` + `mongo: "connected"` | **p95 `<= 5.0 giây`** |
| **STG-02** | Gate 2 | Gửi 100 request đồng thời từ 2 IP khác nhau (mô phỏng 2 client thực hoặc header `CF-Connecting-IP` từ 2 nguồn) + kiểm `/health` không bị throttle | **`0` lỗi `429` chéo** giữa 2 IP; `/health` không giảm quota |
| **STG-03** | Gate 2 | Tạm sai URI/ngắt quyền DB staging → gọi `GET /health` | Trả HTTP **`503`**, `mongo: "disconnected"`, **KHÔNG** có `X-WriteBuddy-Maintenance: 1` |
| **STG-04** | Gate 3 | Kiểm tra image `production-cf`: `docker run --rm <img-cf> sh -c "command -v magick"` và gọi `POST /admin/questions/crawl` trên staging | Không có binary `magick`; endpoint `/crawl` trả **`503`** |
| **STG-05** | Gate 3 | **Soak & Memory Stress:** Chạy đồng thời **5 upload 10 MB** (`/grading/from-file`, kiểm concurrency queue 3–4) + **2 `POST /grading/full-test`** + **1 kết nối SSE 14 phút** + **1 lượt grading chạy > 100s** | Peak RAM **`< 75%` (`< 768 MiB`)**, **`0`** OOM-kill (`exit 137`), **`0`** lỗi timeout/connection reset |
| **STG-06** | Gate 1 | Mở checkout trên web trỏ staging → kích hoạt redeploy/kill container giữa phiên SSE → xác nhận thanh toán bằng webhook test | `checkout.tsx` tự fallback polling và chuyển `confirmed` trong **`<= 5 giây`** sau khi webhook hoàn tất |
| **STG-07** | Gate 4 | Đo 50 mẫu RTT từ mạng Việt Nam tới `GET /health` và `GET /writing-questions` trên staging DO `apac-se` | **p95 `< 250 ms`** |
| **STG-08** | Gate 5 | Gửi `POST /clerk-webhook` bằng chữ ký Svix thật (từ Clerk Webhook Testing / Svix CLI) đi qua `Maintenance → API GW → DO → Container` | Chữ ký đúng → **`200`**; chữ ký sửa 1 byte → **`401`** |
| **STG-09** | Gate 5 | `curl -i -X OPTIONS https://api-staging.writebuddy.io.vn/health -H "Origin: https://writebuddy.io.vn" -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: ngrok-skip-browser-warning, x-maintenance-bypass"` | Đủ `Access-Control-Allow-Headers` (`ngrok-skip-browser-warning, X-Maintenance-Bypass`), `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`, `Vary: Accept, Origin` |

---

## 6. Phân tích Failure Modes & Giảm thiểu (Phase 01)

| Failure Mode | Nguyên nhân gốc | Cách ngăn chặn trong thiết kế |
| :--- | :--- | :--- |
| **Staging RTT p95 `>= 250ms`** | Cloudflare đặt Container ở Sydney/Tokyo thay vì gần Singapore | Gắn `locationHint: 'apac-se'` trên DO + `regions: ["APAC"]`; nếu vẫn cao, đo breakdown `CF-Ray` PoP + Atlas RTT và cân nhắc báo `Kongming`/`WriteBuddy Chief` trước khi Go-Live. |
| **Peak RAM Staging `>= 75%` khi soak 5 upload 10 MB** | File `.docx` ZIP giải nén phình heap V8 | Giảm `FROM_FILE_MAX_CONCURRENCY` xuống `2` hoặc đổi 1 dòng `instance_type = "standard-1"` (4 GiB RAM) trong `wrangler.toml`. |
| **Worker vô tình tiêu thụ `rawBody` làm hỏng Svix** | Code middleware log/parse `request.json()` | Cấm tuyệt đối đọc body ở cả `deploy/maintenance` lẫn `deploy/cloudflare-api`; khóa cứng bằng unit test + STG-08. |
| **`wrangler` không hỗ trợ `target = "production-cf"` trực tiếp** | Khác biệt schema `wrangler.toml` giữa các bản CLI | Kiểm chứng ngay lúc dựng `deploy/cloudflare-api`; fallback sạch bằng `deploy/cloudflare-api/Dockerfile` chỉ chứa stage `build` → `production-cf`. |
| **Container chết ngang lúc `wrangler deploy` cắt bài đang chấm** | Rollout gửi `SIGTERM` cho container Always-On | `app.enableShutdownHooks()` đóng sạch DB; staging test xác minh mức độ ảnh hưởng; hướng dẫn vận hành deploy production ngoài giờ cao điểm (hoặc chuyển Async Workflows ở Phase 03). |
