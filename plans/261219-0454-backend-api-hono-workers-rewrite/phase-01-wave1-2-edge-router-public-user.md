---
title: "Phase 01: Edge Strangler Router (deploy/maintenance), Wave 1 (Public/Read) & Wave 2 (User CRUD & Auth)"
phase: 1
status: pending
effort: 6-8d
depends_on: [phase-00-db-cutover-domain-and-poc]
gates: [Gate 1 (Mongo DO $count & bounded tracking), Gate 2 (Edge P0, Matcher, CORS 5 headers), Gate 4 (Vitest + Rollback <10s)]
created: 2026-12-19
---

# Phase 01: Nâng cấp Edge Strangler Router (`deploy/maintenance`), Wave 1 (Public/Read) & Wave 2 (User CRUD & Auth)

- **Mục tiêu:**
  1. Biến `deploy/maintenance` thành **Edge Strangler Router** an toàn cho `api.writebuddy.io.vn/*` với **`(method, specificity)` route matcher** (cấm `startsWith()` thô), chặn cứng `POST /sepay-payment` (`410`) tại Edge **trước Wave 1**, hợp nhất **CORS (đủ 5 exposed headers)** và **`[[ratelimits]]`** tại Gateway, bảo toàn nguyên vẹn `rawBody` qua Service Binding `HONO_API`.
  2. Triển khai & cắt **Wave 1 (Public/Read — 5 controllers, ~2.716 LOC)** gồm viết lại `higherCount` (+`$lookup`) ở `/leaderboard` sang **`$count`** + `LEADERBOARD_KV` cache.
  3. Triển khai & cắt **Wave 2 (User CRUD & Auth — Clerk JWT + 8 controllers, ~2.537 LOC)** gồm bỏ `.toArray()` không giới hạn ở `/tracking` và dùng typed `{ ok: false, duplicateKey: true }` RPC ở `/quota`.
  4. Xác minh toàn diện bằng **`@cloudflare/vitest-plugin`** trên `workerd` thật và diễn tập **KV rollback `< 10 giây`** cho từng wave.
- **Thời lượng dự kiến:** 6–8 ngày *(2 track dev chạy song song sau khi Gate 0 PASS)*.
- **Phụ thuộc:** [phase-00-db-cutover-domain-and-poc.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-00-db-cutover-domain-and-poc.md) (**Gate 0 POC PASS** + **Stage-0A DB Cutover** đã soak xanh 24–48h).

---

## 1. Phân quyền Sở hữu File Độc quyền (2 Track Song Song, `< 200 LOC`/File Mới)

| Track | Vai trò | Danh sách file ĐỘC QUYỀN | Ràng buộc biên giới |
| :--- | :--- | :--- | :--- |
| **P1-Track-A** *(`deploy/maintenance` Edge Strangler Router)* | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `deploy/maintenance/src/route-matcher.js` *(~125 LOC)*<br>• **TẠO:** `deploy/maintenance/src/edge-rate-limit.js` *(~75 LOC)*<br>• **TẠO:** `deploy/maintenance/tests/route-matcher.test.mjs` *(~165 LOC)*<br>• **SỬA:** `deploy/maintenance/src/config.js`, `deploy/maintenance/src/http-headers.js`, `deploy/maintenance/src/worker.js`, `deploy/maintenance/wrangler.toml`, `deploy/maintenance/tests/worker.test.mjs` | Nằm ngoài `pnpm-workspace.yaml`. Cấm sửa `apps/*`, `packages/*`. |
| **P1-Track-B** *(Wave 1 Public + Wave 2 User trên `apps/api-worker`)* | `Fullstack Dev (WriteBuddy)` | • **TẠO (Middleware):** `apps/api-worker/src/middleware/{error-handler,clerk-auth,optional-auth,cors-headers}.ts` *(mỗi file `< 130 LOC`)*<br>• **TẠO (Wave 1 Routes & Services):** `apps/api-worker/src/routes/public/{health-version,writing-questions,leaderboard,vocabulary,email-leads}.ts` + `src/services/{leaderboard-rank,leaderboard-cache,writing-question-service,vocabulary-service}.ts` *(mỗi file `< 190 LOC`)*<br>• **TẠO (Wave 2 Routes & Services):** `apps/api-worker/src/routes/user/{user-settings,onboarding,submissions,shared-submissions,feedback,tracking,telemetry,quota}.ts` + `src/services/{submission-queries,tracking-stats,quota-service}.ts` *(mỗi file `< 190 LOC`)*<br>• **TẠO (Tests):** `apps/api-worker/test/{wave1-public,wave2-user,quota-duplicate-key}.test.ts` *(mỗi file `< 190 LOC`)*<br>• **SỬA:** `apps/api-worker/src/index.ts`, `apps/api-worker/wrangler.toml` *(thêm `LEADERBOARD_KV`)* | Mọi file mới `< 200 LOC`. Cấm sửa `deploy/*`, `apps/api/*`, `apps/web/*`. |
| **QA & Review** | `Tester` & `Code Reviewer` | `plans/261219-0454-backend-api-hono-workers-rewrite/reports/qa-phase-01.md` & `review-phase-01.md` | **Read-only** với mã nguồn. |

---

## 2. Bước 1.1 — P1-Track-A: Nâng cấp `deploy/maintenance` thành Edge Strangler Router (Binding Ruling #5)

### 2.1. `(method, specificity)` Route Matcher (`deploy/maintenance/src/route-matcher.js`, ~125 LOC)
- **Cấm tuyệt đối dùng `pathname.startsWith(prefix)` thô** để định tuyến `ROUTE_MIGRATION_MAP`.
- Schema JSON trong KV `MAINTENANCE_KV` key `ROUTE_MIGRATION_MAP`:
  ```json
  {
    "version": 1,
    "defaultTarget": "vps",
    "routes": [
      { "method": "POST", "pattern": "/sepay-payment", "target": "block_410" },
      { "method": "GET", "pattern": "/health", "target": "hono" },
      { "method": "GET", "pattern": "/submissions/:id/share", "target": "hono" },
      { "method": "GET", "pattern": "/submissions/:id", "target": "vps" }
    ]
  }
  ```
- **Thuật toán chấm điểm specificity quyết định (deterministic):**
  1. Chuẩn hóa đường dẫn (`normalizePath`), tách thành các segment.
  2. Chặn cứng **`POST /sepay-payment` → `410 Gone`** (hoặc rule `block_410`) **TRƯỚC** khi đọc KV migration map — đảm bảo ngay cả khi KV rỗng/lỗi thì lỗ hổng P0 vẫn bị chặn tại Edge **trước Wave 1**.
  3. Lọc các rule khớp `method` (`'*'` hoặc exact HTTP method).
  4. Tính điểm specificity cho mỗi rule khớp:
     - Exact method (`GET`, `POST`, ...): `+1000` (so với `'*'`: `+0`).
     - Mỗi segment tĩnh (literal, vd `share`, `crawl`, `crawl-status`): `+100`.
     - Mỗi segment tham số (`:id`): `+10`.
     - Wildcard cuối (`/*`): `+1`.
  5. Chọn rule có điểm cao nhất → giải quyết dứt điểm toàn bộ cặp xung đột:
     - `POST /submissions/:id/share` (`1310`) **thắng** `GET /submissions/:id` / `* /submissions/*`.
     - `POST /admin/questions/crawl` (`1300`) & `GET /admin/questions/crawl-status` (`1300`) **thắng** `GET /admin/questions/:id` (`1210`).
     - `POST /grading/from-file` (`1200`) & `GET /grading/jobs/:id` (`1210`) **thắng** `* /grading/*` (`101`).
- **Fail-safe & `rawBody` Invariant:**
  - Nếu đọc KV `ROUTE_MIGRATION_MAP` lỗi/timeout → fallback về `defaultTarget: "vps"` (0 downtime).
  - **TUYỆT ĐỐI không gọi** `request.text()`, `request.json()`, hay `request.formData()` trong `deploy/maintenance` → `env.HONO_API.fetch(request)` và `originFetch(request)` nhận nguyên vẹn byte stream gốc.

### 2.2. Hợp nhất CORS & `[[ratelimits]]` tại Edge Gateway
- **Unified CORS (`deploy/maintenance/src/http-headers.js`):**
  - `Access-Control-Allow-Origin`: khớp chính xác whitelist trong `CORS_ALLOW_ORIGINS` (cấm `*` khi `Access-Control-Allow-Credentials: true`), luôn gắn `Vary: Origin`.
  - `Access-Control-Allow-Headers`: `Authorization, Content-Type, ngrok-skip-browser-warning, X-Maintenance-Bypass, Idempotency-Key`.
  - `Access-Control-Expose-Headers` (**đủ 5 headers bắt buộc**):
    `X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Limit, X-WriteBuddy-Maintenance, Retry-After`.
  - Xử lý `OPTIONS` preflight nhất quán tại Gateway cho cả nhánh `hono` lẫn nhánh `vps` (khi không bị bypass đặc biệt), không để lệch header giữa 2 backend.
- **Cloudflare `[[ratelimits]]` (`deploy/maintenance/src/edge-rate-limit.js`, ~75 LOC):**
  - Khai báo `API_RATE_LIMITER` (`60 req / 60s` theo `CF-Connecting-IP`) và `AUTH_STRICT_LIMITER` (`15 req / 60s` cho `/email-leads`, `/shared-submissions/*/comments`, `/telemetry/wait-events`) trong `deploy/maintenance/wrangler.toml`.
  - **Tránh 2× throttle:** Chỉ áp `API_RATE_LIMITER` cho các route đã chuyển sang `target === 'hono'` (và các route public đặc thù), bỏ qua `/health`, `/version`, `/_maintenance/status`, `/payment/webhook/sepay`, `/clerk-webhook` — giữ nguyên `ThrottlerGuard` của VPS cho các route còn lại ở `vps` đến khi cắt xong.
  - Khi vượt ngưỡng trả `429 Too Many Requests` kèm `Retry-After` và `X-RateLimit-*` + CORS headers.

---

## 3. Bước 1.2 — P1-Track-B (Phần 1): Wave 1 — Public / Read (5 Controllers)

Triển khai trong `apps/api-worker/src/` sử dụng chung `@writebuddy/domain` & `@writebuddy/contracts`:

1. **`AppController` → `routes/public/health-version.ts` (~75 LOC):**
   - `GET /version`: trả `{ version: env.APP_VERSION, gitSha: env.GIT_SHA, buildAt: env.BUILD_AT, runtime: 'cloudflare-workers-hono' }`.
   - `GET /health`: gọi `MongoPoolDO` (`shard 0`) `ping()` → trả `200 { status: 'ok', mongo: 'connected' }`, hoặc `503 { status: 'degraded', mongo: 'disconnected' }` nếu mất kết nối (không bao giờ gắn `X-WriteBuddy-Maintenance: 1`).
2. **`WritingQuestionsController` → `routes/public/writing-questions.ts` + `services/writing-question-service.ts` (< 190 LOC/file):**
   - `GET /writing-questions` (filter, phân trang, projection gọn), `GET /writing-questions/:id` (kiểm tra hex 24 ký tự trước khi truyền EJSON `ObjectId`), các endpoint `writing-guide` / `sample-essay` gọi pure builders từ `@writebuddy/domain/questions`.
3. **`LeaderboardController` → `routes/public/leaderboard.ts` + `services/leaderboard-rank.ts` + `services/leaderboard-cache.ts` (< 185 LOC/file):**
   - **Loại bỏ vector OOM 128 MB (Binding Ruling #2):** Viết lại toàn bộ nhánh `higherCount` (+ `$lookup`) của [leaderboard.service.ts#L126,#L155-L215](file:///data/projects/Ieltswritingaigrader/apps/api/src/leaderboard/leaderboard.service.ts#L126-L215) sang pipeline tách 2 bước nhẹ hoặc `$facet` dùng **`{ $count: 'count' }`** thay vì trả nguyên mảng hàng nghìn user chỉ để đọc `.length`:
     - Bước A: Lấy chỉ số của `userId` (`maxBand`, `improvement`, `totalSubmissions`) trong 1 query nhỏ (1 doc).
     - Bước B: Đếm số user có điểm cao hơn bằng **`[{ $match: ... }, { $count: 'higher' }]`** → trả đúng 1 object `{ higher: number }` (~40 bytes qua Workers RPC, 0 nguy cơ OOM trong DO).
   - **Cache bằng `env.LEADERBOARD_KV`:** TTL `300s` (5 phút) cho bảng xếp hạng top & user rank, key chuẩn hóa `lb:v1:{tab}:{period}:{task}`.
4. **`VocabularyController` → `routes/public/vocabulary.ts` (~120 LOC):**
   - `POST /vocabulary/lookup`: validate bằng `@writebuddy/contracts`, đọc/ghi cache collection `vocabulary_cache` qua `MongoPoolDO`, gọi OpenAI `fetch` khi cache miss.
5. **`EmailLeadsController` → `routes/public/email-leads.ts` (~95 LOC):**
   - `POST /email-leads`: validate bằng Zod v4, upsert lead vào Atlas, xử lý typed `{ ok: false, duplicateKey: true }` êm ái.

---

## 4. Bước 1.3 — P1-Track-B (Phần 2): Wave 2 — User CRUD & Auth (Clerk JWT + 8 Controllers)

1. **Auth & Error Middleware (`middleware/clerk-auth.ts`, `optional-auth.ts`, `error-handler.ts`, mỗi file `< 130 LOC`):**
   - `clerkAuth`: đọc `Authorization: Bearer <token>`, gọi `verifyToken(token, { secretKey: c.env.CLERK_SECRET_KEY, authorizedParties })` từ `@clerk/backend`, lưu `c.set('userId', payload.sub)`. Lỗi → `401 Unauthorized`.
   - `optionalAuth`: tương tự nhưng không fail khi thiếu token (dùng cho `/leaderboard` và `/shared-submissions/:slug`).
   - `app.onError`: bắt `HTTPException`, `ZodError`, lỗi Mongo RPC, capture qua `@sentry/cloudflare` + `@sentry/hono` và trả JSON chuẩn `{ statusCode, message, error }` khớp 100% `apps/web`.
2. **8 User Controllers (`apps/api-worker/src/routes/user/*.ts`, mỗi file `< 190 LOC`):**
   - **`/user-settings`** (`GET`, `PATCH`): đọc/cập nhật `targetBand`, `emailGradingPdf`, preferences.
   - **`/onboarding`** (`GET`, `POST`, `PATCH`): trạng thái onboarding người dùng mới.
   - **`/submissions`** (`GET` list phân trang + filter, `GET /:id`, `DELETE /:id`): kiểm tra `ObjectId` hợp lệ qua `ejson-codec.ts` trước khi gọi DO; giữ nguyên projection `submission-query-helpers` (lọc bỏ `overallBand: 0`).
   - **`/shared-submissions`** (`POST /submissions/:id/share`, `GET /shared-submissions/:slug`, `POST /shared-submissions/:slug/comments`): route matcher `(method, specificity)` đảm bảo `/submissions/:id/share` không bao giờ đụng `/submissions/:id`.
   - **`/feedback`** (`POST`, `GET`): tạo/xem feedback của user (0 gọi `createIndex` trong runtime).
   - **`/tracking`** (`GET /tracking/progress`): **Loại bỏ `.toArray()` không giới hạn** tại [tracking-stats.service.ts#L52-L67](file:///data/projects/Ieltswritingaigrader/apps/api/src/tracking/tracking-stats.service.ts#L52-L67) (Binding Ruling #2):
     - Đọc trực tiếp snapshot `user_progress_stats` (`findOne`).
     - Khi cần `recompute(userId)` (lần đầu chưa có snapshot): sử dụng **MongoDB aggregation pipeline** tính tổng `totalSubmissions`, `firstBand`, `overallBand`, `errorBreakdown`, `criterionErrorBreakdown` và giới hạn **`$slice: -100`** cho `bandHistory` & **`$slice: -5`** cho `criteriaProgress` (hoặc cursor phân trang batch 200 docs/lượt ngay trong DO) — **cấm** tải không giới hạn toàn bộ `grading_results` vào 1 mảng JS trong 128 MB RAM.
   - **`/telemetry`** (`POST /telemetry/wait-events`, v.v.): giữ nguyên throttle strict tại Gateway + validate Zod.
   - **`/quota`** (`GET /quota`): đọc/trừ/trả slot qua `services/quota-service.ts` (~145 LOC) dùng **typed `{ ok: false, duplicateKey: true }`** từ `MongoPoolDO` (thay `err.code === 11000` bị Structured Clone xóa), giữ nguyên atomic `findOneAndUpdate` và update pipeline `releaseSlots(..., dateKey)` + đủ 3 header `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.

---

## 5. Bước 1.4 — Kiểm thử `@cloudflare/vitest-plugin`, Cắt Từng Wave & Rollback Drill `< 10s`

### 5.1. Bộ Kiểm thử Tự động (Chạy trên `workerd` thật)
```bash
# 1. Edge Strangler Router (route matcher conflict, 410 /sepay-payment, CORS 5 headers, rawBody, rate-limit)
cd deploy/maintenance && npm test

# 2. Hono Worker Wave 1 & Wave 2 trên workerd thật (@cloudflare/vitest-plugin)
pnpm --filter @writebuddy/api-worker test

# 3. Toàn repo safety check
pnpm run test:ci
```
- **Test bắt buộc phải có trong `route-matcher.test.mjs`:**
  - `POST /sepay-payment` → `410` ngay cả khi `ROUTE_MIGRATION_MAP` rỗng.
  - `/submissions/abc/share` (`hono`) vs `/submissions/abc` (`vps`) không bị đè nhau.
  - `/admin/questions/crawl` & `/admin/questions/crawl-status` (`vps`) vs `/admin/questions/123` (`hono`) không bị đè nhau.
  - `OPTIONS` preflight và `GET /health` trả đủ **5 exposed headers** và `Idempotency-Key` trong `Allow-Headers`; `POST` payload giữ nguyên `rawBody` byte-for-byte.
- **Test bắt buộc trong `wave1-public.test.ts` & `quota-duplicate-key.test.ts`:**
  - `leaderboard` rank dùng `$count` (xác nhận payload trả về từ DO không chứa mảng `higherCount`).
  - `tracking` recompute không gọi `.toArray()` unbounded và khớp số liệu với NestJS trên bộ fixture 50 bài.
  - `quota.reserveSlots` khi nhận `{ ok: false, duplicateKey: true }` trả `{ allowed: false, remaining: 0 }` (không throw 500).

### 5.2. Trình tự Cắt KV & Diễn tập Rollback `< 10 giây`
1. Deploy `apps/api-worker` (Wave 1+2) và `deploy/maintenance` lên Staging → chạy full smoke test & đo RTT p95 `< 80 ms`.
2. Deploy `deploy/maintenance` lên Production với `ROUTE_MIGRATION_MAP` chỉ có rule chặn `POST /sepay-payment → block_410` (mọi route khác vẫn `vps`) → verify `curl -X POST https://api.writebuddy.io.vn/sepay-payment` trả **`410`**.
3. **Cắt Wave 1:** Cập nhật KV `ROUTE_MIGRATION_MAP` thêm 5 cụm public (`/version`, `/health`, `/writing-questions*`, `/leaderboard`, `/vocabulary/lookup`, `/email-leads` → `hono`).
   - Verify phản hồi prod (headers CORS, `/version` trả `cloudflare-workers-hono`, `/leaderboard` KV HIT).
   - **Bắt buộc diễn tập Rollback Wave 1:** Xóa rule Wave 1 khỏi KV, bấm giờ đến khi `GET /version` quay lại NestJS VPS (**tiêu chí `< 10 giây`**), sau đó bật lại Wave 1 và theo dõi 24 giờ.
4. **Cắt Wave 2:** Cập nhật KV thêm 8 cụm user (`/user-settings*`, `/onboarding*`, `/submissions*`, `/shared-submissions*`, `/feedback*`, `/tracking*`, `/telemetry*`, `/quota*` → `hono`).
   - Verify Clerk JWT auth, CRUD submissions, share link, tracking progress, quota headers `X-RateLimit-*`.
   - **Bắt buộc diễn tập Rollback Wave 2 (`< 10 giây`)**, sau đó bật lại Wave 2 và theo dõi 24 giờ.

---

## 6. Failure Modes & Edge Cases Phase 01

| Failure Mode | Tác động | Cách phòng ngừa & Xử lý |
| :--- | :--- | :--- |
| Dùng `startsWith` cho `/submissions` làm cắt nhầm sub-route chưa sẵn sàng | 404 hoặc lỗi contract | Bắt buộc dùng `(method, specificity)` matcher đã unit test mọi cặp xung đột. |
| VPS `ThrottlerGuard` và Edge `[[ratelimits]]` cùng chạy trên 1 request | User bị giới hạn 2× | Edge `[[ratelimits]]` chỉ áp cho `target === 'hono'`; route còn ở `vps` để VPS tự throttle. |
| `ObjectId` hex sai định dạng (vd `/submissions/not-an-id`) gửi thẳng vào DO | 500 thay vì 400/404 | Validate `/^[0-9a-fA-F]{24}$/` ngay tầng Hono route trước khi gọi DO RPC. |
| `LEADERBOARD_KV` stale sau khi user vừa được chấm bài | Rank chậm cập nhật tối đa 5 phút | Chấp nhận TTL 300s (khớp `LeaderboardCacheService` cũ); thêm nút/hook xóa key khi cần ở Wave 4. |

---

## 7. Tiêu chí Hoàn thành Phase 01 (Exit Checklist)

- [ ] `POST /sepay-payment` trả **`410`** tại Edge `writebuddy-maintenance` trước khi cắt Wave 1.
- [ ] `route-matcher.test.mjs` & `worker.test.mjs` PASS 100%; xác nhận đủ **5 exposed headers** & `Idempotency-Key` trong CORS; `rawBody` nguyên vẹn.
- [ ] Wave 1 (5 controllers) và Wave 2 (8 controllers + Clerk JWT) chạy xanh 100% trên `@cloudflare/vitest-plugin`.
- [ ] Đã kiểm chứng `leaderboard` dùng **`$count`** và `tracking` không còn `.toArray()` unbounded (**Gate 1** phần Mongo DO).
- [ ] Diễn tập **KV rollback `< 10 giây`** thành công cho cả Wave 1 và Wave 2; production ổn định 24h với 0 lỗi 5xx/OOM (**Gate 2** & **Gate 4**).
