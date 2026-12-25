# Phản biện Độc lập (Red-Team) & Phán quyết Điều phối — Migrate Backend/API (`apps/api`) lên Cloudflare

- **Ngày lập:** 2026-12-18
- **Tác giả phản biện:** `Kongming (WriteBuddy)` (Senior Strategist & Escalation Counsel, read-only)
- **Trọng tài điều phối:** `WriteBuddy Chief (Chief of Staff)` — thống nhất giữa [architecture-decision.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/reports/architecture-decision.md) và phản biện của Kongming để `Planner (WriteBuddy)` lập kế hoạch không mâu thuẫn.

---

## 0. Phán quyết Trọng tài Bắt buộc cho `Planner (WriteBuddy)` (5 Binding Rulings)

Khi lập `plan.md` và các file `phase-*.md`, `Planner` phải tuân thủ 5 phán quyết hợp nhất sau đây:

1. **Siết cứng mã nguồn có chọn lọc TRƯỚC Cutover Compute (KHÔNG giữ ảo tưởng "0 sửa code"):**
   Giữ nguyên 100% API contract giữa `apps/web` và `apps/api` để bảo toàn đường rollback < 30 giây về VPS, nhưng **bắt buộc** sửa các lỗ hổng P0 và bẫy runtime đã kiểm chứng trước Chặng 2 (Compute Cutover):
   - Gỡ bỏ hoàn toàn `POST /sepay-payment` ([sepay-public-webhook.controller.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/sepay-public-webhook.controller.ts) / `payment.module.ts`) và sửa `POST /payment/webhook/sepay` ([payment.controller.ts#L88-L95](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment.controller.ts#L88-L95)) để fail-closed `401` khi `SEPAY_WEBHOOK_KEY` rỗng.
   - Sửa lỗi `ThrottlerGuard` tự DoS `429` theo 1 IP loopback ([app.module.ts#L42-L47](file:///data/projects/Ieltswritingaigrader/apps/api/src/app.module.ts#L42-L47), [main.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/main.ts)): cấu hình `trust proxy` / custom tracker đọc `CF-Connecting-IP` (kết hợp Edge Rate Limiting), và gắn `@SkipThrottle()` cho `GET /health` ([app.controller.ts#L41](file:///data/projects/Ieltswritingaigrader/apps/api/src/app.controller.ts#L41)).
   - Sửa `GET /health` trả HTTP **`503`** khi `mongo !== 'connected'` để DO readiness probe không định tuyến traffic vào container mất DB (đối chiếu tương thích với `apps/web/src/app/maintenance-recovery.ts` và `.github/workflows/deploy-api.yml`).
   - Cập nhật [main.ts#L19-L36](file:///data/projects/Ieltswritingaigrader/apps/api/src/main.ts#L19-L36): bind tường minh `'0.0.0.0'` (`await app.listen(port, '0.0.0.0')`) và bật `app.enableShutdownHooks()`; đặt `maxPoolSize: 20` trong [database.module.ts#L25-L28](file:///data/projects/Ieltswritingaigrader/apps/api/src/database/database.module.ts#L25-L28).
   - Bổ sung cờ môi trường `SCHEDULER_ENABLED` (mặc định `true`; đặt `false` trên VPS standby hoặc bản sao phụ) để tránh dual-cron spam email nhắc gia hạn.
   - Xử lý Cold-Start Storm: tách `reconcileTierMismatch()` ra khỏi `SubscriptionService.onModuleInit()` ([subscription.service.ts#L18-L23](file:///data/projects/Ieltswritingaigrader/apps/api/src/subscription/subscription.service.ts#L18-L23) — vốn đã chạy qua cron hằng ngày và có thể gọi qua admin/CLI), bổ sung index `users.clerkId`, và gom/tối ưu bước tạo index khởi động để container boot `<= 5s`.
   - Sửa bug Payment SSE trên frontend ([checkout.tsx#L62-L109](file:///data/projects/Ieltswritingaigrader/apps/web/src/routes/_fullscreen/checkout.tsx#L62-L109)): kiểm tra `if (!res.ok) throw`, tự fallback về `setInterval` polling khi stream đóng sạch (`done: true`) mà đơn chưa kết thúc, dùng `decoder.decode(value, { stream: true })` + buffer dòng qua chunk TCP, xử lý event `timeout`, và hạ timeout SSE phía server xuống `<= 14 phút` (dưới ngưỡng bảo vệ 15 phút của Durable Object).

2. **Cô lập ImageMagick YouPass Crawler ở Pha 1 (Mở khóa an toàn cho `1× basic` Always-On ~$12/tháng):**
   - Không chạy `magick` crawler song song `DEFAULT_CONCURRENCY = 3` (ảnh PNG đầu ra ~101 MB) chung Container DO `1 GiB RAM` với user traffic.
   - Trên Cloudflare production container, vô hiệu hóa crawl online qua env `ENABLE_ONLINE_CRAWL=false` (mặc định tắt, trả `503`/`501` nếu gọi `POST /admin/questions/crawl`), chuyển tác vụ crawl YouPass sang GitHub Actions `workflow_dispatch` hoặc CLI local, và tách target Dockerfile gọn nhẹ cho Cloudflare (`production-cf` không cài `imagemagick*`, giữ target `production` có `imagemagick` cho VPS/CLI nếu cần).
   - Giới hạn concurrency `/grading/from-file` (tối đa 3–4 request đồng thời) và giải phóng tham chiếu `file.buffer` trước khi `await gradeEssay()`.

3. **Một Chủ sở hữu Route Công khai + Service Binding + Môi trường Staging:**
   - Giữ `writebuddy-maintenance` làm Worker **duy nhất** gắn route `api.writebuddy.io.vn/*`, chuyển lưu lượng qua **Service Binding** `env.WRITEBUDDY_API.fetch(request)` khi `API_BACKEND=cloudflare` và `fetch(request)` khi `API_BACKEND=vps` để giữ đường rollback `< 10–30 giây`.
   - Bảo toàn `rawBody` từng byte (không đọc `request.json()`/`text()` ở Worker), giữ nguyên header `Access-Control-Allow-Headers` (`ngrok-skip-browser-warning, X-Maintenance-Bypass`), `Vary: Accept, Origin`, `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`, không ghi đè `X-RateLimit-*`, và **tuyệt đối không** gắn `X-WriteBuddy-Maintenance: 1` cho các lỗi `503` do Container sập/timeout.
   - Do `wrangler versions upload` không hỗ trợ preview cho Container DO, bắt buộc dựng môi trường staging riêng (`api-staging.writebuddy.io.vn` + MongoDB Atlas staging DB) và cấu hình DO `locationHint: 'apac-se'` kèm `placement: { regions: ["APAC"] }`.

4. **Chiến lược Timeout AI Grading (Cutover vs Tối ưu Cloudflare-Native):**
   - Trong đợt Cutover Compute lên `1× basic` Always-On: giữ nguyên Sync HTTP contracts cho `/grading*` để giữ đường rollback 30 giây về VPS, đồng thời đo p95/p99 latency và kiểm tra graceful shutdown/drain trên staging.
   - Tách riêng **Async Job (`202` + Cloudflare Workflows + UI polling)**, **Cloudflare Queues** (auto-email, `TrackingStatsService`, webhook ingestion), **Stateless Payment SSE / Order Expiry** để mở khóa Scale-to-Zero (~$6/tháng) hoặc Horizontal Scaling sang pha tối ưu hậu migrate (**Pha 3** trong `plan.md`) sau khi production chạy ổn định.

5. **Kỷ luật Cutover 2 Chặng (DB trước, Compute sau):**
   - Ghim MongoDB Atlas Singapore (`ap-southeast-1`) ở **MongoDB 7.0** (mặc định **Atlas Flex** ~$8–$30/tháng; `0.0.0.0/0` + 5 lớp kiểm soát bù đắp), restore vào DB `writebuddy` **trống hoàn toàn**, kiểm tra tường minh `MONGODB_DB_NAME === 'writebuddy'` (tránh bẫy fallback im lặng về `ielts_writing_ai_grader` trong [database-config.ts#L5](file:///data/projects/Ieltswritingaigrader/apps/api/src/config/database-config.ts#L5)).
   - **Nghi thức đóng băng ghi Chặng 1 (DB Cutover):** Khóa `POST /payment/orders` từ **T-20m**, xác nhận cấu hình SePay Dashboard đã bật *"Auto retry on server error"* (`non_2xx_status_code`), chờ số đơn `pending` còn hạn về `0`, bật Maintenance `scope: "all"`, chờ KV lan tỏa (~60s) và HTTP đang chạy về `0`, chạy **`docker compose stop api`** trước khi `mongodump`, đối chiếu 100% `countDocuments()` + `listIndexes()`, soak test **24–48 giờ** trên VPS, và đối soát SePay API bảo đảm `0` `transactions` mồ côi thiếu `orderId`.
   - **Chặng 2 (Compute Cutover & CI/CD):** Chuyển `.github/workflows/deploy-api.yml` sang `ubuntu-latest` + `wrangler deploy`, giữ VPS standby (đã tắt cron / `docker compose stop api`) **48–72 giờ** (tối đa 7 ngày) sau cutover rồi mới hủy VPS.

---

## 1. Hidden Failure Modes: NestJS + MongoDB + SSE + `mammoth` + ImageMagick trong Container DO

### 1.1. Concurrency & Toán học OOM: `basic` (0.25 vCPU / 1 GiB) vs `standard-1` (0.5 vCPU / 4 GiB)

Baseline Node 22 + NestJS 11 (26 modules, `mongodb` v7, `openai`, `@clerk/backend`, `@aws-sdk/client-s3`, `@sentry/node`, `mammoth`) chiếm sẵn **~180–260 MiB RSS**. Các tải đồng thời có thể đánh sập `basic` theo 3 vector đã kiểm chứng trong code:

1. **Bẫy OOM hạt nhân — `POST /admin/questions/crawl` (`magick`):**
   - [enrich-with-r2-images.ts#L16](file:///data/projects/Ieltswritingaigrader/apps/api/src/writing-question-crawler/enrich-with-r2-images.ts#L16) đặt `DEFAULT_CONCURRENCY = 3` (chạy 3 worker song song tại `#L68-L69`).
   - Comment thực nghiệm tại [image-watermark-pipeline.ts#L28-L33](file:///data/projects/Ieltswritingaigrader/apps/api/src/writing-question-crawler/image-watermark-pipeline.ts#L28-L33) ghi nhận ảnh thật YouPass kích thước `5864×3909` JPEG (`12.6 MB`) cần **73 giây** chạy `magick` trên VPS và sinh ra **file PNG đầu ra ~101 MB**.
   - [image-watermark-pipeline.ts#L190-L195](file:///data/projects/Ieltswritingaigrader/apps/api/src/writing-question-crawler/image-watermark-pipeline.ts#L190-L195) gọi `magick` không kèm `-limit memory` / `-limit thread` (ImageMagick 7 Q16 cấp ~183–350 MiB pixel cache mỗi process), sau đó `await readFile(outPath)` nạp toàn bộ 101 MB PNG vào RAM Node.js trong khi `original` (`12.6 MB`) vẫn còn trong scope.
   - **Hệ quả:** `3 × (~250–350 MiB magick + ~115 MiB Node Buffer/S3) ≈ 1.0–1.4 GiB` cộng với 250 MiB baseline → **OOM-kill (`SIGKILL` / exit 137) trên `basic` (1 GiB)**, giết chết toàn bộ request chấm bài & SSE của user đang mở; trên `0.25 vCPU`, job 73s sẽ đói CPU (~250–300s) vượt `MAGICK_TIMEOUT_MS = 120_000` (`#L35`).
2. **Upload 10 MB (`multer` memory storage + `mammoth` + base64 OpenAI):**
   - [grading.module.ts#L23](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/grading.module.ts#L23) & [grading.controller.ts#L47-L55](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/grading.controller.ts#L47-L55) giữ toàn bộ file `10 MB` trong RAM (`file.buffer`).
   - [file-extraction.service.ts#L159,#L173](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/file-extraction.service.ts#L159) chuyển sang chuỗi `base64` (~13.3 MiB) rồi OpenAI SDK `JSON.stringify` thêm ~14–27 MiB nữa (**~45–65 MiB/request**), và biến `file` còn nằm trong stack frame của `submitFileGrading` xuyên suốt 30–120s gọi `gradeEssay()` (`grading.controller.ts#L148-L195`).
   - Với `.docx` (`mammoth.extractRawText({ buffer })` tại `#L181`), file ZIP nén 10 MB giải nén XML trong V8 heap phình **5×–15× (50–150 MiB)** — thậm chí một `.docx` nén bất thường <10 MB có thể OOM-kill Container DO đơn instance.
3. **`POST /grading/full-test` song song:** [grading.controller.ts#L220-L223](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/grading.controller.ts#L220-L223) chạy `Promise.all` hai lần `gradeEssay` đồng thời, nhân đôi JSON/Zod/alignment memory và giữ kết nối HTTP mở lâu bằng `max(Task1, Task2)`.

### 1.2. Bẫy `ThrottlerGuard` tự DoS toàn hệ thống (`429`)

- [app.module.ts#L42-L47,#L74-L77](file:///data/projects/Ieltswritingaigrader/apps/api/src/app.module.ts#L42-L47) gắn `ThrottlerGuard` làm `APP_GUARD` toàn cục (`60 req / 60s`).
- [main.ts#L19-L35](file:///data/projects/Ieltswritingaigrader/apps/api/src/main.ts#L19-L35) **không cấu hình `app.set('trust proxy', ...)`** và không override `getTracker()` để đọc `CF-Connecting-IP`.
- Khi Worker DO gọi `container.getTcpPort(9001).fetch(request)`, mọi request từ mọi user đều mang cùng 1 địa chỉ IP cục bộ của bridge/loopback container → toàn bộ user chia chung **1 bucket 60 req/phút** → nhanh chóng trả `429 Too Many Requests`.
- `GET /health` ([app.controller.ts#L41](file:///data/projects/Ieltswritingaigrader/apps/api/src/app.controller.ts#L41)) **không có `@SkipThrottle()`** — chính vòng lặp readiness probe của DO hoặc client `checkMaintenanceRecovery()` cũng ăn vào bucket này.

### 1.3. Container Rollout / Restart / DO Eviction cắt ngang Grading & Payment SSE

1. **Ngân sách thời gian thực của `gradeEssay`:**
   - [grading-openai-runtime.ts#L3-L10](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/grading-openai-runtime.ts#L3-L10) đặt `GRADING_OPENAI_TIMEOUT_MS = 120_000`, `MAX_RETRIES = 1` (SDK retry = tối đa 240s/attempt) và `MAX_ATTEMPTS = 2` trong vòng lặp [grading.service.ts#L123-L181](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/grading.service.ts#L123-L181) → **worst-case wall-clock lên tới 480 giây** mà không gửi byte nào về client.
   - [grading.service.ts#L88](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/grading.service.ts#L88) đã `insertOne` vào `essays` **trước** khi gọi OpenAI, còn `grading_results` chỉ insert ở `#L221`. Process chết giữa chừng để lại bản ghi `essays` mồ côi và `releaseReservedQuota` (`grading.controller.ts#L138`) không chạy.
2. **Bẫy Rollout của Cloudflare Containers + Thiếu `enableShutdownHooks()`:**
   - `rollout_active_grace_period` chỉ bảo vệ container mới kết nối gần đây vào DO, không bảo vệ container Always-On lâu ngày đang giữ request dài; khi chạy `wrangler deploy`, container cũ sẽ nhận `SIGTERM` và bị `SIGKILL`.
   - [main.ts#L19-L36](file:///data/projects/Ieltswritingaigrader/apps/api/src/main.ts#L19-L36) **không gọi `app.enableShutdownHooks()`**, nên `DatabaseModule.onModuleDestroy()` ([database.module.ts#L50-L53](file:///data/projects/Ieltswritingaigrader/apps/api/src/database/database.module.ts#L50-L53)) không chạy khi nhận `SIGTERM`, bỏ sót `client.close()`. Ngoài ra mặc định `maxPoolSize` cao dễ gây rò rỉ connection trên Atlas khi restart loop.
3. **Bẫy Client Payment SSE ([checkout.tsx#L62-L109](file:///data/projects/Ieltswritingaigrader/apps/web/src/routes/_fullscreen/checkout.tsx#L62-L109)):**
   - Không kiểm tra `if (!res.ok) throw ...`: nếu Container trả `503`/`502`, `res.body.getReader()` đọc xong JSON lỗi rồi thoát `while (true)` mà **không rơi vào `catch` để bật polling**.
   - Khi Container rollout/eviction đóng stream SSE gọn (`done: true`), vòng lặp cũng thoát im lặng, không fallback polling → màn hình QR treo dù khách đã chuyển khoản.
   - `decoder.decode(value)` thiếu `{ stream: true }` + line buffering qua chunk TCP; chưa xử lý `event === 'timeout'` ([payment-event.service.ts#L76](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment-event.service.ts#L76)); và timeout server 16 phút (`#L77`) vượt ngưỡng bảo vệ TCP 15 phút của Durable Object.

### 1.4. Binding, Readiness Probe, Cold-Start Storm, Fire-and-Forget & Cron Trùng

1. **Binding `0.0.0.0:9001`:** [main.ts#L34](file:///data/projects/Ieltswritingaigrader/apps/api/src/main.ts#L34) gọi `await app.listen(port)` cần đổi thành `await app.listen(port, '0.0.0.0')`.
2. **Readiness Probe tại [app.controller.ts#L41-L56](file:///data/projects/Ieltswritingaigrader/apps/api/src/app.controller.ts#L41-L56):** `GET /health` luôn trả HTTP `200` (`{ ok: true, mongo: 'disconnected' }`) ngay cả khi MongoDB mất kết nối; phải trả `503` khi mất kết nối DB và kiểm tra `res.status === 200 && json.mongo === 'connected'` ở DO wrapper.
3. **Cold-Start Storm (6–15s+ thay vì 2–5s):**
   - Không chỉ `EnsureIndexesService` (26 `createIndex`, [ensure-indexes.service.ts#L13-L132](file:///data/projects/Ieltswritingaigrader/apps/api/src/database/ensure-indexes.service.ts#L13-L132)) mà còn 5 nơi khác khởi tạo thêm index (`QuotaService`, `GradingEmailService`, `AdminWritingQuestionsService`, `FeedbackService`, `FullTestSessionService`).
   - Nặng nhất: `SubscriptionService.onModuleInit()` ([subscription.service.ts#L18-L23,#L119-L137](file:///data/projects/Ieltswritingaigrader/apps/api/src/subscription/subscription.service.ts#L18-L23)) chạy `reconcileTierMismatch()` quét toàn bộ active subscriptions + truy vấn N+1 `findOne({ clerkId })` trên collection `users` chưa có index `clerkId`.
4. **Fire-and-Forget chết ngang khi ngủ/rollout:** Trên Cloudflare Containers, tác vụ nền trong container **không** reset `setInactivityTimeout`. 5 luồng bị cắt ngang nếu process tắt sau response:
   - `EventEmitter2` `grading.completed` ([grading.service.ts#L247](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/grading.service.ts#L247)) → `TrackingStatsService` (`tracking-stats.service.ts#L26-L49`): `getProgress()` chỉ recompute khi `doc` chưa tồn tại → user cũ bị stale stats đến lần chấm sau.
   - `autoSendSingleReport`/`autoSendFullTestReport` (`grading.controller.ts#L283-L326`, `grading-email.service.ts#L86-L115`): đứt giữa `reserveSendSlot` và `markSendComplete` → mất quota email ngày hoặc gửi trùng sau 10 phút.
   - `sendPaymentReceipt().catch(() => {})` ([payment.service.ts#L148-L153](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment.service.ts#L148-L153)).
   - `POST /admin/questions/crawl` trả `202` (`admin-writing-questions.controller.ts#L108-L131`).
   - `LeaderboardService.refreshCache` ([leaderboard.service.ts#L43](file:///data/projects/Ieltswritingaigrader/apps/api/src/leaderboard/leaderboard.service.ts#L43)).
5. **Cron trùng & lệch múi giờ:** `AppModule` luôn bật `ScheduleModule.forRoot()` (`app.module.ts#L58,#L64`). Nếu bật Cloudflare Cron Trigger hoặc chạy >1 instance / giữ VPS standby cùng trỏ Atlas mà không tắt `@nestjs/schedule`, `handleReminders` (`subscription-lifecycle.scheduler.ts#L30-L53`, gửi Resend tuần tự trước khi ghi `lastReminderSent`) sẽ **gửi trùng email gia hạn**. Ngoài ra `alpine:3.22` (`apps/api/Dockerfile#L38`) không có `tzdata`/`TZ` → `today.setHours(0,0,0,0)` chạy theo UTC (09:00 UTC = 16:00 VN).

---

## 2. Phản biện Cutover 2 Chặng (VPS `mongo:7` → Atlas SG → Cloudflare)

- **Bẫy đóng băng ghi Chặng 1:** KV bảo trì trễ tối đa ~60s (`docs/cloudflare-migration-maintenance-runbook.md`), grading đang chạy ghi thêm 2–8 phút, và `ExpireOrdersScheduler` (`expire-orders.scheduler.ts#L12-L19`) vẫn ghi `orders` mỗi phút dù Caddy chặn traffic ngoài. Vì VPS `mongo:7` standalone (`deploy/vps-docker-compose.yml#L19-L29`) không có `--oplog`, **bắt buộc chờ active HTTP = 0 rồi `docker compose stop api` TRƯỚC khi `mongodump`**.
- **Index, Version & DB Name:** Restore vào DB Atlas **trống hoàn toàn** trước khi boot API (tránh `IndexOptionsConflict`). Ghim Atlas ở **MongoDB 7.0** (tránh mặc định 8.0 gây lỗi nếu phải reverse-restore về VPS `mongo:7`). `database-config.ts#L5` fallback về `ielts_writing_ai_grader` (trong khi prod là `writebuddy` và `database.module.ts#L38-L39` bỏ qua tên DB trong URI) → thiếu `MONGODB_DB_NAME=writebuddy` sẽ boot `/health` thành công trên DB rỗng!
- **Bẫy Webhook SePay & Clerk khi bảo trì (Rủi ro mất tiền âm thầm):**
  - Cả `deploy/maintenance/src/worker.js#L121-L150` lẫn `Caddyfile.maintenance.example#L68-L94` đều trả `503` cho `/payment/webhook/sepay` và `/clerk-webhook` khi bật `scope: "all"`. Không được bypass webhook trong Chặng 1 (sẽ lọt ghi sau dump).
  - **Race condition mất tiền:** Order TTL chỉ 15 phút ([payment.service.ts#L45](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment.service.ts#L45)), `scope: "login"` ở T-15m không chặn user đã đăng nhập tạo order mới. SePay chỉ retry `503` (Fibonacci 8 lần / ~33 phút) **khi** *"Auto retry on server error"* đang BẬT (và không retry 4xx). Nếu đơn hết 15 phút trong lúc bảo trì, `ExpireOrdersScheduler` đánh dấu đơn thành `expired`; khi SePay retry đến `handleWebhook()` (`payment.service.ts#L111-L135`), hàm vẫn insert `transactions` mồ côi nhưng `findOneAndUpdate({ status: 'pending' })` trả `null` và **trả HTTP `200 { success: true }`** → khách mất tiền, không kích hoạt Pro, không cảnh báo.
  - **Khắc phục:** Khóa `POST /payment/orders` từ **T-20m**, chỉ bắt đầu T-0 khi số `pending` orders còn hạn `= 0`. Sau mở lại, đối soát SePay API + query `transactions` thiếu `orderId`. Clerk/Svix retry ~27.5 giờ nên an toàn với `503`.
- **DNS/SSL & Rollback Split-Brain:** Hạ TTL DNS xuống 60s ở T-24h; xác nhận Universal SSL Edge Cert `Active` trước khi chuyển sang Cloudflare; giữ `writebuddy-maintenance` làm 1 Gateway route duy nhất. **Rollback Chặng 1** không thể trỏ ngược về VPS `mongo:7` sau khi có giao dịch mới trên Atlas (split-brain) → phải test kỹ qua Ops Bypass trước Go-Live. **Rollback Chặng 2** an toàn 0% mất dữ liệu (cùng Atlas) với điều kiện bắt buộc tắt `@nestjs/schedule` trên VPS standby.

---

## 3. Thực tế Cloudflare Containers (GA 2026) & Ranh giới Hybrid

- **APAC Placement & RTT:** `regions: ["APAC"]` trải từ Tokyo đến Sydney/Mumbai và DO không đảm bảo cùng DC vật lý với Container; nếu Container rơi vào Tokyo/Sydney gọi Atlas Singapore (`ap-southeast-1`), mỗi query tăng 70–120 ms → bắt buộc kèm DO `locationHint: 'apac-se'` và đo RTT thực tế trên staging.
- **Egress Container → R2:** Vẫn tính vào định mức Network Egress Container (500 GB/tháng miễn phí vùng VN/SG, vượt `$0.04/GB`) — upload hàng trăm PNG 101 MB khi crawl YouPass sẽ đốt quota nhanh.
- **Observability & Preview:** Workers Logs lưu 7 ngày và có biểu phí từ 01/12/2026; Container OOM (`SIGKILL`) làm mất buffer stdout và event `@sentry/node`. `wrangler versions upload` không hỗ trợ rollout container / Version URL cho DO và single DO không có canary % traffic → bắt buộc dựng staging riêng (`api-staging.writebuddy.io.vn` + Atlas staging).

---

## 4. P0 Blockers Bắt buộc Trước Cutover

1. **P0-1 — SePay Auth lỗ hổng kép:** `POST /sepay-payment` (`sepay-public-webhook.controller.ts#L6-L20`, mount tại `payment.module.ts#L19`) không xác thực; `POST /payment/webhook/sepay` (`payment.controller.ts#L38,#L88-L95`, `payment-config.ts#L8`) mặc định `webhookKey = ''` → fail-open chấp nhận `Authorization: Apikey ` rỗng nếu quên secret.
2. **P0-2 — `rawBody` cho `POST /clerk-webhook`:** (`clerk-webhook.controller.ts#L22-L33`, `main.ts#L19`) Gateway Worker tuyệt đối không đọc `request.json()`/`text()`, phải forward nguyên byte stream + headers `svix-*`.
3. **P0-3 — Hợp đồng `X-WriteBuddy-Maintenance: 1` & CORS:** `apps/web` gửi `ngrok-skip-browser-warning: 1` trên mọi call kể cả `/health` (`api-client.ts#L15-L17`, `maintenance-recovery.ts#L101`) gây preflight `OPTIONS`. Gateway Worker phải giữ đủ `Vary: Accept, Origin`, `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`, `Access-Control-Allow-Headers` gồm `ngrok-skip-browser-warning, X-Maintenance-Bypass`; không ghi đè `X-RateLimit-*` (`main.ts#L29`); và không gắn `X-WriteBuddy-Maintenance: 1` cho `503` do Container sập.
4. **P0-4 — Self-Hosted Runner CI/CD:** 3 job `.github/workflows/deploy-api.yml#L35,#L118,#L285` chạy `[self-hosted, Linux, X64]` (khác `vps-maintenance.yml` dùng `ubuntu-latest`). Phải xác minh vị trí runner và chuyển workflow deploy Cloudflare sang `ubuntu-latest`, giữ nguyên guard `MONGODB_DB_NAME === PRODUCTION_MONGODB_DB_NAME`.
5. **P0-5 — Runtime & Client Hardening:** Fix `ThrottlerGuard` single-IP collapse + `@SkipThrottle()` trên `/health`, fix bug treo SSE trên `checkout.tsx`, thêm `app.enableShutdownHooks()` + bind `'0.0.0.0'`, và `/health` trả `503` khi `mongo !== 'connected'`.

---

## 5. Top 5 Engineering Guardrails & Go/No-Go Hard Gates cho `plan.md`

1. **Gate 1 — Payment & Webhook Hardening:** `POST /sepay-payment` trả `404`; `/payment/webhook/sepay` fail-closed `401` khi thiếu key; test ngắt Container giữa phiên checkout SSE xác nhận `checkout.tsx` tự fallback polling `<= 5s`; trước T-0 Chặng 1 khóa `POST /payment/orders` từ T-20m và xác nhận `pending` orders còn hạn `= 0`.
2. **Gate 2 — Container Runtime & Cold-Start:** Bind `0.0.0.0:9001`, bật `enableShutdownHooks()`, `maxPoolSize: 20`, `/health` có `@SkipThrottle()` và trả HTTP `503` khi `mongo !== 'connected'`, thêm index `users.clerkId`, tách `reconcileTierMismatch()` khỏi `onModuleInit()`, tắt `@nestjs/schedule` qua `SCHEDULER_ENABLED=false` trên bản trùng. **Pass:** Cold-start staging → `/health 200 connected` `<= 5s` (p95); 100 req từ 2 IP khác nhau không `429` chéo; ngắt DB giả lập → `/health` trả `503`.
3. **Gate 3 — Workload & Memory Isolation:** Vô hiệu hóa online `magick` crawler trên production container (`ENABLE_ONLINE_CRAWL=false`) + dùng Dockerfile target `production-cf`; giới hạn concurrency `/grading/from-file`; xác minh grading >100s trên staging. **Pass:** Soak test staging (5 upload 10 MB + 2 `full-test` + 1 SSE 14p): peak RAM `< 75%` định mức `basic`, `0` OOM-kill (exit 137), `0` lỗi timeout/reset.
4. **Gate 4 — 2-Stage DB Integrity & Latency:** Atlas SG ghim MongoDB 7.0 + TLS + SCRAM `>= 32` ký tự + Least Privilege + Alerting; Chặng 1 bắt buộc `docker compose stop api` trước `mongodump` và restore vào DB trống. **Pass:** `countDocuments()` & `listIndexes()` khớp 100% mọi collection; `MONGODB_DB_NAME === 'writebuddy'`; staging DO `apac-se` đạt RTT VN→API→Atlas p95 `< 250 ms`; hậu cutover có `0` `transactions` thiếu `orderId`.
5. **Gate 5 — Edge Contract & Clean Decommission:** `writebuddy-maintenance` sở hữu duy nhất route `api.writebuddy.io.vn/*` qua Service Binding; test e2e `/clerk-webhook` với chữ ký Svix thật (`200` đúng / `401` sai); test preflight `OPTIONS` + `GET /health` kèm `ngrok-skip-browser-warning` đủ CORS & maintenance headers; 1 lượt deploy sạch qua GitHub Actions `ubuntu-latest`; giữ VPS standby (`SCHEDULER_ENABLED=false` / stopped) soak **48–72 giờ** không sự cố trước khi hủy VPS.
