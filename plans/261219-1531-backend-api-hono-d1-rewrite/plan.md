---
title: "Kế hoạch Rewrite apps/api sang Hono v4 + Cloudflare D1 + Drizzle ORM (0 Cron Jobs, 0 Container)"
description: "Kế hoạch triển khai 5 pha (Phase 00 -> Phase 04) rewrite toàn bộ apps/api (NestJS 11, 21 controllers, ~19.646 LOC runtime) sang Hono v4 + Cloudflare D1 (SQLite STRICT + Drizzle ORM) trên 100% Native Cloudflare Workers với 0 Cloudflare Container, 0 Cron Triggers (Lazy Expiry an toàn tiền tệ), Big-Bang Maintenance Cutover, cổng nội bộ /internal/* cho CLI/CI, 5 Go/No-Go Hard Gates và Disjoint File Ownership (<200 LOC/file mới)."
status: in_progress
priority: P1
effort: 5-7w
repo: /data/projects/Ieltswritingaigrader
tags: [writebuddy, hono, cloudflare-workers, cloudflare-d1, drizzle-orm, durable-objects, workflows, queues, r2, big-bang-cutover, zero-cron]
created: 2026-12-19
---

# Kế hoạch Triển khai: Rewrite `apps/api` sang Hono v4 + Cloudflare D1 + Drizzle ORM (0 Cron Jobs, 0 Container)

- **Repository mục tiêu:** `/data/projects/Ieltswritingaigrader`
- **Thư mục kế hoạch:** `/data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/`
- **Quyết định nền tảng từ Owner (2026-12-19):** **`OD-1: Cloudflare D1 ngay từ đầu`**, **`OD-4: Tạm dừng toàn bộ 4 cron jobs (0 Cron Triggers, phát triển lại ở Phụ lục Phase 05)`**, **`0 Cloudflare Container`**.
- **Cập nhật phạm vi từ Owner (2026-12-20 — Clean-Slate Rebuild):** Production hiện gần như chưa có user thật (~0–2 user không thường xuyên) → **đập đi xây lại toàn bộ API trên Hono v4 + Cloudflare D1, CHỈ giữ lại dữ liệu `writing_questions`** (kèm surfaces/ảnh R2). Bỏ ETL 22 collection user/essay/payment cũ; tiến thẳng Phase 01–02 mà không bị chặn bởi Pre-flight VPS (`PF-1..PF-4`); Phase 03 rút gọn thành export/import `writing_questions` + seed `throttle_config` + cutover trực tiếp.
- **5 báo cáo đầu vào bắt buộc (đã đọc toàn văn & kiểm chứng chéo):**
  1. [d1-schema-query-audit.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/reports/d1-schema-query-audit.md)
  2. [d1-drizzle-etl-research.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/reports/d1-drizzle-etl-research.md)
  3. [d1-red-team-and-rulings.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/reports/d1-red-team-and-rulings.md) *(Phần 0 — **6 Binding Rulings** có hiệu lực tuyệt đối xuyên suốt toàn bộ 6 file kế hoạch)*
  4. [hono-portability-audit.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-portability-audit.md)
  5. [hono-workers-platform-research.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-workers-platform-research.md)
- **Xác nhận đường dẫn định tuyến thật (`apps/api/src/main.ts`):** Không có global prefix `/api`. Tuyến SePay chính thức là **`POST /payment/webhook/sepay`** (`Apikey`), tuyến P0 cần xóa/chặn `410` là **`POST /sepay-payment`**, và tuyến nội bộ cho Offline CLI/CI là **`/internal/*`**.
- **Chuẩn kỹ thuật cứng:** Tên file `kebab-case`, **mọi file mã nguồn mới `< 200` LOC**, không chồng chéo file ownership giữa các track song song, trần **128 MB RAM/isolate**, kiểm thử tích hợp trên `workerd` thật qua **`@cloudflare/vitest-plugin`** (`readD1Migrations` + `applyD1Migrations`).

---

## 1. 4 Quyết định Chủ sở hữu (Owner Decisions — Đã Khóa theo 6 Binding Rulings)

| # | Hạng mục | Quyết định đã khóa (Ready to Execute) | Binding Ruling liên quan | Trade-off & Điều kiện vận hành |
| :---: | :--- | :--- | :---: | :--- |
| **OD-1** | **Database ngay từ đầu: Cloudflare D1 + Drizzle ORM** | Chuyển thẳng 23 runtime MongoDB collections (`mongo:7` trên VPS) sang **Cloudflare D1 Primary tại `apac` + Drizzle ORM (~26–28 bảng SQLite `STRICT`)**, **0 MongoDB Atlas**, **0 `MongoPoolDO`**. Dùng `withSession('first-primary')` cho toàn bộ auth/mutating/webhook/`/internal/*`; chỉ dùng `withSession('first-unconstrained')` cho 3 public read (`/writing-questions*`, `/leaderboard`, `/vocabulary/lookup`). **KHÔNG** đẩy `x-d1-bookmark` ra `apps/web`. | Ruling #1, #2, #5 | **DB = $0/tháng** (trọn trong Workers Paid $5). Không chạy Strangler Fig dual-DB trên Production; diễn tập đầy đủ trên Staging D1 rồi cắt **Big-Bang Maintenance Window 15–30p lúc 02:00 VN**. |
| **OD-2** | **Zero-OOM 128 MB RAM: Upload 10 MB, DOCX & Workflows** | **Direct-to-R2 Presigned PUT** (`POST /uploads/presign`, `aws4fetch` ~5 KB, TTL 5m, max 10 MB, R2 Lifecycle 24h); streaming **`fflate.Unzip`** lọc duy nhất `word/document.xml` (abort `> 2 MB` uncompressed, cắt `8000` chars); **`visual-hash-stream`** 0 base64 trong RAM; **`GradingWorkflow`** (`202` + `grading_jobs` `Idempotency-Key`, OpenAI `maxRetries: 0`, cấm chạm D1 khi gọi LLM, `quotaReleased` guard); **`RemoveWatermarkWorkflow`** (`retries: { limit: 0 }`, `<= 8 MB`, chunked `b64_json`); **`TrackingStats`** chạy qua `EVENTS_QUEUE` keyset `LIMIT 200` (`< 5 MB` RAM). | Ruling #1, #4 | Đỉnh RAM Worker `~0 MB` với PDF/ảnh 10 MB và `< 5 MB` với DOCX/`TrackingStats`; 0 timeout 100s/180s. Phải deploy trước `apps/web` tương thích `200`/`202` + Presigned PUT trước cutover. |
| **OD-3** | **Payment Realtime, SePay Grace 24h & Atomic State Machine** | **`PaymentSessionDO`** (`idFromName(orderId)` + SSE heartbeat 25s + `setAlarm(16m)` **chỉ phục vụ UX**); vá đủ **3 bug SSE** ở `checkout.tsx` + thêm fallback polling 5–10p sau khi countdown chạm 0; **`POST /payment/webhook/sepay`** **CẤM lọc `expires_at > now`**, áp **24h grace** cho `pending|expired` (đơn `cancelled` khớp `order_code` & `amount` → kích hoạt hoặc `manual_review` + Sentry); state machine `transactions` (`received|activated|unmatched|manual_review`) thực thi **1 `db.batch()` nguyên tử**; `EVENTS_QUEUE`/`EVENTS_DLQ` (batch `20 msg / 5s`) + Resend `Idempotency-Key`. | Ruling #1, #3 | **$0/tháng** tới ~3.300 checkout worst-case (~16.000 thực tế). Triệt tiêu 100% lỗi mất tiền khi khách quét VietQR trễ hoặc crash giữa chừng sau ghi `sepayId`. |
| **OD-4** | **0 Cron Triggers, Lazy Expiry, P0 Security & `/internal/*`** | (a) Khai báo **`0` `[triggers] crons`** trong `wrangler.toml` (tạm dừng 4 crons, xây lại ở Phụ lục Phase 05); áp **`resolveEffectiveSubscription()` pure read (0 ghi D1 trên `GET`)** lấy `subscriptions` làm nguồn sự thật duy nhất.<br>(b) PR #1 xóa P0 `sepay-public-webhook.controller.ts` + chặn `410 POST /sepay-payment` tại Edge + fail-closed `SEPAY_WEBHOOK_KEY`.<br>(c) Offline CLI & `crawl-youpass.yml` (`ubuntu-latest`, `magick`) gọi **`/internal/*`** trên Hono (tắt CORS, SHA-256 + `timingSafeEqual`, `<= 20 items`, `<= 1 MB`, 60 req/phút, **cấm** D1 HTTP API token).<br>(d) Giám sát `telemetry_wait_events` `< 500k rows` / DB `< 2 GB` trong soak 7 ngày trước khi giải thể VPS. | Ruling #3, #5, #6 | Loại bỏ hoàn toàn rủi ro dual-cron, lộ token D1 toàn quyền, và phụ thuộc VPS/Container. |

---

## 2. Kiến trúc Đích & Trình tự Big-Bang Maintenance Cutover

### 2.1. Sơ đồ Kiến trúc Đích — 100% Native Workers + Cloudflare D1 + 0 Container + 0 Cron

```mermaid
flowchart LR
  subgraph Clients["Clients & External Services"]
    Web["apps/web - CF Workers Assets"]
    Clerk["Clerk Webhook - Svix rawBody"]
    SePay["SePay Webhook - POST /payment/webhook/sepay"]
    CLI["Offline CLI & GH Actions crawl-youpass.yml"]
  end

  subgraph Edge["Cloudflare Edge - 100% Native Workers, 0 Container, 0 Cron"]
    GW["writebuddy-maintenance Gateway - 503 Maint, 410 /sepay-payment, Unified CORS, ratelimits"]
    Hono["apps/api-worker - Hono v4 + Zod v4 + @writebuddy/domain + @writebuddy/db-d1"]
    Internal["Route /internal/* - No CORS, Bearer SHA-256 timingSafeEqual, <=20 items, <=1MB, 60 rpm"]
    PayDO["PaymentSessionDO - idFromName orderId, SSE + setAlarm 16m UX-only"]
    WF["Cloudflare Workflows - GradingWorkflow maxRetries=0 & RemoveWatermarkWorkflow retries=0"]
    Queue["Cloudflare Queues - EVENTS_QUEUE 20 msg/5s + EVENTS_DLQ"]
    KV["Cloudflare KV - MAINTENANCE_KV & LEADERBOARD_KV TTL 300s"]
  end

  subgraph DataLayer["Cloudflare Managed Data - $0 DB"]
    D1P["Cloudflare D1 Primary apac - 28 STRICT tables, first-primary"]
    D1R["Cloudflare D1 Read Replicas - first-unconstrained for 3 public reads"]
    R2["Cloudflare R2 - tmp/grading-uploads Lifecycle 24h & Question Images"]
  end

  subgraph ExtAPI["External APIs"]
    AI["OpenAI - gpt-6-luna, gpt-image-2, Files API"]
    MailObs["Clerk API | Resend Idempotency-Key | Sentry"]
  end

  Web -- "1. Presigned PUT <=10MB" --> R2
  Web -- "2. API Requests" --> GW
  Clerk --> GW
  SePay --> GW
  CLI -- "Bearer + x-actor, no D1 HTTP token" --> GW
  GW -- "Service Binding HONO_API" --> Hono
  Hono --> Internal
  Hono -- "Auth, Mutating, Webhook, /internal/*" --> D1P
  Hono -- "3 Public Reads only" --> D1R
  D1P -. "Async Read Replication" .-> D1R
  Hono --> KV
  Hono --> PayDO
  Hono --> WF
  Hono --> Queue
  Hono --> R2
  WF -- "No D1 I/O during OpenAI wait" --> AI
  WF --> D1P
  WF --> R2
  WF --> Queue
  Queue -- "1 db.batch per 20 msg/5s" --> D1P
  Queue --> MailObs
  Hono --> MailObs
```

### 2.2. Sơ đồ Trình tự Big-Bang Maintenance Cutover (15–30 phút lúc 02:00 VN)

```mermaid
sequenceDiagram
  autonumber
  participant Ops as Operator / Release Lead
  participant Web as apps/web Production
  participant Edge as writebuddy-maintenance
  participant VPS as VPS 116.118.9.81 mongo:7 + NestJS
  participant D1 as Cloudflare D1 Production apac
  participant Hono as apps/api-worker Hono v4
  participant SePay as SePay Webhook

  Note over Ops,Hono: PRE-CUTOVER - Truoc cua so bao tri
  Ops->>Web: Deploy apps/web tuong thich 200/202, Presigned PUT, 3 bug fix checkout.tsx + poll 5-10p
  Ops->>Edge: Verify PR #1 410 /sepay-payment, Unified CORS 5 headers, SePay URL /payment/webhook/sepay
  Ops->>D1: Chay Staging ETL rehearsal + 3-tier checksum 0 lech + Full Parity E2E 21 controllers

  Note over Ops,SePay: CUA SO BAO TRI 02:00 VN - 15 den 30 phut
  Ops->>Edge: T-20m khoa tao don moi hoac cho pending orders = 0
  Ops->>Edge: Bat MAINTENANCE_MODE=true - tra 503 + X-WriteBuddy-Maintenance: 1
  SePay-->>Edge: Webhook trong luc bao tri nhan 503 -> SePay tu dong retry
  Ops->>VPS: docker compose stop api - dong bang ghi mongo:7
  Ops->>VPS: Chay ETL extract + pre-flight bsonSize <= 1.8MB + sinh SQL < 80KB/stmt
  Ops->>D1: wrangler d1 execute --remote --file theo thu tu topological
  Ops->>D1: Doi soat 3 tang - COUNT, SUM+COUNT DISTINCT, SHA-256 1k/bucket = 0 lech

  Note over Ops,Hono: XAC MINH SAU X-Maintenance-Bypass - 30 phut E2E
  Ops->>Hono: Bat route bypass sang HONO_API va test 1 QR that + grading + DOCX + /internal/*
  Ops->>D1: Chup POST_ETL_BOOKMARK + wrangler d1 export --remote backup len R2
  Ops->>Edge: Lat 100% traffic sang Service Binding HONO_API va tat MAINTENANCE_MODE

  Note over Ops,VPS: RANH GIOI ROLLBACK CUNG
  rect rgb(255, 240, 240)
    Note over D1,VPS: Ngay khi co ghi moi tren D1: CAM rollback ve VPS. Chi fix-forward hoac d1 time-travel restore. Giu VPS tat standby read-only 14 ngay.
  end
```

---

## 3. Bảng Ánh xạ Đầy đủ 23 Runtime MongoDB Collections → Bảng D1 `STRICT`

> **Quy tắc thiết kế (Binding Ruling #1):**
> - Toàn bộ bảng khai báo `STRICT`, boolean dùng `INTEGER CHECK (col IN (0, 1))`, khóa chính kế thừa 24-hex `_id` từ MongoDB (ID mới sinh monotonic 24-hex/ULID `TEXT`), và toàn bộ cột timestamp quan trọng dùng `TEXT` ISO-8601 UTC đúng **24 ký tự** (`YYYY-MM-DDTHH:mm:ss.sssZ`, kèm `CHECK (length(col) = 24 AND col LIKE '%Z')`).
> - Từ 23 runtime MongoDB collections: **23 bảng lõi** + **4 bảng tách phụ** (chống 2 MB/row & thay `$unset`/`$addToSet`) + **1 bảng vận hành mới (`grading_jobs`)** = **28 bảng D1 `STRICT`** *(hoặc **27 bảng** nếu pre-flight `bsonSize` cho thấy `writing_question_raw_payloads` cần chuyển toàn bộ sang R2, giảm còn 26–28 bảng tùy kết quả đo thực tế Phase 00)*.

| # | MongoDB Collection (23) | Bảng D1 `STRICT` đích | Tách cột / Schema & Index chính trên D1 | Xử lý Toán tử / TTL / Rủi ro 2 MB |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `essays` | `essays` | `id PK`, `user_id`, `question_id`, `task`, `type`, `submitted_at`, `content`, `question`, `word_count`, `question_source_hash`, `job_id UNIQUE`. Idx: `(user_id, submitted_at DESC)`, `(user_id, question_id, submitted_at DESC)`, `(question_id)`. | Thay `$lookup` bằng `LEFT JOIN grading_results ON essay_id = essays.id`. Upsert theo `job_id` ở `GradingWorkflow`. |
| 2 | `grading_results` | `grading_results` **+ `grading_rewrites`** *(tách +1)* | `grading_results`: `id PK`, `user_id`, `essay_id UNIQUE FK`, `task`, `overall_band REAL`, **`tr_band`, `cc_band`, `lr_band`, `gr_band` (`REAL`)**, **`error_summary_json` (~300 B)**, `result_json`, `graded_at`. Idx: `(user_id, graded_at DESC)`, `(graded_at DESC, user_id)`.<br>`grading_rewrites`: `essay_id PK FK`, `user_id`, `rewrite_json`, `score_meta_json`, `updated_at`. | Tách `grading_rewrites` giảm nguy cơ phình row > 2 MB. `TrackingStats` chỉ `SELECT` 4 cột band scalar + `error_summary_json` theo keyset `LIMIT 200` (**bỏ `result_json`** → `< 5 MB` RAM). |
| 3 | `writing_questions` | `writing_questions` **+ `writing_question_surfaces`** *(tách +1)* **+ `writing_question_raw_payloads`** *(tách +1 / R2)* | `writing_questions`: `id PK`, `content_hash UNIQUE`, `task`, `status`, `title`, `prompt_text`, `source_url`, `source_image_url`, `visual_inventory_json`, `meta_json`, `created_at`, `updated_at`. Idx: `(task, status)`, `(status, created_at DESC)`, `(status, task, created_at DESC, id DESC)`, `(source_url)`.<br>`writing_question_surfaces`: `PRIMARY KEY (question_id, surface_type, version)`, `source_hash`, `generated_at`, `payload_json`.<br>`writing_question_raw_payloads`: `question_id PK FK`, `raw_payload_json` *(hoặc `r2_key` nếu đo `bsonSize > 1.8 MB`)*. | Tách `writingGuide`, `collocationSuggestions`, `sampleEssayFrameworks.<v>` sang `writing_question_surfaces` → `$unset` thành `DELETE`, CAS thành `ON CONFLICT DO UPDATE ... WHERE source_hash = ? AND generated_at = ?`. `$regex` trên `title` → `LOWER(title) LIKE LOWER(?)`. |
| 4 | `user_progress_stats` | `user_progress_stats` | `user_id PK`, `overall_band REAL`, `first_band REAL`, `band_improvement REAL`, `stats_json` (`bandHistory` 100 cuối, `errorBreakdown`, `criterionErrorBreakdown`, `criteriaProgress` 5 cuối), `last_updated_at`. | Cập nhật qua `EVENTS_QUEUE` (bỏ `recomputeInFlight` in-memory `Map`). |
| 5 | `users` | `users` | `id PK`, **`clerk_id TEXT UNIQUE NOT NULL`**, `tier TEXT NOT NULL`, `renewal_reminder_at TEXT NULL`, `created_at`, `updated_at`. | Bổ sung `UNIQUE(clerk_id)` (bản Mongo chưa khai báo). `$unset renewalReminderAt` → `SET renewal_reminder_at = NULL`. |
| 6 | `subscriptions` | `subscriptions` | `id PK`, `user_id UNIQUE NOT NULL`, `tier`, `period`, `status`, `start_date`, `end_date`, `auto_renew INTEGER`, `last_reminder_sent`, `updated_at`. Idx: `(status, end_date)`. | **Nguồn sự thật duy nhất** cho Lazy Expiry (`resolveEffectiveSubscription()` pure read, 0 write trên `GET`). |
| 7 | `orders` | `orders` | `id PK`, `order_code UNIQUE NOT NULL`, `user_id`, `tier`, `period`, `amount INTEGER`, `status`, `expires_at`, `completed_at`, `created_at`. Idx: `(user_id, status)`, `(status, expires_at)`. | SePay webhook **cấm lọc `expires_at > now`**; áp grace 24h cho `pending|expired` + xử lý an toàn `cancelled`. |
| 8 | `transactions` | `transactions` | `id PK`, `sepay_id TEXT UNIQUE NOT NULL`, `user_id`, `order_id FK NULL`, `order_code`, `amount INTEGER`, **`status TEXT NOT NULL`** (`received|activated|unmatched|manual_review`), `transaction_date`, `raw_payload_json`, `updated_at`. Idx: `(user_id, transaction_date DESC)`, `(order_id)`. | State machine chống mất tiền khi crash sau ghi `sepay_id`: cập nhật cùng `orders`, `subscriptions`, `users` trong **1 `db.batch()`**. |
| 9 | `user_daily_quotas` | `user_daily_quotas` | `user_id NOT NULL`, `date TEXT NOT NULL` (`YYYY-MM-DD`), `count INTEGER NOT NULL`, `created_at TEXT NOT NULL`, `PRIMARY KEY (user_id, date)`. Idx: `(created_at)`. | Bỏ TTL 7d; lọc theo `date`. Atomic `$inc` → `INSERT ... ON CONFLICT(user_id, date) DO UPDATE SET count = count + ? WHERE count <= ? RETURNING count`. (~360 MB/năm @10k DAU). |
| 10 | `throttle_config` | `throttle_config` | `plan TEXT PRIMARY KEY`, `daily_soft_cap INTEGER NOT NULL`, `enabled INTEGER NOT NULL`, `updated_at`. | 1–2 dòng cấu hình, đọc trên `first-primary`. |
| 11 | `user_settings` | `user_settings` | `user_id TEXT PRIMARY KEY`, `target_band REAL`, `email_grading_pdf INTEGER`, `onboarding_json`, `updated_at`. | Giữ nguyên JSON contract onboarding/settings. |
| 12 | `ai_usage_logs` | `ai_usage_logs` | `id PK`, `user_id`, `type`, `reference_id`, `model`, `prompt_tokens INTEGER`, `completion_tokens INTEGER`, `total_tokens INTEGER`, `error TEXT NULL`, `created_at`. Idx: `(user_id, created_at DESC)`, `(created_at DESC, model)`. | `ai-usage-stats` dịch sang `SELECT substr(created_at, 1, 10) AS date, model, COUNT(*), SUM(...) GROUP BY date, model ORDER BY date DESC`. |
| 13 | `telemetry_wait_events` | `telemetry_wait_events` | `id PK`, `user_id NULL`, `kind`, `payload_json`, `created_at`. **Idx: `(created_at)`**. | **Không có TTL tự động (0 Cron):** Bắt buộc giám sát `< 500k rows (~250 MB)` / DB `< 2 GB` và dọn batch thủ công cho tới Phase 05. |
| 14 | `full_test_sessions` | `full_test_sessions` | `id PK`, `user_id`, `task1_submission_id`, `task2_submission_id`, `meta_json`, `created_at`. Idx: `(user_id, created_at DESC)`. | Liên kết 2 essay IDs sinh từ `GradingWorkflow` (`full_test`). |
| 15 | `grading_email_daily_counters` | `grading_email_daily_counters` | `user_id NOT NULL`, `date_key TEXT NOT NULL`, `count INTEGER NOT NULL`, `PRIMARY KEY (user_id, date_key)`. | Atomic `$inc` → `INSERT ... ON CONFLICT DO UPDATE ... WHERE count < ? RETURNING count`. |
| 16 | `grading_email_sends` | `grading_email_sends` | `id PK`, `user_id`, `send_key TEXT NOT NULL`, `status`, `error_message NULL`, `created_at`, `UNIQUE (user_id, send_key)`. | Dùng `.onConflictDoNothing().returning()` đảm bảo idempotency email. |
| 17 | `submission_shares` | `submission_shares` | `id PK`, `share_token UNIQUE`, `submission_id UNIQUE`, `user_id`, `created_at`. | Tra cứu nhanh bằng unique index. |
| 18 | `share_comments` | `share_comments` | `id PK`, `share_id FK`, `author_name`, `content`, `created_at`. Idx: `(share_id, created_at DESC)`. | Bảo vệ rate limit qua `AUTH_STRICT_LIMITER` tại Edge. |
| 19 | `feedback` | `feedback` | `id PK`, `user_id NULL`, `type`, `status`, `message`, `context_json`, `created_at`, `processed_at NULL`. Idx: `(created_at DESC)`. | Admin lọc/xử lý phân trang chuẩn. |
| 20 | `vocabulary_cache` | `vocabulary_cache` | `word TEXT NOT NULL`, `direction TEXT NOT NULL`, `payload_json`, `updated_at`, `PRIMARY KEY (word, direction)`. | Thuộc 3 nhóm đọc `first-unconstrained`. |
| 21 | `email_leads` | `email_leads` **+ `email_lead_sources`** *(tách +1)* | `email_leads`: `email TEXT PRIMARY KEY`, `primary_source`, `submission_count INTEGER`, `created_at`, `updated_at`.<br>`email_lead_sources`: `email NOT NULL`, `source TEXT NOT NULL`, `PRIMARY KEY (email, source)`. | Thay `$addToSet` + `$inc` bằng `1 db.batch()`: upsert `email_leads` (`submission_count + 1`) + `INSERT OR IGNORE INTO email_lead_sources`. |
| 22 | `leaderboard_user_identities` | `leaderboard_user_identities` | `user_id TEXT PRIMARY KEY`, `display_name`, `avatar_url`, `updated_at`. | Join nhẹ với CTE leaderboard; không cần gọi Clerk lúc đọc bảng xếp hạng. |
| 23 | `crawl_runs` | `crawl_runs` | `id PK`, **`idempotency_key TEXT UNIQUE NULL`**, `status`, `stats_json`, `orphan_candidates_json`, `started_at`, `finished_at`. Idx: `(finished_at DESC)`. | Ghi qua `/internal/crawl-runs` kèm bắt buộc header `Idempotency-Key`. |
| *Mới* | *(Hỗ trợ `GradingWorkflow`)* | **`grading_jobs`** *(mới +1)* | `id PK`, `user_id`, `idempotency_key UNIQUE`, `kind` (`single|from_file|full_test|rewrite`), `status` (`queued|running|completed|failed`), `essay_id NULL`, `quota_cost INTEGER`, `quota_date_key TEXT`, `quota_released INTEGER DEFAULT 0`, `r2_upload_key NULL`, `error_code NULL`, `created_at`, `updated_at`. Idx: `(user_id, created_at DESC)`. | Phục vụ `202 Accepted` + `GET /grading/jobs/:id`, chống double-charge & bảo vệ `releaseSlots()` bằng cờ `quota_released`. |

---

## 4. Blueprint Monorepo (`packages/domain` + `packages/db-d1` + `apps/api-worker`)

```text
/data/projects/Ieltswritingaigrader/
├── packages/
│   ├── contracts/                             # Giữ nguyên (ESM, Zod ^4.4.3); thêm grading-job & upload-presign ở Phase 02
│   ├── domain/                                # MỚI (Phase 00) — @writebuddy/domain (76 file pure TS, 0 @nestjs/mongodb/node:*/Buffer)
│   │   ├── package.json                       # "type": "module", exports ./ielts, ./grading, ./questions, ./helpers
│   │   ├── tsconfig.json                      # module: NodeNext, moduleResolution: NodeNext
│   │   └── src/
│   │       ├── ielts-writing-framework/       # 8 file (chuyển sample-source-identity.ts sang Web Crypto SHA-256)
│   │       ├── grading/                       # 13 file pure (~2.189 LOC: prompts, validators, sanitizer, error norm, cache)
│   │       ├── writing-questions/             # 14 file pure (~1.376 LOC: guide/sample prompts, echo detector, visual inventory)
│   │       └── helpers/                       # Pure helpers từ notification, payment, quota, submissions, telemetry, vocabulary
│   └── db-d1/                                 # MỚI (Phase 00) — @writebuddy/db-d1 (Drizzle ORM schema + D1 helpers + migrations)
│       ├── package.json                       # drizzle-orm, drizzle-kit (dev)
│       ├── drizzle.config.ts                  # dialect: 'sqlite', schema: './src/schema/index.ts', out: './drizzle'
│       ├── drizzle/                           # SQL migrations (sinh từ drizzle-kit generate, kiểm bởi CI migration linter)
│       ├── scripts/lint-d1-migrations.mjs     # Cấm PRAGMA foreign_keys = OFF và BEGIN/COMMIT/ROLLBACK; check STRICT & 24-char UTC
│       └── src/
│           ├── schema/                        # Chia theo miền (core, grading, questions, payment, engagement, ops — mỗi file < 180 LOC)
│           ├── d1-session.ts                  # createD1Client(env.DB, 'first-primary' | 'first-unconstrained')
│           ├── d1-batch-insert.ts             # batchInsertD1() chunk Math.max(1, Math.floor(90 / columnCount))
│           ├── d1-error.ts                    # isD1UniqueConstraintError() đọc cả err.message & err.cause?.message
│           └── utc-timestamp.ts               # toUtcIso24(date) + assertUtcIso24() (đúng 24 ký tự kết thúc 'Z')
├── apps/
│   ├── api/                                   # NestJS 11 hiện hữu (PR #1 xóa /sepay-payment; dùng @writebuddy/domain; gỡ HTTP runtime sau soak 7d)
│   ├── api-worker/                            # MỚI (Phase 00–02) — @writebuddy/api-worker (Hono v4 + D1 + 0 Container + 0 Cron)
│   │   ├── package.json                       # hono, @hono/zod-validator, fflate, aws4fetch, @clerk/backend, openai, resend, @sentry/cloudflare, @cloudflare/vitest-plugin
│   │   ├── wrangler.toml                      # compatibility_date >= "2026-08-04", D1 (apac), R2, KV, PaymentSessionDO, Workflows, Queues, 0 crons
│   │   ├── vitest.config.ts                   # cloudflareTest + readD1Migrations('@cloudflare/vitest-plugin')
│   │   ├── test/apply-migrations.ts           # applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
│   │   └── src/
│   │       ├── index.ts                       # Entrypoint: fetch (Hono + Sentry), queue (EVENTS_QUEUE) — KHÔNG có scheduled()
│   │       ├── env.ts                         # Typed Bindings/Vars/Secrets
│   │       ├── middleware/                    # error-handler, d1-mode, clerk-auth, optional-auth, admin-guard, internal-auth
│   │       ├── routes/                        # public/*, user/*, payment/*, webhooks/*, grading/*, uploads/*, admin/*, internal/*
│   │       ├── services/                      # lazy-subscription, quota-atomic, payment-state-machine, leaderboard-sql, tracking-stream, admin-users-sql
│   │       ├── durable-objects/               # payment-session-do.ts (SSE + setAlarm 16m UX-only)
│   │       ├── workflows/                     # grading-workflow.ts (maxRetries=0), remove-watermark-workflow.ts (retries=0)
│   │       ├── queues/                        # events-consumer.ts (20 msg/5s -> 1 db.batch), tracking-handler, email-handler
│   │       └── extraction/                    # docx-stream-extractor.ts (fflate <=2MB), visual-hash-stream.ts, r2-presigner.ts
│   └── web/                                   # Deploy TRƯỚC cutover (Phase 02): checkout.tsx (3 bug SSE + poll 5-10p), api-client.ts (200/202 + Presigned PUT)
├── scripts/
│   └── etl-mongo-to-d1/                       # MỚI (Phase 03) — ETL idempotent (<80KB/stmt, bsonSize<=1.8MB, ON CONFLICT DO UPDATE, 3-tier reconcile)
├── deploy/
│   └── maintenance/                           # Nâng cấp PR #1 (Phase 00): 410 /sepay-payment, Unified CORS 5 headers, [[ratelimits]], HONO_API switch
└── .github/workflows/
    ├── deploy-api.yml                         # Phase 04: ubuntu-latest + vitest + d1 migrations apply --remote + wrangler deploy + auto rollback
    └── crawl-youpass.yml                      # Phase 02: ubuntu-latest + ImageMagick CLI gọi /internal/* (0 D1 HTTP API token)
```

### Extension Trace (Ranh giới Biến thể Tiếp theo)
- **Seam 1 — `resolveEffectiveSubscription(db, userId, now)` (`apps/api-worker/src/services/lazy-subscription.ts`):** Hợp đồng ổn định là hàm pure read trả `{ tier, status, effectiveEndDate, isActive }` đọc duy nhất từ `subscriptions` với 0 ghi D1 trên `GET`. Khi bật lại Cron Jobs ở Phase 05 (`handleExpiry`, `handleReminders`) hoặc bật paywall ở `ThrottleGuard`/`GradingController`, chỉ cần gọi lại cùng hàm/quy tắc này mà không sửa schema hay route contract.
- **Seam 2 — `/internal/*` API (`apps/api-worker/src/routes/internal/*`):** Hợp đồng ổn định là mọi tác vụ offline/CI (YouPass crawler, prewarm learning content, backfill) giao tiếp qua JSON schema `@writebuddy/contracts` + R2 Presigned PUT + `Idempotency-Key`, tách hoàn toàn khỏi schema vật lý D1. Nếu thêm nguồn crawl mới sau này, không cần cấp bất kỳ D1 token nào hay sửa kiến trúc DB.

---

## 5. Lộ trình 5 Pha & Mục lục Tài liệu Chi tiết

| Pha | File kế hoạch chi tiết | Mục tiêu cốt lõi | Thời lượng dự kiến | Hard Gate kết thúc pha |
| :--- | :--- | :--- | :---: | :--- |
| **Phase 00** | [phase-00-preflight-domain-d1-schema-and-poc.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/phase-00-preflight-domain-d1-schema-and-poc.md) | Pre-flight 7 mục (gồm đo `bsonSize > 1.8 MB` trên VPS `mongo:7` & xác nhận URL SePay prod); PR #1 xóa P0 `sepay-public-webhook.controller.ts` + nâng cấp `deploy/maintenance` (`410 POST /sepay-payment`, Unified CORS 5 headers, `[[ratelimits]]`); tách 76 file pure TS sang `packages/domain`; xây `packages/db-d1` (~26–28 bảng `STRICT`, timestamp UTC 24 ký tự, CI linter, `batchInsertD1`, `isD1UniqueConstraintError`); khung `apps/api-worker` + `@cloudflare/vitest-plugin`; **Gate 0 D1 POC** trên `workerd` + Staging D1 (`apac`). | 5–7 ngày | **Gate 0 (D1 Schema, Migration Linter & Staging POC)** + **Gate 2 (phần P0 Security)** |
| **Phase 01** | [phase-01-core-public-user-payment-and-lazy-expiry.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/phase-01-core-public-user-payment-and-lazy-expiry.md) | Triển khai & kiểm chứng trên Staging D1: Public/Read (5 controllers, `first-unconstrained`, `LEADERBOARD_KV`, SQLite `most_improved` với full window frame + `, id ASC`, thống nhất ranking); User CRUD & Auth (Clerk JWT, `first-primary`, 8 controllers, `resolveEffectiveSubscription()` pure read 0-write, quota atomic `ON CONFLICT ... WHERE ... RETURNING`); Payment + Webhooks + Queues (`PaymentSessionDO` `setAlarm(16m)` UX-only, VietQR 24h grace `pending|expired` + xử lý `cancelled`, atomic `transactions` `db.batch()`, `EVENTS_QUEUE` 20/5s + Resend `Idempotency-Key` + `TrackingStats` `< 5 MB`, Svix `/clerk-webhook` `c.req.raw`, **0 Cron Triggers**). | 8–10 ngày | **Gate 1 (SQLite Parity & Lazy Expiry Pure Read)** + **Gate 2 (Payment Atomic & VietQR 24h Grace)** |
| **Phase 02** | [phase-02-grading-workflows-r2-admin-and-internal-api.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/phase-02-grading-workflows-r2-admin-and-internal-api.md) | Grading + Workflows + R2 (`POST /uploads/presign`, streaming `fflate.Unzip` `<= 2 MB`, `visual-hash-stream`, `GradingWorkflow` `maxRetries: 0` + 0 D1 I/O lúc gọi LLM + `grading_jobs` `Idempotency-Key` + `quotaReleased`); Admin (gỡ 4 điểm coupling crawler, `env.R2_BUCKET`, `admin-users` `json_each(?1)` 500 IDs + `ROW_NUMBER()`, `RemoveWatermarkWorkflow` `retries: { limit: 0 }` + `<= 8 MB` + chunked `b64_json`); tuyến nội bộ **`/internal/*`** (0 D1 HTTP token, tắt CORS, SHA-256 `timingSafeEqual`, `COALESCE` R2 URL, `<= 20 items`, `<= 1 MB`, 60 rpm, `x-actor`) + `crawl-youpass.yml`; **deploy trước `apps/web` tương thích** (`checkout.tsx` 3 bug SSE + poll 5–10p, `submitAndPollJob()` `200`/`202`, Presigned PUT). | 8–11 ngày | **Gate 1 (Zero-OOM 128 MB & 500 IDs `json_each`)** + **Gate 2 (Workflows, `/internal/*` & Web Pre-Deploy)** |
| **Phase 03** | [phase-03-etl-rehearsal-and-big-bang-cutover.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/phase-03-etl-rehearsal-and-big-bang-cutover.md) | Công cụ ETL idempotent (`scripts/etl-mongo-to-d1/`); diễn tập ETL đầy đủ trên Staging D1 từ dump VPS `mongo:7` (`< 80 KB`/stmt, `bsonSize <= 1.8 MB`, `'`→`''`, lọc `\0`, UTF-8 NFC, `ON CONFLICT(id) DO UPDATE`, `PRAGMA defer_foreign_keys = ON`, đối soát 3 tầng 0 lệch); Staging Full Parity E2E 21 controllers + `apps/web`; **Playbook Big-Bang Maintenance Cutover Production (15–30p lúc 02:00 VN)** (`503` + `X-WriteBuddy-Maintenance: 1`, SePay auto-retry) + 30p E2E sau `X-Maintenance-Bypass` (1 QR thật + grading + DOCX) + `POST_ETL_BOOKMARK` + `wrangler d1 export --remote` + khóa ranh giới rollback cứng. | 5–7 ngày | **Gate 3 (ETL 3-Tier 0 Mismatch, Staging Full Parity & Production Big-Bang Cutover)** |
| **Phase 04** | [phase-04-cicd-soak-decommission-and-future-crons.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/phase-04-cicd-soak-decommission-and-future-crons.md) | Chuyển `.github/workflows/deploy-api.yml` & `scripts/validate-api-deploy-workflow.mjs` sang `ubuntu-latest` (`@cloudflare/vitest-plugin` + `wrangler d1 migrations apply --remote` + `wrangler deploy` + verify `/health`/`/version` + auto `wrangler rollback`); **Soak 7 ngày** Production (gồm giám sát `telemetry_wait_events < 500k rows` / DB `< 2 GB`); giải thể VPS `116.118.9.81` (giữ snapshot Mongo 14 ngày read-only, thu hồi runner/SSH, gỡ NestJS HTTP runtime, `Docs Manager` đồng bộ docs); **Phụ lục Phase 05 (Tương lai): Xây lại 4 Cron Jobs & Dọn bảng TTL**. | 9–11 ngày *(gồm 7 ngày soak)* | **Gate 4 (CI `ubuntu-latest`, 7d Soak Sạch & Clean Decommission)** |

---

## 6. Ma trận Disjoint File Ownership (`< 200 LOC`/File Mới)

> **Quy tắc cứng:** Các track song song tuyệt đối không chạm cùng một file. Mọi file mã nguồn mới đặt tên `kebab-case` và **`< 200` LOC**. Đường dẫn tính từ `/data/projects/Ieltswritingaigrader/`.

| Pha / Track | Phụ thuộc | Vai trò sở hữu | Danh sách file ĐỘC QUYỀN được tạo / chỉnh sửa | Ràng buộc biên giới |
| :--- | :--- | :--- | :--- | :--- |
| **Planning** *(hiện tại)* | Không | `Planner (WriteBuddy)` | `plans/261219-1531-backend-api-hono-d1-rewrite/{plan,phase-00-*,phase-01-*,phase-02-*,phase-03-*,phase-04-*}.md` | Cấm sửa mã nguồn ứng dụng và 2 thư mục plan cũ. |
| **P0-Track-A (PR #1 P0 SePay & Edge Gateway)** *(song song P0-B, P0-C)* | Pre-flight #1–#7 | `Fullstack Dev (WriteBuddy)` | • **XÓA:** `apps/api/src/payment/sepay-public-webhook.controller.ts`<br>• **SỬA:** `apps/api/src/payment/payment.module.ts`, `apps/api/src/payment/payment.controller.ts` *(fail-closed `SEPAY_WEBHOOK_KEY`)*<br>• **TẠO:** `apps/api/src/payment/payment.controller.test.ts` *(~130 LOC)*<br>• **TẠO:** `deploy/maintenance/src/edge-rate-limit.js` *(~80 LOC)*, `deploy/maintenance/src/block-legacy-webhook.js` *(~55 LOC)*, `deploy/maintenance/tests/edge-security.test.mjs` *(~150 LOC)*<br>• **SỬA:** `deploy/maintenance/src/{config,http-headers,worker}.js`, `deploy/maintenance/wrangler.toml` *(Unified CORS 5 exposed headers + `Idempotency-Key`, `410 POST /sepay-payment`, `[[ratelimits]]`, Service Binding `HONO_API` switch)* | Chỉ chạm 4 file `apps/api/src/payment/*` và `deploy/maintenance/*`. Không chạm `packages/*`, `apps/api-worker/*`. |
| **P0-Track-B (`packages/domain`)** *(song song P0-A, P0-C)* | Planning | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `packages/domain/{package.json,tsconfig.json,vitest.config.ts}`, `packages/domain/src/**` *(76 file pure TS + chuyển `sample-source-identity.ts` sang Web Crypto SHA-256)*<br>• **SỬA:** `apps/api/package.json` và re-export/import trong `apps/api/src/{ielts-writing-framework,grading,writing-questions,notification,quota,submissions,telemetry,vocabulary}/` | Cấm chạm `apps/api/src/payment/*`, `packages/db-d1/*`, `apps/api-worker/*`, `deploy/*`. |
| **P0-Track-C (`packages/db-d1` + `apps/api-worker` Skeleton & POC)** *(song song P0-A, P0-B)* | Planning | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `packages/db-d1/{package.json,tsconfig.json,drizzle.config.ts}`, `packages/db-d1/src/schema/{core,grading,questions,payment,engagement,ops,index}.ts` *(mỗi file `< 180 LOC`)*, `packages/db-d1/src/{d1-session,d1-batch-insert,d1-error,utc-timestamp,index}.ts`, `packages/db-d1/drizzle/0000_init.sql`, `packages/db-d1/scripts/lint-d1-migrations.mjs` *(~110 LOC)*<br>• **TẠO:** `apps/api-worker/{package.json,tsconfig.json,wrangler.toml,vitest.config.ts}`, `apps/api-worker/test/apply-migrations.ts`, `apps/api-worker/src/{env,index}.ts`, `apps/api-worker/test/d1-poc.test.ts` *(~170 LOC)*<br>• **SỬA:** `package.json` *(root: script `lint:d1-migrations`)* | Cấm chạm `apps/api/*`, `packages/domain/*`, `deploy/*`. |
| **P1-Track-A (Public/Read & User CRUD/Auth)** *(song song P1-B)* | Gate 0 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/src/middleware/{error-handler,d1-mode,clerk-auth,optional-auth,cors-headers}.ts`<br>• **TẠO:** `apps/api-worker/src/routes/public/{health-version,writing-questions,leaderboard,vocabulary,email-leads}.ts`<br>• **TẠO:** `apps/api-worker/src/routes/user/{user-settings,onboarding,submissions,shared-submissions,feedback,tracking,telemetry,quota}.ts`<br>• **TẠO:** `apps/api-worker/src/services/{leaderboard-sql,leaderboard-cache,submission-queries,lazy-subscription,quota-atomic,email-leads-service}.ts`<br>• **TẠO:** `apps/api-worker/test/{public-routes,leaderboard-sql,user-routes,lazy-expiry,quota-atomic}.test.ts` *(mỗi file `< 190 LOC`)* | Cấm chạm `routes/payment/*`, `routes/webhooks/*`, `durable-objects/*`, `queues/*`. |
| **P1-Track-B (Payment DO, SePay/Clerk Webhooks, Queues & `TrackingStats`)** *(song song P1-A)* | Gate 0 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/src/durable-objects/payment-session-do.ts` *(~165 LOC)*<br>• **TẠO:** `apps/api-worker/src/services/{payment-service,payment-state-machine,subscription-service,resend-client,tracking-stream}.ts`<br>• **TẠO:** `apps/api-worker/src/routes/payment/{orders,sepay-webhook,subscription}.ts`, `apps/api-worker/src/routes/webhooks/clerk-webhook.ts`<br>• **TẠO:** `apps/api-worker/src/queues/{events-consumer,payment-receipt-handler,tracking-handler}.ts`<br>• **TẠO:** `apps/api-worker/test/{payment-state-machine,payment-session-do,sepay-grace-24h,clerk-webhook,tracking-stream-ram}.test.ts`<br>• **SỬA (cuối P1):** `apps/api-worker/src/index.ts`, `apps/api-worker/wrangler.toml` *(mount đủ P1 routes, `PaymentSessionDO`, `EVENTS_QUEUE` 20/5s + `EVENTS_DLQ`, giữ `0` crons)* | Tách biệt hoàn toàn với `routes/public/*` & `routes/user/*`. |
| **P2-Track-A (Contracts + `apps/web` Pre-Cutover Compatibility)** *(song song P2-B, P2-C)* | Phase 01 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `packages/contracts/src/{grading-job,upload-presign,internal-api}.ts`<br>• **SỬA:** `packages/contracts/src/index.ts`<br>• **TẠO:** `apps/web/src/app/{checkout-order-stream,grading-job-poller,r2-presigned-upload}.ts`, `apps/web/test/{checkout-order-stream,grading-job-poller,r2-presigned-upload}.test.ts`<br>• **SỬA:** `apps/web/src/routes/_fullscreen/checkout.tsx` *(3 bug SSE + fallback poll 5–10p sau countdown 0)*, `apps/web/src/app/api-client.ts` *(`200`/`202` + Presigned PUT)* | Deploy `apps/web` lên Production **TRƯỚC** Big-Bang Cutover. Không chạm `apps/api-worker/*`. |
| **P2-Track-B (Grading Workflows, R2 Presign, `fflate` & Admin)** *(song song P2-A, P2-C)* | Phase 01 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/src/extraction/{docx-stream-extractor,visual-hash-stream,r2-presigner,openai-file-bridge}.ts`<br>• **TẠO:** `apps/api-worker/src/routes/uploads/presign.ts`, `apps/api-worker/src/routes/grading/{submit-routes,job-status}.ts`<br>• **TẠO:** `apps/api-worker/src/workflows/{grading-workflow,grading-steps,grading-compensation,remove-watermark-workflow}.ts`<br>• **TẠO:** `apps/api-worker/src/queues/{grading-completed-handler,grading-email-service}.ts`<br>• **TẠO:** `apps/api-worker/src/routes/admin/{admin-me,admin-feedback,admin-users,admin-questions,admin-usage-stats}.ts`, `apps/api-worker/src/services/{admin-users-sql,admin-r2-upload,admin-crawl-run-mapper}.ts`<br>• **TẠO:** `apps/api-worker/test/{docx-zip-bomb,visual-hash-stream,grading-workflow,admin-users-500-ids,remove-watermark}.test.ts`<br>• **SỬA:** `apps/api-worker/src/index.ts`, `apps/api-worker/wrangler.toml`, `apps/api-worker/src/queues/events-consumer.ts` | Không chạm `apps/web/*`, `routes/internal/*`, `.github/workflows/*`. |
| **P2-Track-C (Offline CLI/CI `/internal/*` Seam & `crawl-youpass.yml`)** *(song song P2-A, P2-B)* | Phase 01 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/src/middleware/internal-auth.ts` *(no CORS, SHA-256 + `timingSafeEqual`, CF Access optional, `x-actor` audit, 60 rpm)*<br>• **TẠO:** `apps/api-worker/src/routes/internal/{writing-questions-batch,crawl-runs,image-presign,prewarm-surfaces}.ts`<br>• **TẠO:** `apps/api-worker/test/internal-api-security.test.ts`<br>• **TẠO:** `apps/api/src/commands/internal-api-client.ts` *(client gọi `/internal/*`, bỏ `MongoClient` trong CLI)*, `.github/workflows/crawl-youpass.yml` *(ubuntu-latest + ImageMagick)*<br>• **SỬA:** `apps/api/src/commands/import-writing-questions.command.ts`, `apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts`, `apps/api/src/writing-question-crawler/find-orphan-candidates.ts` | Cấm cấp D1 HTTP API token. Chỉ mount `/internal/*` vào `index.ts` sau khi P2-B hoàn tất hoặc qua router module độc lập. |
| **P3-Track-A (`scripts/etl-mongo-to-d1/` & Checksum Verifier)** | Phase 02 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `scripts/etl-mongo-to-d1/{package.json,tsconfig.json,preflight-bson-size.ts,extract-transform.ts,sql-emitter.ts,load-d1.ts,reconcile-3tier.ts,utf8-nfc-escape.ts}` *(mỗi file `< 190 LOC`)*<br>• **TẠO:** `scripts/etl-mongo-to-d1/test/{sql-emitter,reconcile-3tier}.test.ts` | Hoàn toàn tách biệt trong `scripts/etl-mongo-to-d1/`. Cấm sửa `apps/*`, `packages/*`. |
| **P4-Track-A (CI/CD `ubuntu-latest` & Clean Decommission)** | Phase 03 Cutover + 7d Soak *(bước xóa VPS/NestJS)* | `Fullstack Dev (WriteBuddy)` | • **SỬA:** `.github/workflows/deploy-api.yml`, `scripts/validate-api-deploy-workflow.mjs`<br>• **SAU 7 NGÀY SOAK:** Dọn nhánh VPS fallback trong `deploy/maintenance/`, gỡ NestJS HTTP runtime khỏi `apps/api/` (chỉ giữ CLI/evals gọi `/internal/*`) | Không xóa NestJS/VPS trước khi có báo cáo soak 7 ngày PASS. |
| **QA / Code Review / Docs / Git** | Theo từng pha | `Tester`, `Code Reviewer`, `Docs Manager`, `Git Manager` | • `Tester`: `plans/261219-1531-backend-api-hono-d1-rewrite/reports/qa-phase-00..04.md` *(read-only code)*<br>• `Code Reviewer`: `.../reports/review-phase-00..04.md` *(read-only code)*<br>• `Docs Manager` *(Phase 04)*: `docs/deployment-guide.md`, `docs/cloudflare-migration-maintenance-runbook.md`, `apps/api-worker/README.md`<br>• `Git Manager`: PR/branch/tag `v*-hono-d1-pN` | Phân tách tuyệt đối read-only review/QA với Dev. |

---

## 7. 5 Cổng Go/No-Go Cứng (`Gate 0` → `Gate 4`)

> **Nguyên tắc tuyệt đối:** Không tiến sang pha tiếp theo hoặc lật traffic Production nếu **bất kỳ** tiêu chí nào của cổng tương ứng ở trạng thái **FAIL**.

| Gate | Pha áp dụng | Tiêu chí PASS đo lường được | Lệnh / Kịch bản Kiểm chứng | Hành động nếu FAIL |
| :--- | :---: | :--- | :--- | :--- |
| **Gate 0 — D1 Schema, Linter & Staging POC** | Phase 00 | 1. Pre-flight VPS `mongo:7` xác nhận `max(bsonSize)` mọi collection (xử lý mọi doc `> 1.8 MB` bằng tách bảng / R2) & URL SePay prod là `POST /payment/webhook/sepay`.<br>2. PR #1 đã xóa `sepay-public-webhook.controller.ts` & Edge chặn `410 POST /sepay-payment`.<br>3. CI migration linter PASS (`0` `PRAGMA foreign_keys = OFF`, `0` `BEGIN/COMMIT/ROLLBACK`, `100%` `STRICT`, timestamp UTC 24 ký tự `Z`).<br>4. `@cloudflare/vitest-plugin` (`readD1Migrations`/`applyD1Migrations`) xanh 100% trên `workerd`.<br>5. Staging D1 (`apac`): `wrangler deploy --dry-run` `< 15 MiB`, startup `< 300 ms`, `first-primary` `p95 < 60 ms`, `batchInsertD1` `floor(90/cols)` + `isD1UniqueConstraintError` PASS, xác minh OpenAI Files API / R2 URL với `OPENAI_BASE_URL` thật. | `pnpm run lint:d1-migrations`; `pnpm --filter @writebuddy/api-worker test`; `wrangler d1 migrations apply writebuddy-db-staging --remote`; `wrangler deploy --dry-run --outdir dist`; `curl -X POST https://api.writebuddy.io.vn/sepay-payment` (`410`). | Chặn bắt đầu Phase 01; tách trường `> 1.8 MB` sang R2 hoặc sửa migration SQL trước khi viết route. |
| **Gate 1 — SQLite Parity, Lazy Expiry & Zero-OOM 128 MB** | Phase 01, 02 | 1. 6 `.aggregate()` dịch chuẩn sang SQLite: `most_improved` dùng `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING` + `, id ASC`; `leaderboard` thống nhất ranking list & `currentUser`; `admin-users` 500 IDs dùng `json_each(?1)` (1 param) + `ROW_NUMBER()`.<br>2. `resolveEffectiveSubscription()` **0 ghi D1 trên `GET`**, giữ Pro cho `cancelled` còn hạn, trả `free/expired` khi `end_date <= now`.<br>3. `TrackingStats` streaming keyset `LIMIT 200` (chỉ đọc 4 band + `error_summary_json` ~300 B) giữ RAM `< 5 MB`.<br>4. `fflate.Unzip` abort `> 2 MB` uncompressed (chống ZIP-bomb 50 KB → 100 MB), `visual-hash-stream` 0 base64, Direct-to-R2 Presigned PUT (`<= 10 MB`), `RemoveWatermarkWorkflow` `<= 8 MB` chunked `b64_json`.<br>5. Stress test Staging: `0` `exceeded memory limit`. | `pnpm --filter @writebuddy/api-worker test -- leaderboard-sql lazy-expiry tracking-stream-ram docx-zip-bomb admin-users-500-ids`; Staging load test + CF Workers Logs (`outcome !== 'exceededMemory'`). | Chặn Phase 03 ETL rehearsal; tối ưu SQL/projection hoặc giảm chunk size. |
| **Gate 2 — Payment Safety, Workflows, `/internal/*` & Web Pre-Deploy** | Phase 01, 02 | 1. `wrangler.toml` có **`0` `[triggers] crons`**; `POST /payment/webhook/sepay` không lọc `expires_at > now`, PASS test VietQR trễ 14:50 → 15:30 (`pending|expired` 24h grace) & `cancelled` → `manual_review`/activate; crash sau ghi `sepay_id` replay vẫn kích hoạt trong 1 `db.batch()`.<br>2. `EVENTS_QUEUE` (`20 msg / 5s`, `EVENTS_DLQ`) kèm Resend `Idempotency-Key` & rethrow lỗi transient; Svix `/clerk-webhook` verify `c.req.raw`.<br>3. `GradingWorkflow` (`maxRetries: 0`, 0 D1 I/O trong lúc chờ OpenAI, `grading_jobs` `Idempotency-Key`, `quotaReleased` guard).<br>4. `/internal/*` tắt CORS, auth SHA-256 `timingSafeEqual`, `COALESCE` R2 URL, `<= 20 items` & `<= 1 MB`, 60 rpm, audit `x-actor`; 0 D1 HTTP API token cấp cho CLI/CI.<br>5. `apps/web` (3 bug `checkout.tsx` + poll 5–10p + `200`/`202` + Presigned PUT) đã deploy xanh trên Production. | `pnpm --filter @writebuddy/api-worker test -- payment-state-machine sepay-grace-24h grading-workflow internal-api-security`; `pnpm --filter @writebuddy/web test`; kiểm chứng CORS preflight `/internal/*` bị chặn. | Chặn Big-Bang Cutover; tuyệt đối không chạy tiền thật nếu chưa xanh 100% test thanh toán & idempotency. |
| **Gate 3 — ETL 3-Tier 0 Mismatch, Staging Full Parity & Prod Cutover** | Phase 03 | 1. Diễn tập ETL Staging từ dump VPS thật đạt **0 lệch** trên cả 3 tầng đối soát (`COUNT(*)`, `SUM`+`COUNT(DISTINCT)`, SHA-256 1k/bucket) cho toàn bộ 23 collections → ~28 bảng; 0 câu SQL `>= 80 KB`, 0 `INSERT OR REPLACE`, 0 `BEGIN/COMMIT`.<br>2. Staging Full Parity E2E 21 controllers + `apps/web` PASS 100%.<br>3. Production Cutover (02:00 VN): Maintenance `503` + `X-WriteBuddy-Maintenance: 1` (SePay auto-retry), ETL Prod 3 tầng **0 lệch**, 30 phút E2E sau `X-Maintenance-Bypass` (1 giao dịch QR thật + grading + DOCX + `/internal/*`), đã chụp `POST_ETL_BOOKMARK` & `wrangler d1 export --remote` lên R2 trước khi mở 100% traffic. | `pnpm --filter etl-mongo-to-d1 run reconcile -- --env prod`; log 30p E2E sau `X-Maintenance-Bypass`; `wrangler d1 time-travel info` + file backup `.sql` trên R2. | Nếu FAIL **trước khi mở traffic**: giữ VPS, mở lại `docker compose start api` (~2 phút) và hủy cutover. Nếu FAIL **sau khi có ghi mới trên D1**: **CẤM rollback VPS**; xử lý fix-forward hoặc `wrangler d1 time-travel restore` nội bộ D1. |
| **Gate 4 — CI `ubuntu-latest`, Soak 7 Ngày & Clean Decommission** | Phase 04 | 1. `.github/workflows/deploy-api.yml` & `validate-api-deploy-workflow.mjs` chạy xanh trên `ubuntu-latest` (`vitest` + `lint:d1-migrations` + `wrangler d1 migrations apply --remote` + `wrangler deploy` + verify `/health`/`/version` + auto `wrangler rollback`).<br>2. **Soak 7 ngày** liên tiếp trên Production: `0` OOM, `0` lỗi mất tiền/double-charge, `0` lỗi D1 constraint không kiểm soát, `telemetry_wait_events < 500k rows` và tổng dung lượng D1 `< 2 GB`.<br>3. Đã lưu snapshot VPS `mongo:7` read-only đủ 14 ngày, thu hồi GitHub self-hosted runner & SSH keys, gỡ NestJS HTTP runtime, và `Docs Manager` đã cập nhật tài liệu vận hành. | GitHub Actions `ubuntu-latest` green run; báo cáo soak 7 ngày (`wrangler d1 execute --remote --command "SELECT COUNT(*) FROM telemetry_wait_events"`); checklist giải thể VPS. | Kéo dài soak thêm 7 ngày hoặc dọn batch `telemetry_wait_events`; giữ VPS tắt standby cho tới khi mọi chỉ số sạch. |

---

## 8. Bảng Cloudflare Bindings, Environment Vars & Secrets

> **Nguyên tắc bảo mật:** Cấm commit secrets vào `wrangler.toml` hay Git. Toàn bộ secret nạp bằng `wrangler secret put <KEY>` tách riêng Production và `[env.staging]`. **Cấm** cấp Cloudflare D1 HTTP API token cho CLI/CI nghiệp vụ (chỉ `deploy-api.yml` dùng `CLOUDFLARE_API_TOKEN` scoped tối thiểu cho `wrangler d1 migrations apply` + `wrangler deploy`).

### 8.1. Cloudflare Bindings (`deploy/maintenance/wrangler.toml` & `apps/api-worker/wrangler.toml`)

| Worker | Loại Binding | Tên Binding | Cấu hình Chuẩn Production | Pha kích hoạt |
| :--- | :--- | :--- | :--- | :---: |
| `writebuddy-maintenance` | **Service Binding** | `HONO_API` | `service = "writebuddy-api-worker"` (0 ms internal hop, `rawBody` nguyên vẹn) | Phase 00 / 03 |
| `writebuddy-maintenance` | **KV Namespace** | `MAINTENANCE_KV` | Bật/tắt `MAINTENANCE_MODE` (`503` + `X-WriteBuddy-Maintenance: 1`) & `ACTIVE_BACKEND` (`vps` → `hono`) | Phase 00 |
| `writebuddy-maintenance` | **Rate Limiting** | `API_RATE_LIMITER` | `[[ratelimits]]` `limit = 60`, `period = 60` (key `CF-Connecting-IP` + route bucket) | Phase 00 |
| `writebuddy-maintenance` | **Rate Limiting** | `AUTH_STRICT_LIMITER` | `[[ratelimits]]` `limit = 15`, `period = 60` (`email-leads`, `shared-comment`, `wait-event`) | Phase 00 |
| `writebuddy-api-worker` | **D1 Database** | `DB` | `writebuddy-db-prod` (**location hint `apac`**, Read Replication bật, `migrations_dir = "../../packages/db-d1/drizzle"`) | Phase 00 |
| `writebuddy-api-worker` | **KV Namespace** | `LEADERBOARD_KV` | Cache bảng xếp hạng & user rank (TTL `300s`) | Phase 01 |
| `writebuddy-api-worker` | **Durable Object** | `PAYMENT_SESSION_DO` | Class `PaymentSessionDO`, `idFromName(orderId)`, SSE + 25s heartbeat + `setAlarm(16m)` UX-only | Phase 01 |
| `writebuddy-api-worker` | **Queue Producer / Consumer** | `EVENTS_QUEUE` | Queue `writebuddy-events-prod` (`max_batch_size = 20`, `max_batch_timeout = 5`, `max_retries = 5`, `dead_letter_queue = "writebuddy-events-dlq-prod"`) | Phase 01 |
| `writebuddy-api-worker` | **R2 Bucket** | `R2_BUCKET` | Bucket production (`tmp/grading-uploads/*` Lifecycle 24h; ảnh đề thi admin; backup `.sql`) | Phase 02 |
| `writebuddy-api-worker` | **Workflow** | `GRADING_WORKFLOW` | Class `GradingWorkflow` (`single`, `from_file`, `full_test`, `rewrite`) | Phase 02 |
| `writebuddy-api-worker` | **Workflow** | `REMOVE_WATERMARK_WORKFLOW` | Class `RemoveWatermarkWorkflow` (GPT Image 2, `retries: { limit: 0 }`) | Phase 02 |
| `writebuddy-api-worker` | **Rate Limiting** | `INTERNAL_RATE_LIMITER` | `[[ratelimits]]` `limit = 60`, `period = 60` (riêng tuyến `/internal/*`) | Phase 02 |
| `writebuddy-api-worker` | **Cron Triggers** | `[triggers] crons` | **`[]` (KHÔNG khai báo — 0 Cron Triggers theo OD-4)** | *(Phase 05)* |

### 8.2. Environment Variables & Secrets (`apps/api-worker` & CI/CD)

| Nhóm | Tên biến / Secret | Loại | Quy tắc Production | Ghi chú Bắt buộc |
| :--- | :--- | :---: | :--- | :--- |
| **Runtime & CORS** | `NODE_ENV`, `APP_VERSION`, `GIT_SHA`, `BUILD_AT` | Var | `production` + metadata build (`GET /version`) | Nạp qua `--var` lúc `wrangler deploy` |
| | `CORS_ORIGIN`, `WEB_APP_ORIGIN` | Var | `https://writebuddy.io.vn,https://app.writebuddy.vn` | Cấm `*`; **KHÔNG** thêm `x-d1-bookmark` (Ruling #2); đủ 5 exposed headers |
| | `DAILY_GRADING_LIMIT` | Var | Khớp prod (`FREE_DAILY_GRADING_LIMIT`) | Trừ nguyên tử trong `user_daily_quotas` |
| **AI Providers** | `OPENAI_API_KEY`, `LEARNING_CONTENT_API_KEY` | **Secret** | Secret production | `maxRetries: 0` trong `GradingWorkflow` |
| | `OPENAI_BASE_URL`, `OPENAI_MODEL`, `OPENAI_MODEL_TASK1`, `OPENAI_VISION_BASE_URL`, `LEARNING_CONTENT_MODEL`, `LEARNING_CONTENT_BASE_URL`, `SAMPLE_ESSAY_IMAGE_HOSTS` | Var | Khớp cấu hình production hiện hữu | Verify Files API ở Gate 0 POC |
| **Auth & Internal** | `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET` | **Secret** | Production / `whsec_...` | Svix verify thẳng `c.req.raw` |
| | `CLERK_PUBLISHABLE_KEY`, `CLERK_AUTHORIZED_PARTIES` | Var | Production key & origins | Truyền vào `verifyToken(...)` |
| | `ADMIN_USER_IDS`, `CONTENT_EDITOR_USER_IDS` | **Secret** | CSV Clerk user IDs | Fail-closed `403` nếu rỗng |
| | **`INTERNAL_SERVICE_TOKEN`** | **Secret** | Ngẫu nhiên `>= 32` bytes (khác mọi token khác) | So sánh SHA-256 + `crypto.subtle.timingSafeEqual`; dùng trên GH Actions `crawl-youpass.yml` |
| | `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET` | **Secret** *(tùy chọn)* | Cloudflare Access Service Token bọc `/internal/*` | Lớp bảo vệ WAF bổ sung trước Worker |
| **Payment & Mail** | `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER`, `RESEND_FROM_EMAIL` | Var | Khớp production hiện hữu | QR URL `qr.sepay.vn` |
| | `SEPAY_API_TOKEN`, **`SEPAY_WEBHOOK_KEY`**, `RESEND_API_KEY` | **Secret** | Bắt buộc khác rỗng (fail-closed `401`) | Resend bắt buộc kèm `Idempotency-Key` |
| **R2 Presign & Obs** | `CLOUDFLARE_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL` | Var | Production R2 bucket | Lifecycle Rule 24h trên `tmp/grading-uploads/` |
| | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `SENTRY_DSN`, `DISCORD_WEBHOOK_URL` | **Secret** | Scoped R2 key + Sentry + Discord deploy/alert | Dùng `aws4fetch` (~5 KB), không dùng `@aws-sdk/client-s3` |

---

## 9. Ma trận Kiểm thử Tổng hợp (`@cloudflare/vitest-plugin`)

| Tầng kiểm thử | Công cụ & Runtime | Phạm vi & Kịch bản Bắt buộc | Pha |
| :--- | :--- | :--- | :---: |
| **Migration & Schema Hygiene** | `node packages/db-d1/scripts/lint-d1-migrations.mjs` | Chặn `PRAGMA foreign_keys = OFF`, `BEGIN/COMMIT/ROLLBACK`; xác nhận `STRICT`, `CHECK(length=24 AND LIKE '%Z')`, `UNIQUE(clerk_id)`. | P0–P4 |
| **Domain Unit Tests** | Vitest (`packages/domain`) | 100% unit tests của 76 file pure TS + Web Crypto `sample-source-identity` (0 import `node:*`/`mongodb`/`@nestjs`). | P0 |
| **Workers + D1 Integration** | **`@cloudflare/vitest-plugin`** (`readD1Migrations` + `applyD1Migrations` trên `workerd`) | Chạy toàn bộ migration Drizzle thật vào D1 Miniflare sạch: `batchInsertD1` (`floor(90/cols)`), `isD1UniqueConstraintError` (`DrizzleQueryError`), 6 `.aggregate()` SQL (đặc biệt `most_improved` full window frame & `admin-users` 500 IDs `json_each`), `resolveEffectiveSubscription` (0 ghi D1 trên `GET`), atomic quota `ON CONFLICT ... WHERE ... RETURNING`, VietQR 24h grace + `cancelled` + crash-replay `transactions`, Svix rawBody, `fflate` ZIP-bomb (`> 2 MB`), `visual-hash-stream`, `GradingWorkflow` (`maxRetries: 0`, `quotaReleased`), `/internal/*` (no CORS, `timingSafeEqual`, `COALESCE` R2 URL, `<= 20 items`, `<= 1 MB`, 60 rpm). | P0–P2 |
| **Edge Gateway & Web Tests** | Node test (`deploy/maintenance`) & Vitest (`apps/web`) | `410 POST /sepay-payment`, Unified CORS 5 exposed headers (không có `x-d1-bookmark`), `[[ratelimits]]`, `checkout.tsx` 3 bug SSE + fallback poll 5–10p sau countdown 0, `submitAndPollJob` (`200`/`202`), Direct-to-R2 Presigned PUT. | P0, P2 |
| **ETL & 3-Tier Reconciliation** | `scripts/etl-mongo-to-d1` + Staging D1 | Pre-flight `bsonSize <= 1.8 MB`, SQL `< 80 KB`/stmt, idempotent rerun 2 lần liên tiếp, đối soát 3 tầng (`COUNT(*)`, `SUM`+`COUNT(DISTINCT)`, SHA-256 1k/bucket) = **0 lệch**. | P3 |
| **E2E & Stress 128 MB RAM** | Staging D1 + Production (`X-Maintenance-Bypass`) | Full Parity 21 controllers + `apps/web`, 10 concurrent DOCX + 5 presigned 10 MB PDF/Img + 1 `remove-watermark` 8 MB (`0` OOM), 1 giao dịch VietQR thật sau bypass. | P2, P3 |

---

## 10. Bảng Ước tính Chi phí Hàng tháng (USD/tháng — 2026)

> **Cơ sở ước tính:** Định mức chính thức gói **Cloudflare Workers Paid ($5.00/tháng)** kiểm chứng ngày 2026-12-19 trong [d1-drizzle-etl-research.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/reports/d1-drizzle-etl-research.md) & [hono-workers-platform-research.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-workers-platform-research.md) (chưa gồm phí sử dụng bên thứ 3: OpenAI / Resend / Clerk).
> - **MVP (20.000 req/tháng):** ~600 lượt chấm AI (~3.000 Workflow steps), ~2.000 Queue events (~6.000 ops), ~100 phiên `PaymentSessionDO`, ~5 GB R2, `< 100 MB` D1.
> - **Growth (200.000 req/tháng):** ~6.000 lượt chấm AI (~30.000 Workflow steps), ~20.000 Queue events (~60.000 ops), ~1.000–3.000 phiên `PaymentSessionDO`, ~30 GB R2, ~1–2 GB D1.

| Thành phần hạ tầng Cloudflare | MVP (20k req/tháng) | Growth (200k req/tháng) | Định mức Miễn phí trong Workers Paid ($5/tháng) |
| :--- | :---: | :---: | :--- |
| **Workers Paid Base** | **$5.00** | **$5.00** | 10M requests, 30M CPU ms, 0 Container |
| **Cloudflare D1 (Primary `apac` + Read Replicas + Time Travel 30d)** | **$0.00** | **$0.00** | 25 tỷ rows read, 50 triệu rows written, 5 GB storage, PITR 30 ngày miễn phí |
| **Durable Objects (`PaymentSessionDO` SSE + 16m alarm)** | **$0.00** | **$0.00 – $1.50** | 1M requests, 400.000 GB-s/tháng (~3.300 phiên worst-case 16p; ~16.000 phiên thực tế 2–3p) |
| **Cloudflare Workflows (`Grading` + `RemoveWatermark`)** | **$0.00** | **$0.00** | 500.000 steps/tháng miễn phí (chờ I/O OpenAI = $0) |
| **Cloudflare Queues (`EVENTS_QUEUE` + `EVENTS_DLQ`)** | **$0.00** | **$0.00** | 1.000.000 operations/tháng (~333k events) miễn phí |
| **Cloudflare KV (`MAINTENANCE_KV` + `LEADERBOARD_KV`) & `[[ratelimits]]`** | **$0.00** | **$0.00** | 10M KV reads, 1M writes, 1 GB miễn phí |
| **Cloudflare R2 (`tmp/grading-uploads/` Lifecycle 24h + ảnh đề)** | **$0.00** | **~$0.30** | 10 GB storage miễn phí (`$0.015`/GB vượt), **$0 egress** |
| **Cloudflare Cron Triggers** | **$0.00** | **$0.00** | **0 Cron Triggers** (tạm dừng theo OD-4) |
| **Database ngoài (VPS / MongoDB Atlas)** | **$0.00** | **$0.00** | **Giải thể hoàn toàn VPS & không cần Atlas ($0 DB)** |
| **TỔNG CHI PHÍ HẠ TẦNG / THÁNG** | **$5.00 / tháng** | **$5.30 – $6.80 / tháng** | Tiết kiệm 100% chi phí VPS + MongoDB Atlas ngay từ ngày đầu |
