---
title: "Phase 00: Pre-flight, Vá P0 SePay & Edge Gateway, Tách packages/domain, Xây packages/db-d1 & Gate 0 D1 POC"
description: "Hoàn thành Pre-flight 7 mục (gồm đo bsonSize > 1.8 MB trên VPS mongo:7 & xác nhận URL SePay prod), PR #1 vá P0 xóa sepay-public-webhook.controller.ts + nâng cấp deploy/maintenance (410 /sepay-payment, Unified CORS 5 headers, [[ratelimits]]), tách 76 file pure TS sang packages/domain, xây packages/db-d1 (~28 bảng STRICT, UTC 24-char, CI migration linter, batchInsertD1, isD1UniqueConstraintError), dựng khung apps/api-worker + @cloudflare/vitest-plugin và vượt Gate 0 D1 POC trên Staging D1 (apac)."
status: in_progress
priority: P1
effort: 5-7d
phase: 00
depends_on: []
tags: [phase-00, preflight, security-p0, domain, db-d1, drizzle, vitest-plugin, gate-0-poc]
created: 2026-12-19
---

# Phase 00: Pre-flight, Vá P0 SePay & Edge Gateway, `packages/domain`, `packages/db-d1` & Gate 0 D1 POC

- **Kế hoạch mẹ:** [plan.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/plan.md)
- **Phán quyết áp dụng:** **Binding Ruling #1** (Schema D1 `STRICT`, tách bảng chống 2 MB/row, timestamp UTC 24 ký tự, CI migration linter, `batchInsertD1`, `isD1UniqueConstraintError`), **Ruling #2** (`withSession` không có `x-d1-bookmark` ở CORS), **Ruling #5** (PR #1 vá P0 & Edge `410 /sepay-payment`).
- **Mục tiêu kết thúc pha:** Đóng cửa lỗ hổng P0 nạp tiền trên Production ngay lập tức, tách sạch lõi domain thuần TS, chốt cứng schema D1 `STRICT` + bộ migration Drizzle sạch linter, và xác minh **Gate 0 D1 POC** chạy xanh trên `workerd` thật + Staging D1 (`apac`) trước khi port bất kỳ route nghiệp vụ nào.

---

## 1. Pre-flight 7 Mục Bắt buộc (Chạy Chỉ đọc Trước Khi Sửa Code)

| # | Hạng mục kiểm chứng | Cách thực hiện & Lệnh cụ thể | Tiêu chí PASS & Tác động nếu phát hiện lệch |
| :-: | :--- | :--- | :--- |
| **PF-1** | **Đo `bsonSize` lớn nhất trên VPS `mongo:7` (Chống trần 2 MB/row D1)** | Chạy lệnh `mongosh` read-only trên VPS `116.118.9.81` lặp qua 23 collections tính `max(Object.bsonsize(doc))` & đếm số doc `> 1_800_000` bytes (đặc biệt `writing_questions`, `grading_results`, `user_progress_stats`, `crawl_runs`). | **100% docs sau khi tách bảng phụ `<= 1.8 MB`**. Nếu `writing_questions.rawPayload` vượt `1.8 MB` → chốt lưu `raw_payload_r2_key` trên R2 thay vì cột `raw_payload_json` trong `writing_question_raw_payloads`. |
| **PF-2** | **Xác nhận URL & Auth trên Dashboard SePay Production** | Kiểm tra trực tiếp cấu hình Webhook trên SePay Dashboard (không đoán) và đối chiếu log Caddy VPS 7 ngày gần nhất. | Xác nhận SePay gọi đúng **`POST https://api.writebuddy.io.vn/payment/webhook/sepay`** với header `Authorization: Apikey <SEPAY_WEBHOOK_KEY>` (không có tiền tố `/api`) và **0 traffic hợp lệ** gọi `POST /sepay-payment`. |
| **PF-3** | **Xác nhận `SEPAY_WEBHOOK_KEY`, `ADMIN_USER_IDS`, `CONTENT_EDITOR_USER_IDS`** | Đối chiếu biến môi trường `.env` trên VPS (chỉ kiểm tra tồn tại & độ dài, không in secret ra log). | Tất cả đều khác rỗng, đủ mạnh để kích hoạt chế độ fail-closed `401`/`403` mà không cắt nhầm webhook hay quyền admin hiện tại. |
| **PF-4** | **Kiểm tra dung lượng 2 bảng không TTL (`telemetry_wait_events`, `user_daily_quotas`)** | Đếm `countDocuments()` & `storageSize` 2 collections trên VPS `mongo:7` + tốc độ tăng 7 ngày gần nhất. | Xác định baseline tăng trưởng hàng ngày để cài ngưỡng cảnh báo Phase 04 (`telemetry_wait_events < 500k rows / ~250 MB`, DB `< 2 GB`). |
| **PF-5** | **Xác nhận R2 Bucket & Quyền S3 API (`aws4fetch`)** | Kiểm tra tên bucket R2 production/staging, cài R2 Lifecycle Rule tự xóa sau **24 giờ** cho prefix `tmp/grading-uploads/`, kiểm tra R2 scoped Access Key (chỉ quyền `Object Read & Write` trên đúng bucket). | Presigned PUT `aws4fetch` upload + download thành công trên staging bucket; Lifecycle Rule 24h ở trạng thái Active. |
| **PF-6** | **Kiểm tra OpenAI Files API / R2 URL qua `OPENAI_BASE_URL` & `OPENAI_VISION_BASE_URL`** | Chạy probe 1 ảnh PNG + 1 PDF nhỏ với đúng `OPENAI_BASE_URL` / `OPENAI_VISION_BASE_URL` đang dùng trên production. | Xác nhận endpoint OpenAI/proxy thực tế hỗ trợ stream file lên Files API hoặc tải từ R2 signed URL (tránh phát hiện muộn ở Phase 02). |
| **PF-7** | **Xác nhận Cloudflare D1 `apac`, `MAINTENANCE_KV` & DNS `api.writebuddy.io.vn`** | Tạo sẵn 2 D1 databases với `--location apac`: `writebuddy-db-staging` và `writebuddy-db-prod` (bật Read Replication); kiểm tra `writebuddy-maintenance` đang đứng trước `api.writebuddy.io.vn/*` và `MAINTENANCE_KV` hoạt động. | `wrangler d1 info writebuddy-db-staging` báo primary region `APAC`; `curl -I https://api.writebuddy.io.vn/health` đi qua `writebuddy-maintenance`. |

---

## 2. Phân rã Công việc Song song (3 Track Disjoint Ownership)

### Track P0-A: PR #1 Vá P0 SePay, Tắt 4 Cron VPS & Nâng cấp `deploy/maintenance` Gateway
1. **Xóa lỗ hổng P0 trên NestJS VPS (merge & deploy ngay trước mọi việc khác):**
   - Xóa hoàn toàn `apps/api/src/payment/sepay-public-webhook.controller.ts` (đường dẫn `POST /sepay-payment` không xác thực).
   - Gỡ đăng ký controller này khỏi `apps/api/src/payment/payment.module.ts`.
   - Sửa `apps/api/src/payment/payment.controller.ts`: fail-closed **`401 Unauthorized`** nếu `SEPAY_WEBHOOK_KEY` rỗng hoặc sai chữ ký (so sánh hash SHA-256 + `timingSafeEqual`).
   - Viết unit test `apps/api/src/payment/payment.controller.test.ts` (`< 150 LOC`) phủ case thiếu key, sai key, đúng key `Apikey`.
1b. **Tắt mặc định toàn bộ 4 cron trên VPS & thêm Pure-Read Lazy Expiry (Owner duyệt 2026-12-19):**
   - `apps/api/src/app.module.ts`: chỉ nạp `ScheduleModule.forRoot()` và `SchedulerModule` khi `process.env.ENABLE_CRON_JOBS === 'true'` (mặc định `false` → tắt sạch 4 cron `expireOrders`, `handleExpiry`, `handleReconcile`, `handleReminders`; tách helper pure `isCronJobsEnabled(env)`).
   - Tạo `apps/api/src/subscription/subscription-effective.ts` (`< 60 LOC`): `resolveEffectiveSubscriptionRecord(sub, now)` — pure read `0` ghi DB; `status IN ('active','cancelled')` và `endDate <= now` → `effectiveStatus: 'expired'`, `effectiveTier: 'free'`; `cancelled` còn hạn giữ nguyên `sub.tier`.
   - `apps/api/src/subscription/subscription.service.ts`: bỏ `onModuleInit()` gọi `reconcileTierMismatch()`; dùng `resolveEffectiveSubscriptionRecord()` trong `getSubscription()`.
   - `apps/api/src/quota/quota.controller.ts` & `apps/api/src/admin/admin-users.service.ts` (`loadPlans`): đọc `subscriptions` làm nguồn sự thật duy nhất qua `resolveEffectiveSubscriptionRecord()`.
   - `apps/api/src/payment/payment.service.ts`: `getOrder()` & `getOrderStatus()` trả `'expired'` (pure read) nếu `status === 'pending' && expiresAt <= now`; **CẤM lọc `expiresAt > now`** trong `handleWebhook()` để không mất tiền khách chuyển khoản VietQR trễ.
2. **Nâng cấp Edge Gateway `deploy/maintenance` (1 nơi duy nhất quản lý CORS & chặn legacy):**
   - Tạo `deploy/maintenance/src/block-legacy-webhook.js` (`~55 LOC`): mọi request `POST /sepay-payment` trả ngay **`410 Gone`** tại Edge (không forward về VPS hay Hono).
   - Sửa `deploy/maintenance/src/http-headers.js`: chuẩn hóa **Unified CORS** (`credentials: true`, whitelist `CORS_ALLOW_ORIGINS`, cấm `*`):
     - `Access-Control-Allow-Headers`: `Authorization, Content-Type, Idempotency-Key, X-Maintenance-Bypass, ngrok-skip-browser-warning` (**TUYỆT ĐỐI KHÔNG** thêm `x-d1-bookmark` theo Ruling #2).
     - `Access-Control-Expose-Headers` đủ **5 headers**: `X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Limit, X-WriteBuddy-Maintenance, Retry-After`.
   - Tạo `deploy/maintenance/src/edge-rate-limit.js` (`~80 LOC`) & khai báo `[[ratelimits]]` trong `deploy/maintenance/wrangler.toml`:
     - `API_RATE_LIMITER`: `limit = 60, period = 60`
     - `AUTH_STRICT_LIMITER`: `limit = 15, period = 60` (áp cho `/email-leads`, `/shared-submissions/*/comments`, `/telemetry/wait-events`)
     - Miễn trừ rate limit cho `/payment/webhook/sepay`, `/clerk-webhook` và `/internal/*` (tuyến `/internal/*` có limiter riêng 60 rpm trong Hono Worker).
   - Chuẩn bị Service Binding `HONO_API` + biến KV `ACTIVE_BACKEND` (`vps` mặc định, chuyển `hono` lúc Big-Bang Cutover Phase 03) và giữ nguyên `rawBody` (không đọc body stream ở Gateway) + header `X-Maintenance-Bypass` cho E2E kiểm chứng trước mở traffic.

### Track P0-B: Tách 76 File Pure TS sang `packages/domain`
1. Khởi tạo workspace package `@writebuddy/domain` (`packages/domain/package.json`, `tsconfig.json` khớp `NodeNext` ESM như `packages/contracts`, `vitest.config.ts`).
2. Di chuyển **76 file pure TS** (~4.428+ LOC) đã kiểm kê từ `hono-portability-audit.md`:
   - `ielts-writing-framework/` (8 file — **chuyển `sample-source-identity.ts` từ `node:crypto` sang Web Crypto `crypto.subtle.digest('SHA-256', ...)`**).
   - `grading/` (13 file pure: prompt builders, validators, sanitizer, error normalization, rewrite cache, band scores).
   - `writing-questions/` (14 file pure: writing guide/sample prompts, echo detector, visual inventory, language/script checks).
   - Helpers pure từ `notification/`, `payment/`, `quota/`, `submissions/`, `telemetry/`, `vocabulary/`.
3. **Invariant bắt buộc:** Thêm test tĩnh xác nhận `0` import `@nestjs/*`, `mongodb`, `express`, `node:*`, `Buffer`, `process.env` trong toàn bộ `packages/domain/src/`.
4. Cập nhật `apps/api/package.json` thêm `"@writebuddy/domain": "workspace:*"` và đổi các file NestJS liên quan sang import từ `@writebuddy/domain` để cả VPS hiện hữu lẫn `apps/api-worker` dùng đúng 1 nguồn chân lý.

### Track P0-C: Xây `packages/db-d1` (Schema `STRICT` + Linter + Helpers) & Khung `apps/api-worker` + POC
1. **Thiết kế `packages/db-d1/src/schema/` (chia 6 file miền, mỗi file `< 180 LOC`):**
   - `core.ts`: `users` (`UNIQUE(clerk_id)`), `user_settings`, `user_daily_quotas` (idx `created_at`), `throttle_config`, `leaderboard_user_identities`.
   - `grading.ts`: `essays` (`job_id UNIQUE`), `grading_results` (tách scalar `tr_band`, `cc_band`, `lr_band`, `gr_band`, `error_summary_json` ~300 B ngoài `result_json`), `grading_rewrites` (`essay_id PK FK`), `full_test_sessions`, `user_progress_stats`, `grading_jobs` (`idempotency_key UNIQUE`, `quota_cost`, `quota_date_key`, `quota_released`, `r2_upload_key`).
   - `questions.ts`: `writing_questions` (5 indexes), `writing_question_surfaces` (`PK(question_id, surface_type, version)`, `source_hash`, `generated_at`, `payload_json`), `writing_question_raw_payloads` (`question_id PK FK`, `raw_payload_json` hoặc `r2_key` theo PF-1), `crawl_runs` (`idempotency_key UNIQUE`).
   - `payment.ts`: `subscriptions` (`user_id UNIQUE`, idx `(status, end_date)`), `orders` (`order_code UNIQUE`, idx `(user_id, status)`, `(status, expires_at)`), `transactions` (`sepay_id UNIQUE`, `status CHECK(status IN ('received','activated','unmatched','manual_review'))`).
   - `engagement.ts`: `submission_shares`, `share_comments`, `feedback`, `vocabulary_cache`, `email_leads`, `email_lead_sources` (`PK(email, source)`).
   - `ops.ts`: `ai_usage_logs` (idx `(user_id, created_at DESC)`, `(created_at DESC, model)`), `telemetry_wait_events` (**idx `(created_at)`**), `grading_email_daily_counters`, `grading_email_sends` (`UNIQUE(user_id, send_key)`).
2. **Áp chuẩn SQLite `STRICT` & Timestamp UTC 24 ký tự (Ruling #1):**
   - Sinh `packages/db-d1/drizzle/0000_init.sql` bằng `drizzle-kit generate`, bổ sung hậu tố `STRICT` cho 100% bảng `CREATE TABLE` và `CHECK (length(col) = 24 AND col LIKE '%Z')` cho mọi cột timestamp quan trọng (`created_at`, `updated_at`, `submitted_at`, `graded_at`, `start_date`, `end_date`, `expires_at`, `completed_at`, `transaction_date`, `generated_at`).
   - Viết `packages/db-d1/src/utc-timestamp.ts` (`~55 LOC`): `toUtcIso24(date)` luôn trả chuỗi 24 ký tự `.toISOString()` và `assertUtcIso24()` reject mọi offset `+07:00`.
3. **CI Migration Linter (`packages/db-d1/scripts/lint-d1-migrations.mjs`, `~110 LOC`):**
   - Quét toàn bộ `packages/db-d1/drizzle/*.sql` và **exit 1** nếu gặp bất kỳ vi phạm nào:
     - `PRAGMA\s+foreign_keys\s*=\s*OFF` (phải dùng `PRAGMA defer_foreign_keys = ON`).
     - `BEGIN\s*(TRANSACTION)?;|COMMIT;|ROLLBACK;|SAVEPOINT` (D1 cấm explicit transaction trong migration/import).
     - `CREATE TABLE` thiếu từ khóa `STRICT`.
     - `INSERT OR REPLACE` (nguy cơ kích hoạt `ON DELETE CASCADE`).
   - Gắn vào `package.json` root (`"lint:d1-migrations"`) và chạy bắt buộc trong mọi PR.
4. **3 Helper D1 Cốt lõi trong `packages/db-d1/src/` (mỗi file `< 100 LOC`):**
   - `d1-session.ts`: `createD1Client(db, mode: 'first-primary' | 'first-unconstrained')` bọc `db.withSession(mode)` vào `drizzle(session as unknown as D1Database, { schema })`.
   - `d1-batch-insert.ts`: `batchInsertD1(db, table, rows, columnCount, stmtsPerBatch = 40)` chia chunk cứng **`Math.max(1, Math.floor(90 / columnCount))`** (dưới trần 100 bound params) và ghi nguyên tử qua `db.batch()`.
   - `d1-error.ts`: `isD1UniqueConstraintError(err, columnHint?)` đọc cả `err.message` lẫn `err.cause?.message` (`DrizzleQueryError`), đồng thời khuyến khích dùng `.onConflictDoNothing().returning()`.
5. **Khung `apps/api-worker` + `@cloudflare/vitest-plugin` + Gate 0 POC:**
   - Khởi tạo `apps/api-worker/` với `wrangler.toml` (`compatibility_date = "2026-08-04"`, `nodejs_compat`, D1 binding `DB` trỏ `migrations_dir = "../../packages/db-d1/drizzle"`, **`0` `[triggers] crons`**).
   - Cấu hình `apps/api-worker/vitest.config.ts` dùng `cloudflareTest` và `readD1Migrations` import trực tiếp từ `@cloudflare/vitest-plugin`; tạo `apps/api-worker/test/apply-migrations.ts` gọi `applyD1Migrations(env.DB, env.TEST_MIGRATIONS)` từ `cloudflare:test`.
   - Viết `apps/api-worker/test/d1-poc.test.ts` (`~170 LOC`) kiểm chứng toàn bộ bảng `STRICT`, `CHECK` 24-char UTC, `batchInsertD1` (bảng 12 cột chèn 50 dòng qua `floor(90/12) = 7` dòng/stmt), `isD1UniqueConstraintError` trên `DrizzleQueryError`, `withSession('first-primary')` & `withSession('first-unconstrained')`, `db.batch()` rollback nguyên tử khi câu thứ 2 lỗi.
   - Chạy `wrangler d1 migrations apply writebuddy-db-staging --remote`, deploy bản POC `/health` + `/poc/d1` (bảo vệ bằng secret tạm rồi gỡ ngay sau POC) lên staging để đo p95 latency từ VN tới D1 `apac` và đo bundle size.

---

## 3. Disjoint File Ownership (Phase 00 — Mọi file mới `< 200 LOC`)

| Track | Chủ sở hữu | File độc quyền | Cấm chạm |
| :--- | :--- | :--- | :--- |
| **P0-Track-A** | `Fullstack Dev` | Xóa `apps/api/src/payment/sepay-public-webhook.controller.ts`; sửa `apps/api/src/payment/{payment.module,payment.controller}.ts`; tạo `apps/api/src/payment/payment.controller.test.ts`; sửa/tạo `deploy/maintenance/src/{config,http-headers,worker,edge-rate-limit,block-legacy-webhook}.js`, `deploy/maintenance/wrangler.toml`, `deploy/maintenance/tests/edge-security.test.mjs` | `packages/*`, `apps/api-worker/*`, phần còn lại của `apps/api/src/` |
| **P0-Track-B** | `Fullstack Dev` | Tạo `packages/domain/**`; sửa `apps/api/package.json` và đổi import các file domain trong `apps/api/src/{ielts-writing-framework,grading,writing-questions,notification,quota,submissions,telemetry,vocabulary}/` | `apps/api/src/payment/*`, `packages/db-d1/*`, `apps/api-worker/*`, `deploy/*` |
| **P0-Track-C** | `Fullstack Dev` | Tạo `packages/db-d1/**`, `apps/api-worker/{package.json,tsconfig.json,wrangler.toml,vitest.config.ts}`, `apps/api-worker/src/{env,index}.ts`, `apps/api-worker/test/{apply-migrations,d1-poc}.ts`; sửa `package.json` (root: thêm script `lint:d1-migrations`) | `apps/api/*`, `packages/domain/*`, `deploy/*` |
| **QA & Review** | `Tester`, `Code Reviewer` | `plans/261219-1531-backend-api-hono-d1-rewrite/reports/{qa,review}-phase-00.md` | Chỉ đọc mã nguồn |

---

## 4. Ma trận Kiểm thử Phase 00

| Ca kiểm thử | Lệnh / Công cụ | Kết quả kỳ vọng |
| :--- | :--- | :--- |
| **P0 SePay đã đóng kín** | `curl -s -o /dev/null -w "%{http_code}" -X POST https://api.writebuddy.io.vn/sepay-payment` & `pnpm --filter @writebuddy/api test -- payment.controller.test.ts` | Edge trả **`410`**; NestJS trả **`404`**; `POST /payment/webhook/sepay` thiếu/sai `Apikey` trả **`401`**. |
| **Unified CORS & Rate Limit** | `cd deploy/maintenance && npm test` | Đủ 5 exposed headers (`X-RateLimit-Remaining`, `X-RateLimit-Reset`, `X-RateLimit-Limit`, `X-WriteBuddy-Maintenance`, `Retry-After`), **không có** `x-d1-bookmark`, không trả `*` khi `credentials: true`. |
| **Pure Domain Isolation** | `pnpm --filter @writebuddy/domain test` + `pnpm --filter @writebuddy/api test` | 100% unit tests xanh; 0 import `node:*`/`mongodb`/`@nestjs` trong `packages/domain`. |
| **CI Migration Linter** | `pnpm run lint:d1-migrations` (+ test negative case có `PRAGMA foreign_keys = OFF` và `BEGIN TRANSACTION;`) | Linter PASS trên `0000_init.sql` và FAIL đúng khi chèn từ khóa cấm. |
| **D1 `STRICT` + Helpers trên `workerd`** | `pnpm --filter @writebuddy/api-worker test -- d1-poc.test.ts` | `applyD1Migrations` chạy sạch; `STRICT` chặn sai kiểu; `CHECK` chặn timestamp `+07:00`; `batchInsertD1` chèn 50 dòng/12 cột không chạm 100 params; `isD1UniqueConstraintError` bắt đúng `DrizzleQueryError`; `db.batch()` rollback nguyên tử. |
| **Staging D1 `apac` POC** | `wrangler d1 migrations apply writebuddy-db-staging --remote` + `wrangler deploy --dry-run --outdir dist` | Bundle `< 15 MiB`, startup `< 300 ms`, `first-primary` `p95 < 60 ms`, `first-unconstrained` `p95 < 25 ms`, OpenAI Files API probe PASS. |

---

## 5. Failure Modes & Kế hoạch Rollback

| Failure Mode | Dấu hiệu nhận diện | Cách khắc phục / Rollback |
| :--- | :--- | :--- |
| **FM-01: Có document `writing_questions` hoặc `grading_results` trên VPS > 1.8 MB** | PF-1 báo `max(bsonSize) > 1_800_000` bytes. | Chuyển `raw_payload` sang R2 object (`r2_key` trong D1) hoặc tách thêm bảng con trước khi đóng băng `0000_init.sql` — không chờ tới Phase 03 mới phát hiện. |
| **FM-02: SePay Production vẫn đang trỏ `POST /sepay-payment`** | Log Caddy hoặc Dashboard SePay (PF-2) cho thấy traffic thật vào `/sepay-payment`. | Cập nhật URL trên Dashboard SePay sang `POST https://api.writebuddy.io.vn/payment/webhook/sepay` (`Apikey`) và xác nhận 1 webhook hợp lệ **TRƯỚC** khi bật `410` và merge PR #1. |
| **FM-03: `drizzle-kit` sinh bảng thiếu `STRICT` hoặc sinh `PRAGMA foreign_keys = OFF`** | `pnpm run lint:d1-migrations` báo lỗi đỏ. | Sửa SQL migration thủ công theo chuẩn D1 (`STRICT`, `PRAGMA defer_foreign_keys = ON`) và commit kèm test trên `@cloudflare/vitest-plugin`. |
| **FM-04: PR #1 hoặc `deploy/maintenance` làm vỡ CORS / preflight trên `apps/web`** | Trình duyệt báo lỗi CORS ở Staging hoặc sau deploy Gateway. | `wrangler rollback` cho `writebuddy-maintenance` (`< 30 giây`) và revert commit PR #1 trên VPS nếu cần; kiểm tra lại 5 exposed headers & `CORS_ALLOW_ORIGINS`. |

---

## 6. Exit Checklist (Gate 0 — Bắt buộc PASS 100% Trước Phase 01)

- [ ] Hoàn tất đủ 7 mục Pre-flight hạ tầng từ xa (`PF-1` → `PF-7`: VPS `mongo:7` `max(bsonSize) <= 1.8 MB`, SePay Dashboard URL, VPS `.env`, R2 Lifecycle 24h, OpenAI Files API probe, tạo `writebuddy-db-staging` & `writebuddy-db-prod` vùng `apac`; mới xác minh một phần `PF-7` là `api.writebuddy.io.vn` đã qua Cloudflare `writebuddy-maintenance`).
- [x] **PR #1 (`#298`, merged vào `develop` tại `d84f99d`, 2/2 `APPROVE`):** Xóa `sepay-public-webhook.controller.ts`, siết fail-closed `401` + SHA-256 `timingSafeEqual` cho `POST /payment/webhook/sepay`, tắt mặc định 4 cron VPS (`ENABLE_CRON_JOBS === 'true'`), thêm pure-read lazy expiry, nâng cấp `deploy/maintenance` (`410 POST /sepay-payment`, Unified CORS 5 headers không có `x-d1-bookmark`, `[[ratelimits]]` fail-open, `ACTIVE_BACKEND` `vps|hono`). *(Chờ xác nhận `PF-2` trước khi promote `develop -> main` & deploy VPS/Edge.)*
- [x] **PR #2 (`#299`, merged vào `develop` tại `a064cee`, 2/2 `APPROVE`):** Tách `@writebuddy/domain` (`packages/domain/`, 44 file pure TS / 52 `.ts` gồm pure-JS FIPS 180-4 `sha256-hex.ts` + 44 re-export shims trong `apps/api/src/`), `apps/api` build & 1.224/1.224 test xanh.
- [x] **PR #3 (`#300`, merged vào `develop` tại `07c8935`, 2/2 `APPROVE`):** Xây `@writebuddy/db-d1` (28 bảng `STRICT`, 35 indexes, 46 `CHECK`s gồm UTC 24-char `Z`, SQL migration linter phủ 60/60 red-team probes, `batchInsertD1` tự suy diễn `columnCount`, `isD1UniqueConstraintError`) và `@writebuddy/api-worker` (0 `[triggers]`/`crons`, 8/8 Gate 0 POC tests PASS trên `workerd` thật, bundle `63.99 KiB` / gzip `16.28 KiB`, `pnpm run test:ci` 1.666/1.666 PASS trên 8 workspace projects).
- [ ] Triển khai & đo Gate 0 POC trên Staging D1 (`apac`) thật (`wrangler d1 migrations apply writebuddy-db-staging --remote`, p95 latency từ VN).
