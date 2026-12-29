---
title: "Phase 01: Core Public/Read, User CRUD & Auth, Lazy Expiry (0 Cron), Payment DO, Webhooks & Queues"
description: "Triển khai và kiểm chứng trên Staging D1 toàn bộ 5 public controllers (first-unconstrained, LEADERBOARD_KV, SQLite most_improved full window frame + thống nhất ranking), 8 user CRUD controllers (Clerk JWT, first-primary, resolveEffectiveSubscription pure read 0-write, quota atomic ON CONFLICT WHERE RETURNING), PaymentSessionDO (SSE + setAlarm 16m UX-only), SePay webhook (VietQR 24h grace pending|expired + cancelled handling + atomic transactions db.batch), EVENTS_QUEUE/DLQ (20 msg/5s + Resend Idempotency-Key + TrackingStats <5MB streaming), Svix /clerk-webhook c.req.raw và 0 Cron Triggers."
status: in_progress
priority: P1
effort: 8-10d
phase: 01
depends_on: [00]
tags: [phase-01, hono, d1-sql, lazy-expiry, payment-do, sepay-grace-24h, queues, zero-cron]
created: 2026-12-19
---

# Phase 01: Core Public/Read, User CRUD & Auth, Lazy Expiry (0 Cron), Payment DO, Webhooks & Queues

- **Kế hoạch mẹ:** [plan.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/plan.md)
- **Pha tiền đề:** [phase-00-preflight-domain-d1-schema-and-poc.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/phase-00-preflight-domain-d1-schema-and-poc.md) (**Gate 0 PASS**).
- **Phán quyết áp dụng:** **Binding Ruling #1** (`email_lead_sources`, `writing_question_surfaces`, `EVENTS_QUEUE` 20 msg/5s → `1 db.batch()`), **Ruling #2** (`first-primary` mặc định vs `first-unconstrained` chỉ 3 nhóm public read, 0 `x-d1-bookmark`), **Ruling #3** (0 Cron Triggers, VietQR 24h grace, atomic `transactions`, `resolveEffectiveSubscription()` pure read 0-write), **Ruling #4** (`most_improved` full window frame + `, id ASC`, thống nhất leaderboard ranking, `TrackingStats` `< 5 MB` keyset `LIMIT 200`).
- **Môi trường kiểm chứng:** Toàn bộ Phase 01 chạy & kiểm chứng trên `workerd` (`@cloudflare/vitest-plugin`) + **Staging D1 (`writebuddy-db-staging`)** — chưa cắt traffic Production (Production vẫn chạy ổn định trên VPS `mongo:7` cho đến cửa sổ Big-Bang Phase 03).
- **Kế hoạch chia PR Phase 01 (Clean-Slate):** Tách gọn thành 3 PR độc lập: **`P1a`** (PR #4: D1 schema parity, middleware cốt lõi & 5 Public/Read routes), **`P1b`** (PR #5: 8 User CRUD, pure-read lazy expiry & quota atomic), **`P1c`** (PR #6: `PaymentSessionDO`, SePay 24h grace, Clerk webhook, `EVENTS_QUEUE` & `TrackingStats` streaming).

---

## 1. Track P1-A: Public/Read (5 Controllers) & User CRUD/Auth (8 Controllers)

### 1.1. Middleware Cốt lõi (`apps/api-worker/src/middleware/`, mỗi file `< 130 LOC`)
- `error-handler.ts`: `app.onError()` bắt `HTTPException`, lỗi `@hono/zod-validator`, capture lỗi 5xx qua `@sentry/cloudflare`, trả JSON `{ statusCode, message, error }` khớp 100% hợp đồng `apps/web`.
- `d1-mode.ts` (**Binding Ruling #2**):
  - Mặc định mọi route gắn `c.set('db', createD1Client(c.env.DB, 'first-primary'))`.
  - Chỉ gắn `createD1Client(c.env.DB, 'first-unconstrained')` cho đúng **3 nhóm public read**: `GET /writing-questions*`, `GET /leaderboard`, `POST /vocabulary/lookup` (phần đọc cache; khi miss cần ghi cache mới thì tạo client `first-primary`).
  - **Không** đọc/ghi header `x-d1-bookmark`.
- `clerk-auth.ts` & `optional-auth.ts`: xác thực `Authorization: Bearer <token>` qua `verifyToken(token, { secretKey: c.env.CLERK_SECRET_KEY, authorizedParties })` từ `@clerk/backend`, gán `userId` (`payload.sub`).

### 1.2. 5 Public / Read Controllers (`apps/api-worker/src/routes/public/`)
1. **`health-version.ts` (`AppController`):** `GET /health` (probe `SELECT 1` trên D1 + trả `{ status: 'ok' }`), `GET /version` (đọc vars `APP_VERSION`, `GIT_SHA`, `BUILD_AT` — 0 `node:fs`).
2. **`writing-questions.ts` (`WritingQuestionsController`):**
   - Dùng `first-unconstrained`, phân trang theo index `(status, task, created_at DESC, id DESC)`.
   - Đọc bề mặt học tập (`writingGuide`, `collocationSuggestions`, `sampleEssayFrameworks`) từ bảng tách **`writing_question_surfaces`**; cập nhật CAS qua `INSERT ... ON CONFLICT(question_id, surface_type, version) DO UPDATE SET payload_json = excluded.payload_json, source_hash = excluded.source_hash, generated_at = excluded.generated_at WHERE source_hash = ? AND generated_at = ?`, và ánh xạ `$unset` sang `DELETE FROM writing_question_surfaces WHERE ...`.
3. **`leaderboard.ts` + `services/leaderboard-sql.ts` + `services/leaderboard-cache.ts` (`Binding Ruling #4`):**
   - Cache kết quả public trong **`LEADERBOARD_KV`** (TTL `300s`, key gồm `tab:period:task:page:limit`).
   - Dịch chính xác 3 tab từ `leaderboard-aggregation-builder.ts`:
     - **`highest_band`:** `GROUP BY user_id HAVING COUNT(*) >= 3`, `metric = MAX(overall_band)`.
     - **`most_improved`:** **Bắt buộc dùng frame đầy đủ** chống bẫy `RANGE ... CURRENT ROW` mặc định của SQLite:
       ```sql
       WITH ordered AS (
         SELECT
           user_id,
           overall_band,
           FIRST_VALUE(overall_band) OVER (
             PARTITION BY user_id
             ORDER BY graded_at ASC, id ASC
             ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
           ) AS first_band,
           LAST_VALUE(overall_band) OVER (
             PARTITION BY user_id
             ORDER BY graded_at ASC, id ASC
             ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
           ) AS last_band,
           COUNT(*) OVER (PARTITION BY user_id) AS total_submissions
         FROM grading_results
         WHERE graded_at >= ?1 AND (?2 IS NULL OR task = ?2)
       )
       SELECT DISTINCT user_id, (last_band - first_band) AS metric, total_submissions
       FROM ordered
       WHERE total_submissions >= 2 AND (last_band - first_band) >= 0
       ```
     - **`most_active`:** `WHERE overall_band >= 4.0 GROUP BY user_id HAVING COUNT(*) >= 3`, `metric = COUNT(*)`.
   - **Thống nhất thứ hạng list & `currentUser` (vá bug `{ _id: { $ne: userId } }` bản Mongo cũ):** Cùng 1 CTE tính `ROW_NUMBER() OVER (ORDER BY metric DESC, total_submissions DESC, user_id ASC) AS rank` dùng chung cho cả trang danh sách lẫn vị trí `currentUser`, join `leaderboard_user_identities` lấy `display_name`/`avatar_url`.
4. **`vocabulary.ts` (`VocabularyController`):** Đọc `vocabulary_cache` bằng `first-unconstrained`; khi miss gọi OpenAI rồi upsert bằng `first-primary` với `.onConflictDoUpdate()`.
5. **`email-leads.ts` + `services/email-leads-service.ts` (`Binding Ruling #1`):** Dùng `first-primary` thực thi **1 `db.batch()`**:
   - Upsert `email_leads` (`submission_count = submission_count + 1`).
   - `INSERT OR IGNORE INTO email_lead_sources (email, source) VALUES (?1, ?2)` (thay `$addToSet`).

### 1.3. 8 User CRUD Controllers & Lazy Subscription Expiry (`apps/api-worker/src/routes/user/`)
Tất cả chạy trên **`first-primary`** kèm `clerk-auth`:
1. **`services/lazy-subscription.ts` (`Binding Ruling #3`):**
   - **Nguồn sự thật duy nhất là bảng `subscriptions`** (áp dụng thống nhất tại `getSubscription`, `QuotaController`, `AdminUsersService`, `activate`, và thiết kế sẵn guard hook `requireActiveSubscriptionHook` cho `ThrottleGuard`/`GradingController` khi bật lại paywall sau này — lưu ý đối chiếu thực tế: `throttle.guard.ts` và `grading.controller.ts` hiện chưa chặn theo `users.tier`, giữ nguyên hành vi để không đổi luật sản phẩm ngoài ý muốn).
   - Hàm **`resolveEffectiveSubscription(db, userId, nowUtc24)`** là **PURE READ (0 lệnh ghi D1 trên `GET`)**:
     - Nếu không có bản ghi hoặc `end_date <= nowUtc24`: trả `{ tier: 'free', status: 'expired', isPro: false, endDate }`.
     - Nếu `status = 'active'` và `end_date > nowUtc24`: trả `{ tier: sub.tier, status: 'active', isPro: true, endDate }`.
     - Nếu `status = 'cancelled'` và `end_date > nowUtc24`: **giữ nguyên quyền Pro** (`tier: sub.tier, status: 'cancelled', isPro: true, endDate`) khớp `subscription.service.ts:95`.
   - Chỉ ghi persist `status = 'expired'` + `users.tier = 'free'` xuống D1 khi user phát sinh thao tác ghi tự nhiên (tạo đơn mới, đổi gói, hủy/bật gia hạn) hoặc đẩy tối đa 1 event dedupe sang `EVENTS_QUEUE` (không ghi đồng bộ trên `GET`).
2. **`quota.ts` + `services/quota-atomic.ts`:**
   - Đọc giới hạn ngày từ `resolveEffectiveSubscription()` + `throttle_config` (`daily_soft_cap`, `enabled`).
   - Trừ quota nguyên tử trong **1 round-trip D1** (thay `findOneAndUpdate` + `$inc`):
     ```sql
     INSERT INTO user_daily_quotas (user_id, date, count, created_at)
     VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (user_id, date) DO UPDATE
     SET count = user_daily_quotas.count + excluded.count
     WHERE user_daily_quotas.count + excluded.count <= ?5
     RETURNING count;
     ```
     Trả về 0 dòng → `429 Too Many Requests` kèm đủ 3 header `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`. Hàm `releaseSlots(userId, dateKey, cost)` trừ lại `MAX(0, count - cost)` khi lỗi.
3. **`submissions.ts` + `services/submission-queries.ts`:** Dịch `.aggregate()` số 1 sang `SELECT e.*, COALESCE(g.overall_band, 0) AS overall_band, substr(e.question, 1, 100) AS question_preview FROM essays e LEFT JOIN grading_results g ON g.essay_id = e.id WHERE e.user_id = ?1 ORDER BY e.submitted_at DESC LIMIT ?2 OFFSET ?3` chạy song song trong 1 `db.batch()` cùng `SELECT COUNT(*)`.
4. **6 controllers còn lại:** `user-settings.ts`, `onboarding.ts`, `shared-submissions.ts` (`submission_shares` + `share_comments`), `feedback.ts`, `tracking.ts` (đọc `user_progress_stats`; nếu chưa có thì trả fallback nhẹ và enqueue `tracking.recompute` vào `EVENTS_QUEUE`), `telemetry.ts` (ghi `telemetry_wait_events` với timestamp 24-char UTC `created_at` đã đánh index).

---

## 2. Track P1-B: Payment DO, SePay Grace 24h, Svix `/clerk-webhook`, Queues & 0 Cron Triggers

### 2.1. `PaymentSessionDO` (`apps/api-worker/src/durable-objects/payment-session-do.ts`, `~165 LOC`)
- Định danh bằng `env.PAYMENT_SESSION_DO.idFromName(orderId)`.
- Mở stream SSE (`Content-Type: text/event-stream`, `Cache-Control: no-cache`, heartbeat mỗi `25s` để tránh idle drop).
- Đặt `await this.ctx.storage.setAlarm(Date.now() + 16 * 60_000)`.
- **Quy tắc cứng (Binding Ruling #3):** `alarm()` **CHỈ phục vụ UX** (gửi event `expired` tới tab trình duyệt đang mở, đóng stream và dọn state DO để không rò rỉ GB-s) — **TUYỆT ĐỐI KHÔNG** khóa hay từ chối đơn ở phía SePay webhook.
- RPC method `markPaid(payload)` được gọi ngay sau khi `db.batch()` kích hoạt đơn thành công, phát event `completed` tức thì và đóng stream.

### 2.2. SePay Webhook (`POST /payment/webhook/sepay`) & Atomic State Machine (`Binding Ruling #3`)
- **Đường dẫn thật:** `POST /payment/webhook/sepay` (không có prefix `/api`). Verify `Authorization: Apikey <SEPAY_WEBHOOK_KEY>` bằng SHA-256 + `crypto.subtle.timingSafeEqual` (fail-closed `401`).
- Chạy hoàn toàn trên **`first-primary`**.
- **Chống mất tiền khi VietQR quét trễ (ca 14:50 → 15:30) và khi crash giữa chừng:**
  1. Kiểm tra `transactions` theo `sepay_id`:
     - Nếu đã tồn tại với `status = 'activated'` → trả `200 OK` (idempotent).
     - Nếu chưa tồn tại → `INSERT INTO transactions (..., status) VALUES (..., 'received') ON CONFLICT(sepay_id) DO NOTHING RETURNING id, status`.
  2. Tìm đơn hàng theo `order_code` (**CẤM lọc cứng `expires_at > now`**):
     - **Cửa sổ ân hạn 24 giờ:** chấp nhận khớp đơn `status IN ('pending', 'expired')` có `amount = payload.transferAmount` và `created_at >= now - 24h`.
     - **Đơn `cancelled`:** nếu khớp chính xác `order_code` & `amount` trong 24h:
       - Kiểm tra xem `user_id` đã có đơn `completed` khác trong 24h gần nhất chưa.
       - Nếu **chưa có** đơn `completed` nào khác trong 24h → kích hoạt bình thường (không nuốt tiền khách) + log cảnh báo Sentry `info/warning`.
       - Nếu **đã có** đơn `completed` khác trong 24h → đánh dấu `transactions.status = 'manual_review'`, gửi cảnh báo khẩn Sentry + Discord để CSKH hoàn tiền/cộng dồn thủ công.
     - Nếu không khớp đơn hoặc lệch số tiền → cập nhật `transactions.status = 'unmatched'` + cảnh báo Sentry, trả `200` (tránh SePay retry vô hạn cho chuyển khoản nhầm).
  3. **Thực thi nguyên tử trong ĐÚNG 1 `db.batch()`** (nếu crash giữa chừng trước batch, bản ghi `transactions` ở trạng thái `received` → lần SePay retry sau sẽ tiếp tục kích hoạt, không bao giờ bị nuốt tiền):
     - Statement 1: `UPDATE transactions SET status = 'activated', order_id = ?1, user_id = ?2, updated_at = ?3 WHERE sepay_id = ?4 AND status != 'activated'`
     - Statement 2: `UPDATE orders SET status = 'completed', completed_at = ?1 WHERE id = ?2`
     - Statement 3: Upsert `subscriptions` gia hạn cộng dồn an toàn:
       ```sql
       INSERT INTO subscriptions (id, user_id, tier, period, status, start_date, end_date, auto_renew, updated_at)
       VALUES (?1, ?2, ?3, ?4, 'active', ?5, ?6, 1, ?5)
       ON CONFLICT (user_id) DO UPDATE SET
         tier = excluded.tier,
         period = excluded.period,
         status = 'active',
         end_date = CASE
           WHEN subscriptions.status = 'active' AND subscriptions.end_date > ?5
           THEN ?7 -- computed endDate + duration from existing end_date
           ELSE excluded.end_date
         END,
         updated_at = excluded.updated_at
       ```
     - Statement 4: `UPDATE users SET tier = ?1, updated_at = ?2 WHERE clerk_id = ?3`
  4. Sau khi `db.batch()` thành công: gọi `PAYMENT_SESSION_DO.markPaid(...)` (best-effort `try/catch`) và đẩy event `payment.receipt` vào `EVENTS_QUEUE`.

### 2.3. Clerk Webhook (`/clerk-webhook`), `EVENTS_QUEUE` (20/5s) & `TrackingStats` Streaming (`< 5 MB`)
- **`POST /clerk-webhook`:** Truyền thẳng **`c.req.raw`** (chưa gọi `.json()`) vào `verifyWebhook(c.req.raw, { signingSecret: c.env.CLERK_WEBHOOK_SECRET })`. Upsert `users` (`ON CONFLICT(clerk_id) DO UPDATE`) & `leaderboard_user_identities`, đẩy Discord welcome notification qua `EVENTS_QUEUE`.
- **`EVENTS_QUEUE` + `EVENTS_DLQ` (`wrangler.toml`):**
  - `max_batch_size = 20`, `max_batch_timeout = 5`, `max_retries = 5`, `dead_letter_queue = "writebuddy-events-dlq-prod"`.
  - Consumer gom các thao tác ghi D1 của batch (tối đa 20 msg) vào **`1 db.batch()`** (Ruling #1 — giảm single-writer contention).
  - **`payment-receipt-handler.ts`:** Gọi Resend kèm header **`Idempotency-Key: payment-receipt:${orderId}`**; bắt lỗi 4xx vĩnh viễn để log/ack, nhưng **rethrow mọi lỗi transient (429/5xx/network)** để Queue retry và đẩy sang `EVENTS_DLQ` nếu cạn retries.
  - **`tracking-stream.ts` (`Binding Ruling #4`):**
    - Xóa bỏ hoàn toàn `recomputeInFlight` in-memory `Map`; dedupe `userId` ngay trên batch 20 messages của `EVENTS_QUEUE`.
    - Đọc dữ liệu theo **keyset pagination `LIMIT 200`** (`WHERE user_id = ?1 AND (graded_at > ?2 OR (graded_at = ?2 AND id > ?3)) ORDER BY graded_at ASC, id ASC LIMIT 200`), **CHỈ `SELECT id, overall_band, tr_band, cc_band, lr_band, gr_band, error_summary_json, graded_at`** (**KHÔNG** nạp `result_json`!).
    - Cộng dồn streaming (`bandHistory` giữ ring buffer 100 cuối, `criteriaProgress` giữ 5 cuối, `errorBreakdown`, `criterionErrorBreakdown`) → đỉnh RAM **`< 5 MB`** ngay cả với user có 10.000 bài viết.
- **0 Cron Triggers (`Binding Ruling #3`):** Xác nhận `apps/api-worker/wrangler.toml` **không có** block `[triggers] crons` và `src/index.ts` **không** export `scheduled()`.

---

## 3. Disjoint File Ownership (Phase 01 — Mọi file mới `< 200 LOC`)

| Track | Chủ sở hữu | File độc quyền | Cấm chạm |
| :--- | :--- | :--- | :--- |
| **P1-Track-A** | `Fullstack Dev` | `apps/api-worker/src/middleware/{error-handler,d1-mode,clerk-auth,optional-auth,cors-headers}.ts`; `src/routes/public/{health-version,writing-questions,leaderboard,vocabulary,email-leads}.ts`; `src/routes/user/{user-settings,onboarding,submissions,shared-submissions,feedback,tracking,telemetry,quota}.ts`; `src/services/{leaderboard-sql,leaderboard-cache,submission-queries,lazy-subscription,quota-atomic,email-leads-service}.ts`; `test/{public-routes,leaderboard-sql,user-routes,lazy-expiry,quota-atomic}.test.ts` | `routes/payment/*`, `routes/webhooks/*`, `durable-objects/*`, `queues/*`, `apps/web/*` |
| **P1-Track-B** | `Fullstack Dev` | `apps/api-worker/src/durable-objects/payment-session-do.ts`; `src/services/{payment-service,payment-state-machine,subscription-service,resend-client,tracking-stream}.ts`; `src/routes/payment/{orders,sepay-webhook,subscription}.ts`; `src/routes/webhooks/clerk-webhook.ts`; `src/queues/{events-consumer,payment-receipt-handler,tracking-handler}.ts`; `test/{payment-state-machine,payment-session-do,sepay-grace-24h,clerk-webhook,tracking-stream-ram}.test.ts`; cập nhật cuối pha `src/index.ts` & `wrangler.toml` | `routes/public/*`, `routes/user/*`, `packages/*`, `apps/web/*` |
| **QA & Review** | `Tester`, `Code Reviewer` | `plans/261219-1531-backend-api-hono-d1-rewrite/reports/{qa,review}-phase-01.md` | Chỉ đọc mã nguồn |

---

## 4. Ma trận Kiểm thử Phase 01 (`@cloudflare/vitest-plugin`)

| Ca kiểm thử | File test (`apps/api-worker/test/`) | Điều kiện PASS đo lường được |
| :--- | :--- | :--- |
| **SQLite `most_improved` & Ranking Parity** | `leaderboard-sql.test.ts` | 1 user có chuỗi điểm `[5.0, 6.5, 7.5]` cùng timestamp trả `improvement = 2.5` (không bị bug `CURRENT ROW` trả `0.0`); `currentUser.rank` khớp tuyệt đối với vị trí trong `data[]` khi có hòa điểm (`metric DESC, total_submissions DESC, user_id ASC`). |
| **Read Replication Policy** | `public-routes.test.ts`, `user-routes.test.ts` | Spy `env.DB.withSession`: đúng 3 public read dùng `first-unconstrained`; 100% route authenticated/mutating/webhook dùng `first-primary`; 0 header `x-d1-bookmark` xuất hiện trong response. |
| **Lazy Expiry Pure Read (0-Write)** | `lazy-expiry.test.ts` | `GET /subscription` và `GET /quota` trên user có `end_date <= now` trả `tier: 'free', status: 'expired'` với **`0` lệnh SQL write**; user `status = 'cancelled'` có `end_date > now` vẫn giữ `isPro: true`. |
| **Atomic Quota Race Condition** | `quota-atomic.test.ts` | Bắn đồng thời 10 request khi quota còn 2 lượt → đúng 2 thành công (`200`), 8 nhận `429` kèm đủ 3 `X-RateLimit-*` headers; `count` không bao giờ vượt trần. |
| **VietQR Trễ 14:50 → 15:30 & Crash-Replay** | `sepay-grace-24h.test.ts`, `payment-state-machine.test.ts` | (1) Đơn tạo 14:50 (`expires_at = 15:05`), webhook đến 15:30 (`status = 'pending'` hoặc `'expired'`) → kích hoạt Pro thành công.<br>(2) Đơn `cancelled` khớp `order_code` & `amount` (chưa có `completed` 24h) → kích hoạt; đã có `completed` 24h → `manual_review`.<br>(3) Mô phỏng crash sau `INSERT transactions (status='received')` → replay cùng `sepay_id` kích hoạt thành công trong `1 db.batch()`.<br>(4) Replay lần 3 khi đã `activated` → trả `200`, không cộng dồn thời hạn lần 2. |
| **`PaymentSessionDO` & Svix `c.req.raw`** | `payment-session-do.test.ts`, `clerk-webhook.test.ts` | SSE nhận event `completed` sau `markPaid()`; `alarm()` sau 16m gửi timeout UX & đóng stream; `/clerk-webhook` xác thực chữ ký Svix thật (`200`) và từ chối payload bị sửa 1 byte (`401`). |
| **`TrackingStats` Streaming RAM `< 5 MB`** | `tracking-stream-ram.test.ts` | Seed 1.200 dòng `grading_results` (mỗi `result_json` ~40 KB = 48 MB tổng) cho 1 user → consumer đọc theo keyset `LIMIT 200` bỏ `result_json`, tính đúng `bandHistory` (100 cuối), `criteriaProgress` (5 cuối) với 0 OOM và truy vấn không chạm cột `result_json`. |

---

## 5. Failure Modes & Kế hoạch Rollback

| Failure Mode | Dấu hiệu nhận diện | Cách khắc phục / Rollback |
| :--- | :--- | :--- |
| **FM-05: Stale read trên tài khoản vừa thanh toán/đổi cài đặt** | User gọi `GET /subscription` ngay sau SePay webhook nhưng thấy `free`. | Xác minh `d1-mode.ts` bắt buộc `first-primary` cho mọi route authenticated & webhook; tuyệt đối không thêm route user vào danh sách `first-unconstrained`. |
| **FM-06: `EVENTS_QUEUE` gây lock contention trên D1 Primary `apac`** | Tăng thời gian xử lý queue hoặc `D1_ERROR: database is locked`. | Giữ `max_batch_size = 20, max_batch_timeout = 5` và gom toàn bộ writes của 1 batch vào `1 db.batch()`; giảm ghi thừa từ `GET` (tuân thủ 0-write lazy expiry). |
| **FM-07: Resend rate limit 429 làm mất biên lai thanh toán** | Message bị ack mà email chưa gửi. | Bắt buộc rethrow lỗi 429/5xx trong `payment-receipt-handler.ts`, gắn `Idempotency-Key`, và kiểm tra `EVENTS_DLQ` có cảnh báo Sentry. |
| **FM-08: Staging deploy lỗi ở Phase 01** | Test smoke trên Staging D1 fail. | Phase 01 **chưa chạm Production**; rollback đơn giản bằng `wrangler rollback --env staging` hoặc revert PR trên nhánh staging. |

---

## 6. Exit Checklist (Gate 1 & Gate 2 Phần Core — Bắt buộc PASS Trước Phase 02)

- [ ] Toàn bộ 5 Public Controllers + 8 User Controllers + Payment/Subscription/Clerk Webhooks chạy xanh trên `workerd` và Staging D1 (`apac`).
- [ ] Xác nhận `wrangler.toml` có **`0` `[triggers] crons`** và `0` `scheduled()` handler.
- [ ] Toàn bộ test `leaderboard-sql`, `lazy-expiry` (0-write `GET`), `quota-atomic`, `sepay-grace-24h`, `payment-state-machine`, `payment-session-do`, `clerk-webhook`, `tracking-stream-ram` PASS 100%.
- [ ] `Tester (WriteBuddy)` ký `reports/qa-phase-01.md` và `Code Reviewer (WriteBuddy)` ký `reports/review-phase-01.md` (0 file `>= 200 LOC`).
