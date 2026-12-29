# Phản biện Độc lập (Red-Team) & Phán quyết Điều phối — Rewrite `apps/api` sang Hono v4 + Native Cloudflare Workers

- **Ngày lập:** 2026-12-19
- **Tác giả phản biện:** `Kongming (WriteBuddy)` (Senior Strategist & Escalation Counsel, read-only)
- **Trọng tài điều phối:** `WriteBuddy Chief (Chief of Staff)` — thống nhất giữa [hono-architecture-decision.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-architecture-decision.md) và phản biện của Kongming để `Planner (WriteBuddy)` lập kế hoạch không mâu thuẫn.

---

## 0. Phán quyết Trọng tài Bắt buộc cho `Planner (WriteBuddy)` (5 Binding Rulings)

Khi lập `plan.md` và các file `phase-*.md`, `Planner` phải ưu tiên tuyệt đối 5 phán quyết hợp nhất sau đây nếu có khác biệt giữa các báo cáo:

1. **Tiên quyết Stage-0A DB Cutover (VPS `mongo:7` → Atlas SG 7.0) TRƯỚC Strangler Fig:**
   - MongoDB production hiện đang chạy cục bộ trên VPS ([deploy/vps-docker-compose.yml](file:///data/projects/Ieltswritingaigrader/deploy/vps-docker-compose.yml)). Không thể chạy Strangler Fig khi DB còn nằm sau container nội bộ `mongodb:27017` trên VPS.
   - Phase 00 **bắt buộc** migrate DB lên **MongoDB Atlas Singapore (`ap-southeast-1`, ghim MongoDB 7.0, mặc định Atlas Flex, `0.0.0.0/0` + 5 lớp kiểm soát bù đắp)** theo nghi thức T-20m khóa `POST /payment/orders` + `docker compose stop api` trước `mongodump` + soak test 24–48h trên VPS, **đồng thời** chặn/gỡ lỗ hổng P0 `POST /sepay-payment` (`410`/`404`) tại Edge trước Wave 1 và fail-closed `SEPAY_WEBHOOK_KEY`.
   - Việc tách `packages/domain` và chạy **Gate 0 POC** trên Staging Atlas có thể tiến hành song song trong lúc chuẩn bị Stage-0A.

2. **Siết cứng `MongoPoolDO` & Khóa cổng Gate 0 POC (NO-GO blocker trước Wave 1):**
   - Dùng **4 DO Shards** (`mongo-pool-0..3`, **`locationHint: 'apac'`** — *không* dùng `'apac-se'`).
   - Cấu hình **`maxPoolSize: 4`** *(không phải 12)* → tối đa 16 connections từ toàn bộ Hono Worker, **`maxIdleTimeMS: 30_000`**, recreate client khi socket đứt, externalize optional native deps của `mongodb@7` (`snappy`, `zstd`, `kerberos`, `gcp-metadata`), sẵn fallback seedlist `mongodb://` nếu `resolveSrv` lỗi.
   - **Hợp đồng Workers RPC:** dùng **`EJSON`** cho `ObjectId` / `Date` / pipelines **VÀ** trả về **typed `{ ok: false, duplicateKey: true }`** vì Workers RPC Structured Clone làm mất `err.code === 11000` (mà `quota.service.ts:51,111`, `payment.service.ts:120`, `grading-email.service.ts:167,216` đang phụ thuộc).
   - **Loại bỏ vector OOM 128 MB ngay bên trong Mongo DO:** viết lại mảng `higherCount` (+`$lookup`) ở `leaderboard.service.ts:126,155-215` sang `$count`; loại bỏ `.toArray()` không giới hạn tại `tracking-stats.service.ts:52-67` & `subscription.service.ts:120-137`; giới hạn phân trang/projection tại `admin-users.service.ts:224-246`; tách `EnsureIndexesService` & `SubscriptionService.onModuleInit` khỏi boot vào CI script `pnpm db:ensure-indexes`.
   - **Gate 0 (Phase-0 POC trên `workerd` thật + Staging Atlas SG):** bundle `< 20 MiB`, startup `< 500 ms`, warm DO `p95 < 80 ms`, idle 15 phút + drop reconnect `100%`, EJSON + `ObjectId`/`Date`/`11000` round-trip pass, 20 concurrent req `0` OOM & DO GB-s `< 20%` free tier, và verify OpenAI Files API / URL tương thích `OPENAI_BASE_URL` & `OPENAI_VISION_BASE_URL`. **Nếu FAIL → dừng DB-1 ngay ngày thứ 2 và chuyển sang DB-2 (D1 + Drizzle).**

3. **Upload File & Xử lý Ảnh Zero-OOM (Trần 128 MB RAM):**
   - **Chốt Direct-to-R2 Presigned PUT (`Option 4B`) cho Wave 4 `/grading/from-file`** (`POST /uploads/presign` ký bằng `aws4fetch` ~5 KB, TTL 5 phút, max 10 MB, R2 Lifecycle 24h) — vì `c.req.formData()` vẫn buffer 10 MB vào RAM Worker, và Wave 4 đằng nào cũng cập nhật `apps/web/src/app/api-client.ts` & `packages/contracts` cho Workflows `202` polling.
   - **`.docx` extraction:** Cấm tuyệt đối `unzipSync`; dùng streaming **`fflate.Unzip`** chỉ lọc entry `word/document.xml`, giới hạn số entries, **đếm byte thực sau giải nén ngay trong callback** (không tin header ZIP), abort ngay nếu **`> 2 MB` uncompressed** (chống ZIP-bomb) và cắt về `MAX_EXTRACTED_CONTENT_CHARS = 8000`.
   - **Task 1 visual identity (`question-visual-content-identity.ts`):** Thêm nhánh **hash-only streaming** cho `gradeEssay` (không tải 5 MB tạo `dataUrl` base64 khi chỉ cần `questionSourceHash`).
   - **Admin `remove-watermark` (GPT Image 2, 180s):** Chạy trong Cloudflare Workflow (`retries: { limit: 0 }` chống double-bill), giới hạn ảnh **`<= 8 MB`** từ `R2_BUCKET.get()`, bỏ tham chiếu buffer sớm, giải mã `b64_json` theo chunk sang `Uint8Array` → `R2_BUCKET.put()`.

4. **Workflows, Payment State Machine, Queues & Đủ 4 Cron UTC:**
   - **Grading Workflows (Wave 4):** Chỉ truyền ID nhẹ (`jobId`, `r2Key`, `essayId`) giữa các step (`< 1 MiB`/step). Reserve quota + upsert `grading_jobs/{jobId}` (unique `{ userId, idempotencyKey }`) **nguyên tử TRƯỚC** khi gọi `GRADING_WORKFLOW.create({ id: jobId })`. Đặt OpenAI SDK **`maxRetries: 0`** bên trong Workflow step (triệt tiêu bão `20×` gọi `gpt-6-luna`; để Workflow quản lý retry tối đa 2 lần), upsert `essays` theo `jobId` (không tạo doc mồ côi `overallBand: 0`), bảo vệ `releaseSlots(..., reservedDateKey)` bằng cờ `quotaReleased`. Deploy `apps/web` `submitAndPollJob()` hỗ trợ cả `200` (VPS) lẫn `202` (Hono) **trước** khi bật KV Wave 4.
   - **Payment & Queue Idempotency (Wave 3):** Vá bug mất tiền âm thầm tại `payment.service.ts:111-141` bằng state machine **`received → activated`** trên collection `transactions` (retry theo `sepayId` sẽ tiếp tục kích hoạt nếu trạng thái vẫn là `received`). Trên Queues: truyền **Resend `Idempotency-Key`** và **rethrow lỗi transient** trong `grading-email.service.ts` (không nuốt lỗi bằng `catch`) để Queue retry + DLQ hoạt động; bỏ `recomputeInFlight` Map trong `tracking-stats.service.ts` và dedupe `userId` theo batch.
   - **Payment Realtime (`checkout.tsx`):** `PaymentSessionDO` khóa bằng **`idFromName(orderId)`**, SSE + `setAlarm(16m)` + vá đủ 3 bug ở `checkout.tsx` (`!res.ok`, premature `done` → fallback polling, `{ stream: true }` + line buffer) **TRƯỚC** Wave 3.
   - **Toàn bộ 4 Cron Triggers theo UTC tường minh (Wave 3):** Sau khi xác nhận `TZ` VPS ở Pre-flight, ánh xạ **đủ cả 3 cron ngày** sang giờ Việt Nam (`UTC+7`): `expireOrders` = **`* * * * *`**; `handleExpiry` (00:05 VN) = **`5 17 * * *` UTC**; `handleReconcile` (00:30 VN) = **`30 17 * * *` UTC**; `handleReminders` (09:00 VN) = **`0 2 * * *` UTC** + helper `startOfVietnamDayUtc(now)` + collection `cron_locks` + đặt `DISABLE_SCHEDULERS=true` trên VPS **TRƯỚC** khi bật CF Cron Triggers.

5. **Strangler Fig Edge Router (`writebuddy-maintenance`) — `(method, specificity)` Matcher & Unified CORS/Rate-Limit:**
   - **Cấm dùng `startsWith()` thô** trong `ROUTE_MIGRATION_MAP` → bắt buộc dùng **`(method, exact/pattern specificity)` route matcher** để chặn xung đột (`/submissions/:id/share` vs `/submissions/:id`, `/admin/questions/crawl` & `/crawl-status` vs `/admin/questions/:id`, `/grading/*`).
   - Chặn `POST /sepay-payment` (`404`/`410`) tại Edge **trước Wave 1** (và gỡ controller trên NestJS ở Phase 00).
   - Gom rate-limit IP thô về Cloudflare **`[[ratelimits]]`** ở Gateway (tránh 2× throttle với `ThrottlerGuard` VPS); hợp nhất CORS (`credentials: true`, explicit `CORS_ORIGIN`) và đủ **5 exposed headers** (`X-RateLimit-Remaining`, `X-RateLimit-Reset`, `X-RateLimit-Limit`, `X-WriteBuddy-Maintenance`, `Retry-After`) + `allowHeaders` (`Authorization`, `Content-Type`, `ngrok-skip-browser-warning`, `X-Maintenance-Bypass`, `Idempotency-Key`); bảo toàn `rawBody` byte-for-byte.
   - Kiểm thử bằng **`@cloudflare/vitest-plugin`** (tên mới 2026 thay `@cloudflare/vitest-pool-workers`) trên `workerd` thật; CI/CD chuyển sang `ubuntu-latest` + `wrangler deploy` + `pnpm db:ensure-indexes` trước khi giải thể VPS.

---

## 1. Kiểm chứng `mongodb` v7 trong Durable Object (`workerd` 2026)

- **Bundle, SRV & TCP idle:** `mongodb@7` kéo optional deps (`snappy`/`zstd`/`kerberos`/`gcp-metadata`) dễ vỡ bundle nếu không externalize; `mongodb+srv://` phụ thuộc `node:dns.resolveSrv` → sẵn fallback seedlist `mongodb://`. Atlas NAT cắt TCP idle gây stale pool; ngược lại heartbeat mặc định giữ DO thức đốt **400k GB-s** → đặt `maxPoolSize: 3–5` (`4`), `maxIdleTimeMS: 30_000`, recreate client khi lỗi.
- **RPC gãy `ObjectId` & `err.code=11000`:** Structured Clone làm mất prototype `ObjectId` (`submission-query-helpers.ts:89`, `admin-users.service.ts:152`) và **strip `err.code === 11000`** — phá logic duplicate-key tại `quota.service.ts:51,111`, `payment.service.ts:120`, `grading-email.service.ts:167,216` → dùng EJSON + trả `{ duplicateKey: true }` tường minh.
- **OOM 128 MB ngay trong Mongo DO** (1 shard chung 128 MB cho driver + BSON + 2× RPC):
  - `leaderboard.service.ts:126,155-215`: trả toàn bộ mảng `higherCount` (+ `$lookup` `:165-175`) chỉ để đọc `.length` → đổi sang `$count`.
  - `tracking-stats.service.ts:52-67` & `subscription.service.ts:120-137`: gọi `.toArray()` không giới hạn (+ N+1 `findOne`).
  - `admin-users.service.ts:224-246`: `$sort/$group/$facet` toàn collection `grading_results`.
- **Boot hooks:** Tách `ensure-indexes.service.ts:11-137` & `subscription.service.ts:18-23` ra CI migration script (cấm chạy lúc DO boot).

---

## 2. Vector OOM 128 MB RAM

- **`remove-watermark-via-gpt-image-2.ts`:** `image-watermark-pipeline.ts:28-33,172` ghi nhận ảnh YouPass tới **12.6 MB** và `downloadImage` không có trần kích thước. `admin-writing-questions.service.ts:408-410` + `remove-watermark-via-gpt-image-2.ts:116-133` chồng đồng thời `original` + `toFile` + JSON `b64_json` + `Buffer.from` → **50–80+ MB/req**. Khắc phục: chạy Workflow (né timeout 180s `:4`), cap `<= 8 MB` từ `R2_BUCKET.get()`, thả ref sớm, decode chunked.
- **`fflate` DOCX ZIP-bomb (`file-extraction.service.ts:181`):** `grading.controller.ts:47` chỉ chặn 10 MB nén (có thể bung `> 1 GB` XML). Cấm `unzipSync`; dùng streaming `fflate.Unzip` lọc `word/document.xml`, cap số entries + **đếm byte thực trong callback** (không tin ZIP header), abort nếu `> 2 MB` uncompressed (`MAX_EXTRACTED_CONTENT_CHARS = 8000` `:26`).
- **`POST /grading/from-file` & Task 1:** `file-extraction.service.ts:159,173` base64 3–4× RAM; `c.req.formData()` vẫn nạp 10 MB vào RAM. `question-visual-content-identity.ts:7,74,112` tải `<= 5 MB` tạo `dataUrl` dù `grading.service.ts:61-66` chỉ cần `questionSourceHash` → dùng **Direct-to-R2 Presigned PUT**, Workflow stream R2 → OpenAI Files API/URL (test tương thích `OPENAI_BASE_URL` `grading-openai-runtime.ts:89`), và tách nhánh hash-only streaming cho `gradeEssay`.

---

## 3. Split-Brain & Routing (Strangler Fig)

- **Wave 3 Atomic + P0 trước Wave 1:** `payment-event.service.ts:13-30` giữ SSE `listeners` trong RAM VPS → tách webhook khỏi SSE sẽ treo màn hình checkout 16 phút. Cắt **atomic** `/payment/*` + `/payment/webhook/sepay` + 4 crons; vá `checkout.tsx` trước Wave 3. **P0:** chặn `404`/`410` `POST /sepay-payment` (`sepay-public-webhook.controller.ts:6-19`, 0 auth) tại `worker.js` **trước Wave 1**.
- **Rate-Limit & Dual-Cron:** `ThrottlerGuard` (`app.module.ts:42-47,74-77`) chạy song song Edge `[[ratelimits]]` gây 2× limit nếu không gom ở Gateway (`QuotaService` `quota.service.ts:31,42-49` dùng chung Atlas UTC nên nhất quán). `ScheduleModule` (`app.module.ts:58`) chạy trùng CF Cron sẽ **gửi đôi email** (TOCTOU `subscription-lifecycle.scheduler.ts:47-53`) → bật `DISABLE_SCHEDULERS=true` trên VPS + `cron_locks`.
- **Chồng lấn `ROUTE_MIGRATION_MAP` & `OPTIONS`:** Cấm `startsWith` vì đè `/submissions/:id` (`submissions.controller.ts:30`) vs `/submissions/:id/share` (`shared-submissions.controller.ts:34`); `/admin/questions/:id` (`admin-writing-questions.controller.ts:143`) vs `POST /admin/questions/crawl` (`:107`) & `/crawl-status` (`:134`); `/grading/*` (`grading.controller.ts:114-328`). `worker.js:129,137-142` passthrough `OPTIONS` → dùng matcher `(method, specificity)` + gom CORS & đủ 5 exposed headers (`main.ts:29` hiện thiếu 3) ở Gateway.

---

## 4. Idempotency & Timezone (Workflows / Queues / Crons)

- **Workflows:** Truyền `jobId`/`r2Key`/`essayId` (`< 1 MiB`/step). `grading.service.ts:88` insert `essays` trước OpenAI tạo doc mồ côi (`submission-query-helpers.ts:47-55` → `overallBand: 0`). SDK `MAX_RETRIES=1` × `MAX_ATTEMPTS=2` (`grading-openai-runtime.ts:9-10`) × Workflow 5× = **20 gọi `gpt-6-luna`** → reserve quota + tạo `grading_jobs/{jobId}` atomic **trước** Workflow; SDK `maxRetries: 0`; upsert theo `jobId`; release quota (`grading.controller.ts:201,225-231`) qua cờ `quotaReleased`.
- **Queues:**
  - **Bug mất tiền `payment.service.ts:111-141`:** insert `transactions` (`sepayId` `:111`) rồi crash trước `:128`/`:141` → retry dính `11000` (`:120`) trả `{ success: true }`, **mất kích hoạt Pro** → state machine `received → activated`.
  - **`grading-email.service.ts:15,104-115,133-136`:** crash sau Resend khiến `pending` stale 10 phút → gửi trùng; `catch` nuốt lỗi vô hiệu DLQ → truyền Resend `Idempotency-Key` và rethrow lỗi transient.
  - **`tracking-stats.service.ts:18-49`:** bỏ `recomputeInFlight`, dedupe `userId` theo batch.
- **UTC sót 2 cron ngày:** `subscription-lifecycle.scheduler.ts:34-35` dùng `today.setHours(0,0,0,0)` lệch 7 giờ trên UTC; các báo cáo nền chỉ đổi `0 9 * * *` → `0 2 * * *` mà sót `:19` (`5 0 * * *`) & `:63` (`30 0 * * *`) → đổi đủ **`5 17 * * *`, `30 17 * * *`, `0 2 * * *`** + `startOfVietnamDayUtc(now)`.

---

## 5. Top 5 Engineering Guardrails & Go/No-Go Hard Gates (`plan.md`)

1. **Gate 0 — Phase-0 POC (Staging, trước Wave 1):** `mongodb@7` `< 20 MiB`, boot `< 500 ms`, warm DO `p95 < 80 ms`; idle 15 phút + drop reconnect `100%`; RPC giữ `ObjectId`/`Date`/`11000`; 20 req đồng thời `0` OOM & DO GB-s `< 20%` free; verify OpenAI Files/URL với `OPENAI_BASE_URL`/`OPENAI_VISION_BASE_URL`. *Fail → dừng DB-1 ngay ngày 2, pivot DB-2.*
2. **Gate 1 — 128 MB RAM:** Bỏ `.toArray()` unbounded & mảng `higherCount`; `fflate.Unzip` streaming `<= 2 MB` + ZIP-bomb test; Direct-to-R2 Presigned PUT & `remove-watermark` Workflow `<= 8 MB`.
3. **Gate 2 — Atomic & P0:** Chặn `/sepay-payment` ở Edge trước Wave 1; matcher `(method, specificity)` + CORS 5 exposed headers; vá `checkout.tsx` & `DISABLE_SCHEDULERS=true` trước Wave 3; cắt atomic Payment + Webhook + 4 Crons (đủ UTC).
4. **Gate 3 — Idempotency:** State machine `sepayId` (`received → activated`); `grading_jobs/{jobId}` + `maxRetries: 0` + `quotaReleased`; Resend `Idempotency-Key` + DLQ.
5. **Gate 4 — Ops & Parity:** Tách `EnsureIndexesService` / `onModuleInit` sang CI `pnpm db:ensure-indexes`; `@cloudflare/vitest-plugin` contract tests `100%`; KV rollback `< 10s`/Wave; CI/CD `ubuntu-latest`.
