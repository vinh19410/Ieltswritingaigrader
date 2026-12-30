# Phản biện Red-Team & 6 Phán quyết Bắt buộc — Hono v4 + Cloudflare D1 (Drizzle) & 0 Cron

> **Trạng thái:** Đã chốt bởi `WriteBuddy Chief` ngày 2026-12-19 dựa trên báo cáo phản biện độc lập của `Kongming (WriteBuddy)` và đối chiếu trực tiếp `apps/api/src/main.ts` + `apps/api/src/payment/payment.controller.ts` (xác nhận **không có global prefix `/api`** — route SePay thật là `POST /payment/webhook/sepay`, tuyến nội bộ CLI là `/internal/*`).

---

## Phần 0 — 6 Phán quyết Bắt buộc (Binding Chief Arbitration Rulings)

Mọi file kế hoạch trong `plans/261219-1531-backend-api-hono-d1-rewrite/` **bắt buộc tuân thủ 100%** 6 phán quyết sau:

### Ruling #1 — Thiết kế Schema D1 (`STRICT`), Tách bảng chống 2 MB/row & Drizzle Hygiene
- Ánh xạ 23 runtime MongoDB collections sang **~26 bảng SQLite `STRICT`** (`INTEGER` `0/1` cho boolean):
  - **`writing_questions` → tách 2 bảng phụ** để chống chạm 2 MB/row và hỗ trợ `$unset`/CAS:
    - `writing_question_surfaces(question_id, surface_type, version, source_hash, generated_at, payload_json)` — `$unset` ánh xạ thành `DELETE`, CAS ánh xạ thành `ON CONFLICT DO UPDATE ... WHERE source_hash = ? AND generated_at = ?`.
    - `writing_question_raw_payloads(question_id PRIMARY KEY, raw_payload_json)` (hoặc lưu R2 nếu vượt ngưỡng khi đo `bsonSize` pre-flight).
  - **`grading_results` → tách bảng `grading_rewrites(essay_id PRIMARY KEY, ...)`**, đồng thời tách scalar **`tr_band`, `cc_band`, `lr_band`, `gr_band`** và cột nhẹ **`error_summary_json` (~300 B)** ra ngoài cột `result_json` để phục vụ `TrackingStats` streaming mà không nạp JSON chấm điểm nặng.
  - **`email_leads.sources` (`$addToSet`) → bảng `email_lead_sources(email, source)`** (`PRIMARY KEY (email, source)`), ghi bằng `INSERT OR IGNORE` chung 1 `db.batch()`.
  - **Thêm bảng `grading_jobs`** (`id`, `user_id`, `idempotency_key UNIQUE`, `kind`, `status`, `essay_id`, `quota_cost`, `quota_date_key`, `quota_released`, `r2_upload_key`, `error_code`, `created_at`, `updated_at`) cho luồng `202 Accepted` của `GradingWorkflow`.
- **Chuẩn timestamp thống nhất:** **`TEXT` ISO-8601 UTC đúng 24 ký tự** (`YYYY-MM-DDTHH:mm:ss.sssZ`), gắn `CHECK (length(col) = 24 AND col LIKE '%Z')` cho các cột ngày giờ quan trọng (cấm offset `+07:00`) — khớp tuyệt đối `strftime()`, sắp xếp từ điển `ORDER BY`, và JSON contract hiện tại của `apps/web`.
- **Drizzle migrations & CI linter:** Sinh SQL bằng `drizzle-kit generate`, chạy bằng `wrangler d1 migrations apply --remote`. Thêm CI linter **cấm** `PRAGMA foreign_keys = OFF` và **`BEGIN`/`COMMIT`/`ROLLBACK`** trong mọi file `drizzle/*.sql` (dùng `PRAGMA defer_foreign_keys = ON` khi cần).
- **Single-writer D1 contention:** Đặt D1 Primary tại **`apac`**. `GradingWorkflow` **cấm chạm D1 trong lúc đang chờ OpenAI API**. `EVENTS_QUEUE` cấu hình gom batch **`20 msg / 5s`** → xử lý trong `1 db.batch()`.
- **Helper chuẩn:** Mọi bulk insert bắt buộc qua `batchInsertD1` với `Math.max(1, Math.floor(90 / columnCount))` (dưới trần 100 bound params). Kiểm tra lỗi unique bằng `isD1UniqueConstraintError()` đọc cả `err.message` lẫn `err.cause?.message` (`DrizzleQueryError`), và ưu tiên `.onConflictDoNothing().returning()` cho mọi đường idempotency.

### Ruling #2 — Read Replication (`withSession()`) — Không Đẩy Bookmark ra `apps/web`
- **KHÔNG** truyền header `x-d1-bookmark` qua `apps/web` hoặc thêm vào CORS.
- Dùng **`env.DB.withSession('first-primary')`** cho **toàn bộ** route authenticated, mutating, webhook và `/internal/*`.
- Chỉ dùng **`env.DB.withSession('first-unconstrained')`** cho 3 nhóm public read chịu được trễ replica nhẹ: `/writing-questions*`, `/leaderboard` (đi cùng `LEADERBOARD_KV` TTL 300s), `/vocabulary/lookup`.
- **Lý do:** D1 Primary ở `apac` chỉ thêm ~15–25 ms RTT từ VN; tránh phình phức tạp CORS/multi-tab và tránh lỗi stale read ngay sau SePay webhook bất đồng bộ.

### Ruling #3 — Tạm dừng 4 Cron Jobs & Lazy Expiry An toàn Tiền tệ
- **`wrangler.toml` khai báo `0` `[triggers] crons`** (tắt toàn bộ `expireOrders`, `handleExpiry`, `handleReconcile`, `handleReminders`; phát triển lại ở Phụ lục Phase 05).
- **Ca biên VietQR trễ (14:50 → 15:30):**
  - **CẤM lọc cứng `expires_at > now`** trong `POST /payment/webhook/sepay` (route thật, không có tiền tố `/api`).
  - Áp **cửa sổ ân hạn (grace window) 24 giờ**, cho phép khớp đơn **`status IN ('pending', 'expired')`**. Với đơn **`cancelled`** khớp chính xác `order_code` & `amount` (và user chưa có đơn `completed` nào khác trong 24h) thì kích hoạt hoặc đánh dấu `manual_review` + cảnh báo Sentry để không nuốt tiền khách.
  - State machine `transactions` (`received | activated | unmatched | manual_review`) chạy trên `first-primary`: đã `activated` → trả `200`; ngược lại thực thi **1 `db.batch()` nguyên tử** cập nhật `transactions` → `activated`, `orders` → `completed`, `subscriptions` (`CASE WHEN status = 'active' AND end_date > ?now THEN ...`), và `users.tier`.
  - **`PaymentSessionDO.alarm(16m)`** chỉ phục vụ UX báo timeout SSE và giải phóng DO — không khóa đơn ở webhook.
- **Lazy subscription expiry:** Nguồn sự thật duy nhất là bảng **`subscriptions`** (`getSubscription`, `QuotaController`, `ThrottleGuard`, `AdminUsersService`, `activate`). Hàm `resolveEffectiveSubscription(userId)` là **pure read (0 ghi D1 trên `GET`)**, trả `tier: 'free', status: 'expired'` khi `end_date <= now` (giữ quyền Pro cho đơn `cancelled` nhưng `end_date > now` khớp hành vi hiện tại). Chỉ ghi persist xuống DB ở lần mutation tự nhiên hoặc 1 event dedupe qua `EVENTS_QUEUE`.
  - Lưu ý chốt phạm vi: `throttle.guard.ts` và `grading.controller.ts` hiện chưa đọc `users.tier` (paywall đang tắt); nếu giữ nguyên thì chỉ áp `resolveEffectiveSubscription` ở `getSubscription`, `QuotaController`, `AdminUsersService`, `activate`, và thiết kế sẵn guard hook để bật paywall sau.
- **Không có TTL tự động:** Đánh index `created_at` trên `user_daily_quotas` (~360 MB/năm @10k DAU — ổn) và `telemetry_wait_events` (~750 MB/tháng @50k event/ngày — **bắt buộc theo dõi & dọn thủ công trước 500k rows / ~250 MB hoặc DB đạt 2 GB** cho tới khi bật lại cron ở Phase 05).

### Ruling #4 — Dịch 6 `.aggregate()` sang SQL & An toàn 128 MB RAM (OD-2)
- **`most_improved` (`leaderboard-aggregation-builder.ts`):** Bắt buộc dùng frame đầy đủ **`ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`** kèm tie-break **`, id ASC`** cho `LAST_VALUE` (hoặc `ROW_NUMBER()` + `GROUP BY`) — mặc định `RANGE ... CURRENT ROW` của SQLite sẽ trả sai điểm cuối!
- **`leaderboard` ranking:** Thống nhất **`ORDER BY metric DESC, total_submissions DESC, user_id ASC`** cho cả danh sách (`ROW_NUMBER()`) và vị trí `currentUser` (hoặc dùng `RANK()` cả 2), sửa bug đếm `{ _id: { $ne: userId } }` của bản Mongo cũ.
- **`admin-users` 500 IDs (`admin-users.service.ts:223`):** Cấm `IN (?, ?, ... 500)` (nổ trần 100 bound params) — bắt buộc dùng **`WHERE user_id IN (SELECT value FROM json_each(?1))`** (1 bound param).
- **`TrackingStats` (`tracking-stats.service.ts`):** Xóa `recomputeInFlight` in-memory `Map`; chạy bất đồng bộ qua **`EVENTS_QUEUE`**, chỉ `SELECT` 4 cột band scalar + `error_summary_json` (~300 B, **bỏ** `result_json`) theo keyset **`LIMIT 200`** streaming → giữ RAM **`< 5 MB`**.
- **Giữ nguyên OD-2:** Direct-to-R2 Presigned PUT (`aws4fetch`, TTL 5m, max 10 MB, Lifecycle 24h), streaming `fflate.Unzip` (`<= 2 MB` uncompressed callback cap), `visual-hash-stream` không giữ base64 khi chấm bài, `GradingWorkflow` (`maxRetries: 0`, `< 1 MiB`/step, `quotaReleased` guard), `RemoveWatermarkWorkflow` (`retries: { limit: 0 }`, ảnh `<= 8 MB`, decode `b64_json` theo chunk).

### Ruling #5 — Big-Bang Maintenance Cutover, Bulk ETL & Ranh giới Rollback
- Vì khác hoàn toàn hệ quản trị CSDL (VPS `mongo:7` vs Cloudflare D1), **không chạy Strangler Fig dual-DB trên Production**. Diễn tập đầy đủ trên Staging D1, rồi cắt **1 cửa sổ Big-Bang Maintenance (15–30 phút lúc 02:00 VN)**.
- **Thứ tự bắt buộc:**
  1. Deploy trước **`apps/web`** tương thích cả backend cũ lẫn mới (`submitAndPollJob()` hỗ trợ `200`/`202`, Direct-to-R2 Presigned PUT, vá đủ 3 bug `checkout.tsx` + fallback polling 5–10 phút sau khi countdown chạm 0).
  2. Merge PR xóa P0 `sepay-public-webhook.controller.ts`, nâng cấp `deploy/maintenance` chặn cứng **`410 POST /sepay-payment`**, Unified CORS (đủ 5 exposed headers), `[[ratelimits]]`, và kiểm tra dashboard SePay trỏ đúng **`POST https://api.writebuddy.io.vn/payment/webhook/sepay`** (`Apikey`).
  3. Diễn tập ETL & Full Parity E2E 21 controllers trên **Staging D1**.
  4. **Cửa sổ bảo trì Production (02:00 VN, 15–30 phút):** bật `MAINTENANCE_MODE=true` (`503` + `X-WriteBuddy-Maintenance: 1`; SePay nhận `503` để auto-retry, cấm trả `200` rỗng) → khóa tạo đơn mới & chờ `pending = 0` (hoặc giữ T-20m) → `docker compose stop api` → chạy ETL bằng `wrangler d1 execute --remote --file` (`PRAGMA defer_foreign_keys = ON`, cấm `BEGIN/COMMIT`, cấm `INSERT OR REPLACE` vì kích hoạt `ON DELETE CASCADE`, bắt buộc `INSERT ... ON CONFLICT(id) DO UPDATE`, câu SQL `< 80 KB`, pre-flight `bsonSize <= 1.8 MB`, giữ 24-char hex `_id`, escape `'`→`''`, lọc `\0`, chuẩn hóa UTF-8 NFC) → **đối soát 3 tầng (0 lệch):** `COUNT(*)`, `SUM(amount/tokens) + COUNT(DISTINCT user_id)`, SHA-256 tập `id` (1.000 rows/bucket) → 30 phút E2E sau `X-Maintenance-Bypass` (gồm 1 giao dịch QR thật + grading + DOCX) → chụp **`POST_ETL_BOOKMARK`** + `wrangler d1 export --remote` → lật 100% traffic sang `HONO_API` → tắt `MAINTENANCE_MODE`.
- **Ranh giới Rollback cứng:** Trước khi mở traffic (hoặc khi chưa có ghi mới trên D1) có thể mở lại VPS `mongo:7` trong ~2 phút. **Ngay khi có ghi mới trên D1: CẤM rollback về VPS** (gây split-brain dữ liệu); chỉ xử lý forward hoặc `wrangler d1 time-travel restore` nội bộ D1. Giữ VPS `mongo:7` tắt ở trạng thái standby read-only **14 ngày** để kiểm toán đối chiếu.

### Ruling #6 — Cổng Nội bộ `/internal/*` cho Offline CLI & GitHub Actions
- **CẤM cấp Cloudflare D1 HTTP API token cho CLI/CI.**
- Tạo nhóm route **`/internal/*`** trên Hono Worker (tắt hoàn toàn CORS; xác thực `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>` bằng SHA-256 + `crypto.subtle.timingSafeEqual`, tùy chọn bọc thêm Cloudflare Access Service Token).
- **Bảo vệ & Idempotency:** `batch-upsert` giữ URL ảnh R2 qua `COALESCE(excluded.source_image_url, source_image_url)`; `crawl_runs` bắt buộc `Idempotency-Key`; giới hạn **`<= 20 items` & `<= 1 MB / request`** (`bodyLimit`); ảnh upload qua R2 Presigned PUT (cấm base64); ghi theo chunk `Math.floor(90 / cols)` + `db.batch()`; giới hạn 60 req/phút + audit header `x-actor`.

---

## Phần 1 — Toàn văn Phản biện Red-Team của `Kongming (WriteBuddy)`

**Phán quyết: GO CÓ ĐIỀU KIỆN (OD-1: Hono v4 + D1 + Drizzle, 0 Cron).** Bỏ `MongoPoolDO`/Atlas đúng; **NO-GO cutover** nếu chưa vá 5 lỗi thật dưới đây.

### 1. Schema D1 (23 collections → SQLite/Drizzle)
- **Tách bảng con (chống 2 MB/row & `$unset`):**
  - `writing_questions` → `writing_question_surfaces(question_id,type,version,source_hash,payload_json)` + `rawPayload` bảng riêng/R2 (`$unset`→`DELETE`, CAS→`ON CONFLICT DO UPDATE WHERE source_hash=? AND generated_at=?`).
  - `grading_results` → `grading_rewrites(essay_id PK)` + scalar `tr/cc/lr/gr_band`, `error_summary_json` (~300B) ngoài `result_json`.
  - `email_leads.sources` (`$addToSet`) → `email_lead_sources(email,source) PK` + `INSERT OR IGNORE` chung `db.batch()`.
- **Timestamp:** Chọn **`TEXT` ISO-8601 UTC 24 ký tự** (`...sssZ`): khớp `strftime`/`ORDER BY`/JSON; `CHECK` đuôi `Z`, cấm `+07:00`.
- **`STRICT` & Drizzle:** `STRICT` (`INTEGER` 0/1); CI cấm `PRAGMA foreign_keys = OFF` & `BEGIN/COMMIT` trong `drizzle/*.sql` (no-op ở tx D1) → `PRAGMA defer_foreign_keys = ON`.
- **Single-writer:** Primary `apac` (~25–45ms VN); `GradingWorkflow` cấm chạm D1 lúc gọi LLM; `EVENTS_QUEUE` gom `20 msg/5s` → 1 `db.batch()`.

### 2. Read Replication (`withSession()`)
- **CHỐT: KHÔNG dùng `x-d1-bookmark` ở `apps/web`.** `first-primary` cho mọi auth/mutating/webhook; `first-unconstrained` chỉ cho `/writing-questions*`, `/leaderboard`, `/vocabulary/lookup`. Primary `apac` chỉ trễ VN ~15–25ms; bookmark tốn CORS/multi-tab mà vẫn stale sau SePay webhook.

### 3. 4 Cron Jobs & Lazy Expiry
- **VietQR trễ (14:50→15:30):** **CẤM lọc `expires_at>now` ở `handleWebhook`.** [payment.service.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment.service.ts#L112-L135) ghi `sepayId` trước `activate()` — crash làm retry trả 200, **mất tiền**.
  - **Fix:** Grace **24h**, khớp `pending|expired`; `cancelled` đúng `orderCode` & `amount` (chưa có `completed` 24h) → kích hoạt hoặc `manual_review` + Sentry.
  - **Atomic `transactions` (`received|activated|unmatched|manual_review`):** `first-primary`, `activated`→200; ngược lại 1 `db.batch()` upsert `transactions`→`activated`, `orders`→`completed`, `subscriptions` (`CASE WHEN status='active' AND end_date>?now`), `users.tier`. `PaymentSessionDO.alarm(16m)` chỉ báo UX & dọn DO.
- **Lazy expiry:** [throttle.guard.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/throttle/throttle.guard.ts#L17-L95) bỏ qua tier; [grading.controller.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/grading.controller.ts#L109) chỉ gắn `AuthGuard` (chốt guard enforce tier). Nguồn duy nhất: `subscriptions` (`getSubscription`/`Quota`/`Throttle`/`AdminUsers`/`activate`): `resolveEffectiveSubscription()` **pure read** trả `free/expired` lúc `end_date<=now` (giữ Pro cho `cancelled` còn hạn, [subscription.service.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/subscription/subscription.service.ts#L95)); **0 ghi D1 trên GET**; persist khi ghi tự nhiên hoặc 1 event dedupe `EVENTS_QUEUE`.
- **Không TTL:** `user_daily_quotas` (~360 MB/năm @10k DAU) ổn; `telemetry_wait_events` (~750 MB/tháng @50k/ngày) → dọn trước **500k rows (~250 MB)/DB 2 GB** (idx `created_at`).

### 4. Big-Bang Cutover & Bulk ETL (`mongo:7`→D1)
- **Trình tự:** (1) Deploy `apps/web` trước (`200`/`202`, R2 Presigned PUT, **vá 3 bug** [checkout.tsx](file:///data/projects/Ieltswritingaigrader/apps/web/src/routes/_fullscreen/checkout.tsx#L58-L121) (`!res.ok`, poll khi `done:true`+`TextDecoder({stream:true})`, poll 5–10p sau countdown 0)); (2) Edge **`410 /sepay-payment`** (xóa P0 [sepay-public-webhook.controller.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/sepay-public-webhook.controller.ts#L1-L20)) + SePay trỏ `/payment/webhook/sepay` (`Apikey`); (3) Bảo trì 15–30p (02:00 VN) `503`+`X-WriteBuddy-Maintenance: 1` ([api-client.ts](file:///data/projects/Ieltswritingaigrader/apps/web/src/app/api-client.ts#L31-L67)) — SePay nhận `503` retry, cấm `200` rỗng.
- **ETL:** Pre-flight >**1.8 MB/doc**; SQL **<80 KB** (`wrangler d1 execute --remote --file`); giữ 24-hex `_id` (ID mới monotonic); escape `'`→`''`, lọc `\0`, UTF-8 NFC; cấm `INSERT OR REPLACE` (`ON DELETE CASCADE`) → `ON CONFLICT(id) DO UPDATE`+`PRAGMA defer_foreign_keys = ON`. Đối soát 3 tầng (0 lệch): `COUNT(*)`, `SUM(amount/tokens)`+`COUNT(DISTINCT user_id)`, SHA-256 `id` (1k/bucket).
- **Rollback:** E2E 30p (`X-Maintenance-Bypass`)+`POST_ETL_BOOKMARK`+`d1 export` trước gỡ `503`; có ghi mới trên D1 **cấm rollback VPS** (split-brain), Time Travel chỉ hồi nội bộ D1.

### 5. 6 `.aggregate()` → SQL & `tracking-stats`
- **`most_improved`** ([leaderboard-aggregation-builder.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/leaderboard/leaderboard-aggregation-builder.ts#L50-L78)): `LAST_VALUE` mặc định `CURRENT ROW` sai → `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`+`, id ASC` (hoặc `ROW_NUMBER()`+`GROUP BY`).
- **`RANK()` & bug hạng:** [leaderboard.service.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/leaderboard/leaderboard.service.ts#L166-L217) đếm mọi `{_id:{$ne:userId}}`. Thống nhất `ORDER BY metric DESC, total_submissions DESC, user_id ASC` cho list (`ROW_NUMBER()`) & `currentUser` (hoặc `RANK()` cả 2).
- **500 IDs** ([admin-users.service.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/admin/admin-users.service.ts#L34)): `L223` `IN (...500)` nổ 100 params → `WHERE user_id IN (SELECT value FROM json_each(?1))` (1 param).
- **OOM 128 MB** ([tracking-stats.service.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/tracking/tracking-stats.service.ts#L51-L65)): Bỏ `recomputeInFlight` Map; chạy `EVENTS_QUEUE`, `SELECT` 4 band+`error_summary_json` (~300B, bỏ `result_json`), keyset `LIMIT 200` streaming → `<5 MB` RAM.

### 6. Seam CLI / GH Actions (`crawl-youpass`/`import`/`prewarm`)
- **CHỐT: Dùng `/internal/*` trên Hono — CẤM cấp D1 HTTP API token cho CLI/CI.**
- **Hàng rào:** Tắt CORS; auth `Bearer <TOKEN>` (`SHA-256`+`timingSafeEqual`)+CF Access; `batch-upsert` giữ R2 qua `COALESCE(excluded.source_image_url,source_image_url)` ([writing-question-repository.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/writing-question-importer/writing-question-repository.ts#L68-L86)); `crawl_runs` bắt `Idempotency-Key`; **≤20 items & ≤1 MB/req** (`bodyLimit`), ảnh lên R2 presigned PUT (cấm base64), chunk `floor(90/cols)`+`db.batch()`, limit 60/p + audit `x-actor`.
