---
title: "Phase 02: Wave 3 — Cắt Atomic Payment, PaymentSessionDO, Webhooks, Queues & 4 Cron Triggers UTC"
phase: 2
status: pending
effort: 5-7d
depends_on: [phase-01-wave1-2-edge-router-public-user]
gates: [Gate 2 (Atomic Wave 3, checkout.tsx, DISABLE_SCHEDULERS, 4 UTC Crons), Gate 3 (Payment state machine & Queue idempotency)]
created: 2026-12-19
---

# Phase 02: Wave 3 — Cắt Atomic Payment, `PaymentSessionDO`, Webhooks, Queues & Đủ 4 Cron Triggers UTC

- **Mục tiêu:**
  1. Vá dứt điểm **3 bug SSE** trong `apps/web/src/routes/_fullscreen/checkout.tsx` và deploy `apps/web` lên production **TRƯỚC** Wave 3.
  2. Xây dựng **`PaymentSessionDO`** (`idFromName(orderId)` SSE + heartbeat 25s + `setAlarm(16m)`), nâng cấp `transactions` sang state machine **`received → activated`** (đóng bug mất kích hoạt Pro âm thầm khi retry dính `11000`), và đưa `sendPaymentReceipt` lên **Cloudflare Queues (`EVENTS_QUEUE` + `EVENTS_DLQ`)** kèm **Resend `Idempotency-Key`** + rethrow lỗi transient.
  3. Port `/clerk-webhook` (Svix đọc `c.req.raw` nguyên vẹn byte-for-byte) và **đủ 4 Cron Triggers theo UTC tường minh** (`* * * * *`, **`5 17 * * *`**, **`30 17 * * *`**, **`0 2 * * *`**) với `startOfVietnamDayUtc(now)` + `cron_locks` + loại bỏ `.toArray()` unbounded ở `subscription.service.ts:120-137`.
  4. Thực thi **Playbook cắt Atomic Wave 3 (~2 phút maintenance)** sau khi bật **`DISABLE_SCHEDULERS=true`** trên VPS, và kiểm chứng bằng **1 giao dịch QR thật**.
- **Thời lượng dự kiến:** 5–7 ngày *(2 track dev chạy song song; bắt buộc deploy P2-Track-A lên web prod trước khi cắt Wave 3)*.
- **Phụ thuộc:** [phase-01-wave1-2-edge-router-public-user.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-01-wave1-2-edge-router-public-user.md) đã PASS & ổn định 24h.

---

## 1. Phân quyền Sở hữu File Độc quyền (2 Track Song Song, `< 200 LOC`/File Mới)

| Track | Vai trò | Danh sách file ĐỘC QUYỀN | Ràng buộc biên giới |
| :--- | :--- | :--- | :--- |
| **P2-Track-A** *(Vá 3 bug SSE ở `apps/web`)* | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/web/src/app/checkout-order-stream.ts` *(~135 LOC)*<br>• **TẠO:** `apps/web/test/checkout-order-stream.test.ts` *(~155 LOC)*<br>• **SỬA:** `apps/web/src/routes/_fullscreen/checkout.tsx` | Chỉ chạm 3 file trên trong `apps/web/`. **Bắt buộc deploy lên prod TRƯỚC ngày cắt Wave 3.** |
| **P2-Track-B** *(Wave 3 Payment DO, State Machine, Queues, Webhooks, 4 UTC Crons)* | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/src/durable-objects/payment-session-do.ts` *(~165 LOC)*<br>• **TẠO:** `apps/api-worker/src/services/{payment-state-machine,payment-service,subscription-service,resend-client}.ts` *(mỗi file `< 185 LOC`)*<br>• **TẠO:** `apps/api-worker/src/routes/payment/{orders,sepay-webhook,subscription}.ts` *(mỗi file `< 160 LOC`)*<br>• **TẠO:** `apps/api-worker/src/routes/webhooks/clerk-webhook.ts` *(~145 LOC)*<br>• **TẠO:** `apps/api-worker/src/queues/{events-consumer,payment-receipt-handler}.ts` *(mỗi file `< 150 LOC`)*<br>• **TẠO:** `apps/api-worker/src/crons/{vn-time,cron-lock,expire-orders,subscription-lifecycle,scheduler}.ts` *(mỗi file `< 155 LOC`)*<br>• **TẠO:** `apps/api-worker/test/{payment-state-machine,payment-session-do,clerk-webhook,crons-utc}.test.ts` *(mỗi file `< 190 LOC`)*<br>• **SỬA:** `apps/api-worker/src/index.ts`, `apps/api-worker/wrangler.toml` *(thêm `PAYMENT_SESSION_DO`, `EVENTS_QUEUE`/`DLQ`, 4 UTC Crons)* | Mọi file mới `< 200 LOC`. Cấm chạm `apps/web/*`, `deploy/*`, `apps/api/*`. |
| **QA & Review** | `Tester` & `Code Reviewer` | `plans/261219-0454-backend-api-hono-workers-rewrite/reports/qa-phase-02.md` & `review-phase-02.md` | **Read-only** với mã nguồn. |

---

## 2. Bước 2.1 — P2-Track-A: Vá Đủ 3 Bug SSE ở `checkout.tsx` (TRƯỚC Wave 3)

Tách logic stream khỏi `apps/web/src/routes/_fullscreen/checkout.tsx` sang helper `apps/web/src/app/checkout-order-stream.ts` (~135 LOC) sửa triệt để 3 lỗi đã phát hiện tại `checkout.tsx#L62-L109`:

1. **Bug #1 — Thiếu kiểm tra `!res.ok`:** Nếu server trả `503`/`500`/`401`, lập tức `throw new Error('SSE_HTTP_' + res.status)` để rơi vào nhánh fallback polling (`<= 5s`).
2. **Bug #2 — Premature `done: true` gây treo màn hình QR mãi mãi:** Khi vòng đọc `reader.read()` kết thúc (`done === true`) mà **chưa** nhận sự kiện terminal (`payment_confirmed`, `expired`, `cancelled`), **BẮT BUỘC** tự động chuyển sang polling `GET /payment/orders/:id` mỗi 3 giây cho đến khi terminal hoặc quá 16 phút.
3. **Bug #3 — Cắt đôi chunk TCP / UTF-8:** Dùng `decoder.decode(value, { stream: true })` kết hợp `lineBuffer` tích lũy phần dư chưa có `\n` giữa các chunk (flush `decoder.decode()` khi `done`).

- **Kiểm chứng & Deploy sớm:**
  ```bash
  pnpm --filter @writebuddy/web test -- checkout-order-stream
  pnpm run deploy:web
  ```
  Xác nhận `checkout.tsx` mới hoạt động mượt trên VPS NestJS hiện tại (tương thích 100% trước khi cắt Wave 3).

---

## 3. Bước 2.2 — P2-Track-B: `PaymentSessionDO` & State Machine `received → activated`

### 3.1. `PaymentSessionDO` (`apps/api-worker/src/durable-objects/payment-session-do.ts`, ~165 LOC)
- **Khóa định danh bắt buộc:** `env.PAYMENT_SESSION_DO.idFromName(orderId)` (trùng `orders._id.toHexString()`, **không** dùng `orderCode`).
- **Luồng `GET /payment/orders/:id/stream`:**
  1. Hono xác thực Clerk JWT + kiểm tra ownership `orders` (`{ _id, userId }`). Nếu đơn đã ở trạng thái terminal (`completed`/`expired`/`cancelled`), trả ngay 1 SSE frame rồi đóng (0 chạm DO).
  2. Nếu `pending`: gọi `stub.subscribe()` mở `TransformStream` SSE.
  3. **Chống race condition:** Ngay sau khi gắn writer vào `Set` trong DO, re-check DB 1 lần (`getOrderStatus(orderId)`). Nếu đã `completed` trong lúc mở stream → đẩy ngay `payment_confirmed` và đóng.
  4. **Heartbeat & Alarm chống rò rỉ DO duration:**
     - Gửi `: keepalive\n\n` mỗi `25_000 ms`.
     - Đặt **`await this.ctx.storage.setAlarm(Date.now() + 16 * 60_000)`** (order TTL 15 phút + 1 phút đệm). Khi `alarm()` chạy → đẩy `data: {"event":"timeout"}\n\n`, đóng mọi writers và giải phóng bộ nhớ DO.
- **RPC `publishCompleted({ orderId, userId })`:** Khi SePay webhook hoàn tất kích hoạt Pro, gọi `stub.publishCompleted(...)` trong `try/catch` (best-effort — không làm fail webhook nếu user đã đóng tab). DO phát `data: {"event":"payment_confirmed","orderId":...,"userId":...}\n\n`, xóa alarm (`deleteAlarm()`) và đóng toàn bộ writers.

### 3.2. State Machine `transactions` (`received → activated`) — Vá Bug Mất Tiền (Binding Ruling #4)
Đóng dứt điểm bug tại [payment.service.ts#L111-L141](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment.service.ts#L111-L141) (nơi Worker crash sau khi insert `sepayId` khiến retry bị `11000` trả `{ success: true }` và **mất kích hoạt Pro vĩnh viễn**):

```text
[SePay Webhook] -> Verify Apikey (fail-closed, SHA-256 + crypto.subtle.timingSafeEqual)
  │
  ▼
1. Upsert/Insert `transactions` theo `sepayId` với `processingStatus: 'received'`
   ├── Nếu duplicateKey (`{ ok: false, duplicateKey: true }`):
   │     Đọc lại `transactions.findOne({ sepayId })`:
   │     ├── processingStatus === 'activated' | 'ignored' -> trả 200 { success: true } (idempotent thật sự)
   │     └── processingStatus === 'received'              -> TIẾP TỤC chạy từ Bước 2 (phục hồi crash!)
   └── Nếu insert mới thành công -> sang Bước 2
  │
  ▼
2. Tìm `orderCode` (nếu không khớp -> update `processingStatus: 'ignored'`, trả 200)
   Tìm & cập nhật `orders`:
   - `findOneAndUpdate({ orderCode, status: 'pending', amount: { $lte: transferAmount } }, { $set: { status: 'completed', completedAt: now, sepayId } })`
   - Nếu không match (do retry sau khi order đã chuyển `completed` bởi chính `sepayId` này) -> đọc `orders.findOne({ orderCode, sepayId })`; nếu cũng không có -> mark `ignored`, trả 200.
  │
  ▼
3. Gắn `{ userId, orderId, orderCode }` vào `transactions`
4. Gọi `subscriptionService.activate(order.userId, order.tier, order.period, { sourceOrderId: order._id })` (idempotent theo `sourceOrderId` — không cộng dồn 2 lần thời hạn nếu retry!)
5. Đánh dấu `transactions.updateOne({ sepayId }, { $set: { processingStatus: 'activated', activatedAt: now } })`
6. Best-effort `stub.publishCompleted(...)` & đẩy `{ type: 'payment.receipt', sepayId, orderId, userId, ... }` vào `env.EVENTS_QUEUE`
```

---

## 4. Bước 2.3 — Cloudflare Queues (`EVENTS_QUEUE` + DLQ) & Svix `/clerk-webhook`

### 4.1. `EVENTS_QUEUE` + `EVENTS_DLQ` (`apps/api-worker/src/queues/payment-receipt-handler.ts`)
- Thay thế hoàn toàn `.catch(() => {})` tại `payment.service.ts:153` bằng `await env.EVENTS_QUEUE.send({ type: 'payment.receipt', sepayId, orderId, userId, amount, orderCode, tier, period })`.
- **Resend `Idempotency-Key` bắt buộc:** Gọi Resend API kèm header `Idempotency-Key: payment-receipt-${msg.orderId}` → retry không bao giờ gửi trùng biên lai.
- **Rethrow lỗi transient:** Trong `queue(batch, env)` consumer, mọi lỗi mạng / HTTP `429` / `5xx` từ Resend hoặc Mongo RPC **PHẢI gọi `message.retry()` (hoặc rethrow)** — cấm nuốt lỗi bằng `catch` để Cloudflare Queues retry có backoff và đẩy vào **`writebuddy-events-dlq-prod`** sau 5 lần thất bại. Chỉ `message.ack()` khi gửi thành công hoặc lỗi vĩnh viễn (`4xx` email không tồn tại sau khi log Sentry).

### 4.2. `/clerk-webhook` (`apps/api-worker/src/routes/webhooks/clerk-webhook.ts`, ~145 LOC)
- **Raw Body Invariant:** Truyền trực tiếp `c.req.raw` vào `verifyWebhook(c.req.raw, { signingSecret: c.env.CLERK_WEBHOOK_SECRET })` từ `@clerk/backend/webhooks` **trước** bất kỳ middleware nào chạm body.
- Giữ nguyên logic đồng bộ `users` trên Atlas và gửi thông báo đăng ký mới tới `DISCORD_WEBHOOK_URL` (không chặn response webhook quá 5s).

---

## 5. Bước 2.4 — Đủ 4 Cron Triggers UTC, `startOfVietnamDayUtc`, `cron_locks` & Bỏ `.toArray()` Unbounded

### 5.1. Bảng Ánh xạ Đủ 4 Cron Triggers sang UTC Tường minh (Binding Ruling #4)
Sau khi đối chiếu `TZ` VPS từ Pre-flight #3, khai báo cứng 4 cron trong `apps/api-worker/wrangler.toml` theo **100% UTC** (Việt Nam `UTC+7` không DST):

| Cron Expression (UTC) | Giờ Việt Nam (UTC+7) | Job tương ứng | Ghi chú Kỹ thuật Bắt buộc |
| :--- | :---: | :--- | :--- |
| **`* * * * *`** | Mỗi phút | `expireOrders` (`expire-orders.ts`) | `orders.updateMany({ status: 'pending', expiresAt: { $lte: now } }, { $set: { status: 'expired' } })` |
| **`5 17 * * *`** | **00:05 VN** | `handleExpiry` (`subscription-lifecycle.ts`) | Gọi `downgradeExpired()` theo **batch cursor `limit: 200`** (không `.toArray()` unbounded) |
| **`30 17 * * *`** | **00:30 VN** | `handleReconcile` (`subscription-lifecycle.ts`) | **Loại bỏ `.toArray()` unbounded + N+1 `findOne`** tại `subscription.service.ts:120-137`: dùng phân trang `_id > lastId` (`limit: 200`) + `$in` lookup batch 200 `userId`/lượt |
| **`0 2 * * *`** | **09:00 VN** | `handleReminders` (`subscription-lifecycle.ts`) | Thay `today.setHours(0,0,0,0)` lệch 7 giờ bằng **`startOfVietnamDayUtc(now)`**; gửi email qua `Resend` kèm `Idempotency-Key: renewal-${sub._id}-${vnDateKey}` |

### 5.2. Helper `startOfVietnamDayUtc(now)` & `cron_locks` (`crons/vn-time.ts` & `crons/cron-lock.ts`)
- **`startOfVietnamDayUtc(now: Date)`:** Tính chính xác 00:00:00 giờ `UTC+7` quy ra mốc `Date` UTC:
  ```ts
  const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
  export function startOfVietnamDayUtc(now = new Date()): Date {
    const shifted = new Date(now.getTime() + VN_OFFSET_MS);
    shifted.setUTCHours(0, 0, 0, 0);
    return new Date(shifted.getTime() - VN_OFFSET_MS);
  }
  ```
- **Chống chạy trùng bằng `cron_locks`:** Trước khi chạy bất kỳ cron ngày nào (`handleExpiry`, `handleReconcile`, `handleReminders`), `insertOne({ jobKey, bucket: vnDateKey, lockedAt: now })` vào collection `cron_locks` (unique index `{ jobKey: 1, bucket: 1 }`, TTL 7 ngày). Nếu nhận `{ ok: false, duplicateKey: true }` → skip an toàn (triệt tiêu hoàn toàn nguy cơ TOCTOU gửi đôi email).
- **Kill-switch `CRONS_ENABLED`:** Cho phép tắt tức thì toàn bộ CF Cron Triggers bằng `wrangler secret`/`vars` khi cần rollback về VPS mà không có cửa sổ chạy trùng.

---

## 6. Bước 2.5 — Playbook Cắt Atomic Wave 3 (~2 Phút Maintenance) & Test QR Thật

> **Bắt buộc CẮT ATOMIC (Binding Ruling #4):** Không bao giờ tách `POST /payment/webhook/sepay` (Hono) khỏi `GET /payment/orders/:id/stream` (VPS RAM) vì `PaymentEventService` trên VPS không chia sẻ bộ nhớ với `PaymentSessionDO`.

### Trình tự 6 Bước (Chọn Khung Thấp Điểm 03:00 Giờ VN)
1. **Điều kiện tiên quyết (T-1 ngày):**
   - `apps/web` chứa bản vá 3 bug SSE `checkout.tsx` (P2-Track-A) đã live trên production.
   - Toàn bộ `@cloudflare/vitest-plugin` tests (`payment-state-machine`, `payment-session-do`, `clerk-webhook`, `crons-utc`) PASS 100%; Svix live replay PASS trên Staging.
2. **T-15m — Kiểm tra đơn hàng đang chờ:**
   - Xác nhận `orders.countDocuments({ status: 'pending', expiresAt: { $gt: new Date() } }) === 0` (hoặc khóa tạm `POST /payment/orders` chờ về 0).
3. **T-0 — Bật Maintenance `scope: "all"` (~2 phút):**
   - Bật `MAINTENANCE_MODE=true` trên `writebuddy-maintenance`, chờ `~30–60s` để request cũ kết thúc.
4. **Tắt Scheduler VPS TRƯỚC khi bật CF Cron Triggers:**
   - Trên VPS `116.118.9.81`: đặt **`DISABLE_SCHEDULERS=true`** trong `/opt/writebuddy/.env` và `docker compose up -d api`.
   - Kiểm tra log VPS xác nhận `ScheduleModule` **không** khởi chạy (0 dòng `ExpireOrdersScheduler`).
   - Deploy `apps/api-worker` Wave 3 (`CRONS_ENABLED=true`, 4 UTC Crons, `PaymentSessionDO`, `EVENTS_QUEUE` + `EVENTS_DLQ`).
5. **1 Lệnh KV Atomic chuyển toàn bộ Wave 3:**
   - Cập nhật **1 lần duy nhất** KV `ROUTE_MIGRATION_MAP` chuyển đồng thời:
     - `/payment/*` (orders, cancel, stream, `/payment/webhook/sepay`) → `hono`
     - `/subscription/*` → `hono`
     - `/clerk-webhook` → `hono`
     - Giữ nguyên rule `POST /sepay-payment` → `block_410`.
6. **Tắt Maintenance & Kiểm chứng Giao dịch QR Thật:**
   - Tắt `MAINTENANCE_MODE=false`.
   - Thực hiện **1 giao dịch QR thật** (tài khoản test nội bộ) trên `https://writebuddy.io.vn/checkout`:
     - Xác nhận màn hình QR nhận tức thì sự kiện `payment_confirmed` qua `PaymentSessionDO` SSE (`< 3s` sau khi SePay gọi webhook).
     - Xác nhận `transactions` chuyển `received → activated`, `subscriptions` kích hoạt đúng gói Pro.
     - Xác nhận nhận **đúng 1 email biên lai** từ Resend qua `EVENTS_QUEUE` (0 message trong DLQ).
     - Xác nhận log Cloudflare Cron `expireOrders` chạy đúng mỗi phút và `clerk-webhook` replay Svix trả `200` (chữ ký sai trả `401`).

---

## 7. Failure Modes, Edge Cases & Rollback Wave 3 (`< 60 giây`)

| Failure Mode | Tác động | Cách phòng ngừa & Xử lý |
| :--- | :--- | :--- |
| Worker crash giữa chừng sau `insertOne(sepayId)` trước `activate()` | Trước đây: mất tiền âm thầm (`11000`). Nay: **được phục hồi tự động** | State machine `received → activated` tiếp tục kích hoạt ở lần SePay auto-retry tiếp theo. |
| VPS và Cloudflare cùng chạy 4 cron | Gửi đôi email nhắc gia hạn | Bắt buộc đặt `DISABLE_SCHEDULERS=true` trên VPS **TRƯỚC** khi bật CF Cron + `cron_locks` unique `{ jobKey, bucket }`. |
| User đóng tab checkout hoặc mạng rớt khi đang chờ QR | DO giữ kết nối rò rỉ duration hoặc UI đứng im | DO tự đóng sau `setAlarm(16m)`; `checkout.tsx` tự fallback polling `<= 5s` khi `!res.ok` hoặc premature `done`. |
| **Rollback khẩn cấp Wave 3 (`< 60s`)** | Lỗi thanh toán/Svix sau cutover | 1. Bật `MAINTENANCE_MODE=true` (30s).<br>2. Xóa **đồng thời** toàn bộ rule Wave 3 khỏi KV `ROUTE_MIGRATION_MAP`.<br>3. Đặt `CRONS_ENABLED=false` trên Worker rồi đặt `DISABLE_SCHEDULERS=false` + reload VPS.<br>4. Tắt `MAINTENANCE_MODE=false`. **0 mất dữ liệu** (chung Atlas). |

---

## 8. Tiêu chí Hoàn thành Phase 02 (Exit Checklist)

- [ ] 3 bug SSE ở `checkout.tsx` đã vá, test PASS (`checkout-order-stream.test.ts`), và live trên `apps/web` **TRƯỚC** cắt Wave 3.
- [ ] `@cloudflare/vitest-plugin` PASS 100% cho `PaymentSessionDO` (`idFromName(orderId)` + `setAlarm(16m)`), state machine `received → activated`, Svix `c.req.raw`, `EVENTS_QUEUE` + `EVENTS_DLQ` (Resend `Idempotency-Key` + rethrow transient), và đủ 4 UTC Crons + `startOfVietnamDayUtc` + `cron_locks`.
- [ ] `DISABLE_SCHEDULERS=true` đã kích hoạt và xác nhận trên VPS **TRƯỚC** khi bật CF Cron Triggers.
- [ ] Giao dịch QR thật trên Production PASS trọn vẹn: SSE realtime + Pro activated + đúng 1 email biên lai + 0 DLQ (**Gate 2** & **Gate 3**).
