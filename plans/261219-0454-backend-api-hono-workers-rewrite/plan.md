---
title: "Kế hoạch Rewrite Toàn bộ Backend API WriteBuddy (apps/api) sang Hono v4 trên 100% Native Cloudflare Workers"
description: "Kế hoạch triển khai 5 pha (Phase 00 -> Phase 04) rewrite toàn bộ apps/api (NestJS 11, 21 controllers, ~19.646 LOC runtime) sang Hono v4 trên 100% Native Cloudflare Workers (0 Cloudflare Container) với Strangler Fig 5 Wave, MongoDB Atlas SG 7.0 + 4-shard MongoPoolDO (maxPoolSize=4, EJSON+typed duplicateKey RPC), Direct-to-R2 Presigned PUT, fflate streaming DOCX, Cloudflare Workflows/Queues/Cron UTC, 5 Go/No-Go Hard Gates (gồm Gate 0 POC + nhánh dự phòng DB-2 D1), và ma trận file ownership không chồng chéo (<200 LOC/file)."
status: pending
priority: P1
effort: 4-6w
repo: /data/projects/Ieltswritingaigrader
tags: [writebuddy, hono, cloudflare-workers, durable-objects, workflows, queues, r2, mongodb-atlas, strangler-fig, rewrite]
created: 2026-12-19
---

# Kế hoạch Triển khai: Rewrite Toàn bộ `apps/api` (NestJS 11) sang Hono v4 trên 100% Native Cloudflare Workers

- **Repository mục tiêu:** `/data/projects/Ieltswritingaigrader`
- **Thư mục kế hoạch:** `/data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/`
- **Tài liệu đầu vào bắt buộc (đã đọc toàn văn & kiểm chứng chéo trực tiếp mã nguồn):**
  - [hono-portability-audit.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-portability-audit.md)
  - [hono-workers-platform-research.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-workers-platform-research.md)
  - [hono-architecture-decision.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-architecture-decision.md)
  - [hono-red-team-review.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-red-team-review.md) *(Section 0 — **5 Phán quyết Trọng tài Bắt buộc** giữ quyền ưu tiên tuyệt đối trên toàn bộ kế hoạch này)*
- **Chuẩn kỹ thuật cứng:** Tên file `kebab-case`, **mọi file mã nguồn mới `< 200` LOC**, không ghi chồng file giữa các pha/track song song, **0 Cloudflare Container** cho toàn bộ API online, trần **128 MB RAM/isolate**, kiểm thử bằng **`@cloudflare/vitest-plugin`** trên `workerd` thật.

---

## 1. 4 Quyết định Chủ sở hữu (Owner Decisions — Mặc định Sẵn sàng Thực thi + Nhánh Dự phòng DB-2)

Toàn bộ 4 quyết định được hợp nhất và khóa theo **5 Phán quyết Trọng tài trong [hono-red-team-review.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-red-team-review.md)** (đặc biệt: nâng cấp upload sang **Direct-to-R2 Presigned PUT Option 4B**, khóa **`maxPoolSize: 4`** cho 4 shard `MongoPoolDO`, và bắt buộc **Stage-0A DB Cutover** trước Strangler Fig):

| # | Hạng mục | Mặc định đã chốt (Ready to Execute) | Chi phí / Trade-off chính | Điều kiện rẽ nhánh / Pivot |
| :---: | :--- | :--- | :--- | :--- |
| **OD-1** | **Chiến lược Database & Stage-0A Cutover** | **DB-1:** Migrate VPS `mongo:7` → **MongoDB Atlas Singapore (`ap-southeast-1`, ghim MongoDB 7.0, Atlas Flex, `0.0.0.0/0` + 5 compensating controls)** ở **Stage-0A (Phase 00)** + **4 DO Shards** (`mongo-pool-0..3`, `locationHint: 'apac'`, **`maxPoolSize: 4`**, `maxIdleTimeMS: 30_000`, EJSON + typed `{ ok: false, duplicateKey: true }` RPC) + **5-Wave Strangler Fig** (rollback `< 10s`/Wave). | MVP **$5–$15/tháng**, 0 ngày ETL 23 collections, giữ nguyên CLI/crawler/evals, cô lập hoàn toàn rủi ro DB khỏi compute. | **Pivot DB-2 (Cloudflare D1 + Drizzle ORM)** ngay **Ngày thứ 2 của Phase 00** nếu **Gate 0 POC FAIL** (lỗi socket/TLS `mongodb@7` trên `workerd`, bundle `>= 20 MiB`, hoặc warm DO `p95 >= 80 ms`) — hoặc nếu Owner chủ động chọn DB-2 để đưa DB về `$0` (chấp nhận +2–3 tuần ETL, trần `2 MB/row` & `100 params/SQL`, Big-Bang cutover; xem [Phụ lục Phase 05](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-04-wave5-admin-cicd-decommission.md#7-phu-luc-phase-05-tuy-chon-chuyen-doi-mongodb-atlas--cloudflare-d1--drizzle-orm)). |
| **OD-2** | **Upload 10 MB & Long AI Grading (Zero-OOM 128 MB)** | **Option 4B + Option 5A (Binding Ruling #3 & #4):**<br>• **Direct-to-R2 Presigned PUT** (`POST /uploads/presign` ký bằng `aws4fetch` ~5 KB, TTL 5m, max 10 MB, R2 Lifecycle 24h) cho PDF/Ảnh ở Wave 4 (`/grading/from-file`).<br>• **`.docx`:** Streaming **`fflate.Unzip`** lọc duy nhất `word/document.xml`, đếm byte thực trong callback, abort **`> 2 MB` uncompressed**, cắt `8000` chars.<br>• **Grading & `remove-watermark`:** **Cloudflare Workflows (`202` + polling + `Idempotency-Key`)**, OpenAI SDK `maxRetries: 0`, truyền ID nhẹ (`< 1 MiB`/step). | Đỉnh RAM Worker ~0 MB với PDF/Ảnh 10 MB, `< 5 MB` với DOCX; 0 timeout 100s/180s; thêm ~2 ngày cập nhật `apps/web` (làm chung 1 đợt với `submitAndPollJob()`). | Giữ tương thích ngược HTTP `200` (VPS) song song `202` (Hono) trên `apps/web` **trước** khi bật KV Wave 4 để bảo toàn rollback `< 10s`. |
| **OD-3** | **Payment Realtime (`checkout.tsx`) & Idempotency** | **Option 6A + State Machine:** **`PaymentSessionDO`** (`idFromName(orderId)`), SSE + heartbeat 25s + **`setAlarm(16m)`**; vá đủ **3 bug SSE** ở `checkout.tsx` trước Wave 3; nâng cấp `transactions` sang state machine **`received → activated`**; `sendPaymentReceipt` qua **Cloudflare Queues + DLQ** + Resend `Idempotency-Key`. | **$0/tháng** tới ~3.300 phiên worst-case (~16.000 phiên thực tế 2–3p); giữ nguyên Clerk `Authorization: Bearer` trên `fetch`. | Chỉ nâng cấp sang DO WebSocket Hibernation (Option 6B) ở giai đoạn sau nếu lưu lượng checkout vượt **3.000 phiên/tháng**. |
| **OD-4** | **Bảo mật P0, 4 Crons UTC, Crawler & Decommission** | (a) Gỡ/chặn **P0 `POST /sepay-payment`** (`404`/`410`) ở NestJS (Phase 00) + tại Edge (trước Wave 1) & fail-closed `SEPAY_WEBHOOK_KEY`.<br>(b) Ánh xạ **đủ 4 Cron Triggers UTC tường minh** (`* * * * *`, **`5 17 * * *`**, **`30 17 * * *`**, **`0 2 * * *`**) + `startOfVietnamDayUtc(now)` + `cron_locks` + bật `DISABLE_SCHEDULERS=true` trên VPS trước Wave 3.<br>(c) Tách YouPass crawler (`magick`) sang GitHub Actions `crawl-youpass.yml` → **0 Cloudflare Container**.<br>(d) Chuyển CI/CD sang `ubuntu-latest` + `wrangler deploy` + `pnpm db:ensure-indexes`, soak 7 ngày 100% Hono rồi giải thể VPS `116.118.9.81`. | Loại bỏ hoàn toàn lỗ hổng giả mạo nạp tiền, dual-cron spam email, và phụ thuộc self-hosted runner trên VPS. | Không có ngoại lệ — bắt buộc cho vận hành an toàn. |

---

## 2. Kiến trúc 100% Native Cloudflare Workers & Luồng Strangler Fig 5 Wave

### 2.1. Kiến trúc Mục tiêu (0 Cloudflare Container)

```mermaid
flowchart LR
  subgraph Clients["Clients & External Webhooks"]
    Web["apps/web (CF Pages / Workers Assets)<br/>Direct-to-R2 PUT + submitAndPollJob (200/202)<br/>checkout.tsx SSE + Polling Fallback"]
    Clerk["Clerk Webhook (Svix rawBody)"]
    SePay["SePay Webhook (Apikey)"]
  end

  subgraph Edge["Cloudflare Edge — 100% Native Workers (0 Container)"]
    Router["writebuddy-maintenance Worker<br/>(method, specificity) ROUTE_MIGRATION_MAP<br/>410 POST /sepay-payment | Unified CORS (5 exposed)<br/>[[ratelimits]] | rawBody intact"]
    Hono["apps/api-worker (Hono v4 + Zod v4)<br/>@writebuddy/domain + @writebuddy/contracts<br/>4 UTC Cron Triggers (cron_locks)"]
    MongoDO["MongoPoolDO (4 Shards: mongo-pool-0..3)<br/>locationHint: apac | maxPoolSize: 4<br/>maxIdleTimeMS: 30s | EJSON + duplicateKey RPC"]
    PayDO["PaymentSessionDO<br/>idFromName(orderId)<br/>SSE + 25s keepalive + setAlarm(16m)"]
    WF["Cloudflare Workflows<br/>GradingWorkflow (maxRetries=0 SDK)<br/>RemoveWatermarkWorkflow (retries=0)"]
    Queue["Cloudflare Queues<br/>EVENTS_QUEUE + EVENTS_DLQ<br/>grading.completed | payment.receipt"]
    KV["Cloudflare KV<br/>MAINTENANCE_KV / ROUTE_MIGRATION_MAP<br/>LEADERBOARD_KV (TTL 5m)"]
  end

  subgraph StorageAndExt["Managed Storage, DB & External APIs"]
    Atlas["MongoDB Atlas SG (ap-southeast-1)<br/>MongoDB 7.0 | DB: writebuddy<br/>0.0.0.0/0 + 5 Compensating Controls"]
    R2["Cloudflare R2 (R2_BUCKET)<br/>tmp/grading-uploads/* (Lifecycle 24h)<br/>Question Images (Native Binding)"]
    ExtAI["OpenAI (gpt-6-luna / gpt-image-2 / Files API)<br/>Clerk | Resend (Idempotency-Key) | Sentry"]
  end

  subgraph Legacy["Legacy VPS (Standby -> Decommission after 7d soak)"]
    VPS["VPS 116.118.9.81 (Caddy + NestJS 11)<br/>DISABLE_SCHEDULERS=true tu Wave 3<br/>Rollback < 10s/Wave qua KV"]
  end

  subgraph OfflineCI["Offline Jobs & CI/CD (ubuntu-latest)"]
    GHA["GitHub Actions<br/>deploy-api.yml (vitest + ensure-indexes + wrangler)<br/>crawl-youpass.yml (ImageMagick CLI)"]
  end

  Web -- "1. Presigned PUT (PDF/Img 10MB)" --> R2
  Web --> Router
  Clerk --> Router
  SePay --> Router
  Router -- "Service Binding HONO_API<br/>(0ms hop, rawBody intact)" --> Hono
  Router -. "Chua migrate / Rollback < 10s" .-> VPS
  Hono --> MongoDO
  Hono --> PayDO
  Hono --> WF
  Hono --> Queue
  Hono --> KV
  Hono --> R2
  WF --> MongoDO
  WF --> R2
  WF --> ExtAI
  WF --> Queue
  Queue --> MongoDO
  Queue --> ExtAI
  MongoDO -- "max 16 conns (4x4)" --> Atlas
  VPS -. "Cung 1 Atlas DB (Stage-0A)" .-> Atlas
  GHA --> Atlas
  GHA --> R2
```

### 2.2. Luồng Strangler Fig 5 Wave & Cắt Atomic Wave 3

```mermaid
sequenceDiagram
  autonumber
  participant Ops as Operator / CI
  participant Edge as writebuddy-maintenance (KV Router)
  participant VPS as VPS NestJS (116.118.9.81)
  participant Hono as apps/api-worker (Hono v4)
  participant Atlas as MongoDB Atlas SG (7.0)

  Note over Ops,Atlas: PHASE 00 — Stage-0A DB Cutover + packages/domain + Gate 0 POC
  Ops->>VPS: PR #1 xoa /sepay-payment + fail-closed SEPAY_WEBHOOK_KEY
  Ops->>VPS: T-20m khoa POST /payment/orders -> cho pending=0 -> stop api -> mongodump
  Ops->>Atlas: mongorestore vao DB writebuddy TRONG + soak 24-48h tren VPS
  Ops->>Hono: Chay Gate 0 POC (workerd + Staging Atlas SG) -> PASS (FAIL -> Pivot DB-2 ngay Ngay 2)

  Note over Ops,Hono: PHASE 01 — Edge Router + Wave 1 (Public/Read) + Wave 2 (User CRUD)
  Ops->>Edge: Deploy (method, specificity) matcher + chan 410 /sepay-payment + [[ratelimits]] + Unified CORS
  Ops->>Edge: KV Wave 1 -> hono (5 public controllers + leaderboard $count/KV) -> Smoke & Rollback drill <10s
  Ops->>Edge: KV Wave 2 -> hono (Clerk JWT + 8 user controllers) -> Smoke & Rollback drill <10s

  Note over Ops,Atlas: PHASE 02 — Wave 3 ATOMIC Cutover (Payment + Webhooks + 4 Crons UTC, ~2m maint)
  Ops->>Edge: Deploy apps/web va 3 bug SSE checkout.tsx TRUOC Wave 3
  Ops->>Edge: T-0: Bat MAINTENANCE_MODE=true (cho pending=0)
  Ops->>VPS: Set DISABLE_SCHEDULERS=true + reload VPS api
  Ops->>Hono: Deploy Wave 3 (PaymentSessionDO + received->activated + EVENTS_QUEUE + 4 UTC Crons)
  Ops->>Edge: 1 lenh KV atomic: /payment/* + /subscription/* + /clerk-webhook -> hono
  Ops->>Edge: Tat Maintenance -> Test giao dich QR that (SSE + Queue receipt + cron_locks)

  Note over Ops,Atlas: PHASE 03 — Wave 4 Grading Workflows + Direct-to-R2 Presigned PUT
  Ops->>Edge: Deploy apps/web (Presigned PUT + submitAndPollJob 200/202) TRUOC Wave 4
  Ops->>Hono: Deploy GradingWorkflow (maxRetries=0) + fflate streaming <=2MB + hash-only Task 1
  Ops->>Edge: KV Wave 4 -> hono (/uploads/presign + /grading*) -> Verify 0 OOM + Rollback drill <10s

  Note over Ops,Atlas: PHASE 04 — Wave 5 Admin + CI/CD ubuntu-latest + Decommission VPS
  Ops->>Hono: Deploy Admin (R2 native + RemoveWatermarkWorkflow retries=0) + crawl-youpass.yml
  Ops->>Edge: KV Wave 5 -> hono (/admin/*) -> 100% traffic tren Hono
  Ops->>Ops: Chuyen deploy-api.yml -> ubuntu-latest + Soak 7 ngay -> Giai the VPS & go NestJS
```

### 2.3. Blueprint Monorepo (`packages/domain` + `apps/api-worker`)

```text
/data/projects/Ieltswritingaigrader/
├── packages/
│   ├── contracts/                         # Giữ nguyên (ESM, Zod ^4.4.3); bổ sung schema Presign & Grading Job ở Phase 03
│   └── domain/                            # MỚI (Phase 00) — @writebuddy/domain (ESM thuần, 0 @nestjs/mongodb/node:*/Buffer/process.env)
│       ├── package.json                   # "type": "module", exports ./ielts, ./grading, ./questions, ./helpers
│       ├── tsconfig.json                  # module: NodeNext, moduleResolution: NodeNext (khớp packages/contracts)
│       └── src/
│           ├── ielts-writing-framework/   # 8 file (chuyển sample-source-identity.ts sang crypto.subtle.digest)
│           ├── grading/                   # 13 file pure (~2.189 LOC: prompts, validators, sanitizer, error norm, cache)
│           ├── writing-questions/         # 14 file pure (~1.376 LOC: guide/sample prompts, echo detector, visual inventory)
│           ├── leaderboard/               # leaderboard-aggregation-builder.ts (plain TS record, bỏ import type mongodb)
│           └── helpers/                   # Pure helpers từ notification, payment, quota, submissions, telemetry, vocabulary
├── apps/
│   ├── api/                               # NestJS 11 hiện hữu (đổi import sang @writebuddy/domain ở Phase 00; gỡ runtime HTTP sau Phase 04)
│   ├── api-worker/                        # MỚI (Phase 00–04) — @writebuddy/api-worker (Hono v4 + 100% Native CF Workers)
│   │   ├── package.json                   # hono, @hono/zod-validator, mongodb@^7, fflate, aws4fetch, @clerk/backend, openai, resend, @sentry/cloudflare, @cloudflare/vitest-plugin
│   │   ├── wrangler.toml                  # compatibility_date >= "2026-08-04", nodejs_compat, DO, Workflows, Queues, R2, KV, 4 UTC Crons
│   │   ├── vitest.config.ts               # defineWorkersConfig + cloudflareTest (@cloudflare/vitest-plugin)
│   │   ├── scripts/ensure-indexes.ts      # CLI `pnpm db:ensure-indexes` (tách toàn bộ EnsureIndexesService & onModuleInit khỏi DO boot)
│   │   └── src/
│   │       ├── index.ts                   # Entrypoint: fetch (Hono + Sentry), scheduled (4 UTC Crons), queue (EVENTS_QUEUE)
│   │       ├── env.ts                     # Typed Bindings/Vars/Secrets interface
│   │       ├── db/                        # mongo-pool-do.ts, mongo-client-proxy.ts, ejson-codec.ts, shard-router.ts (mỗi file < 200 LOC)
│   │       ├── middleware/                # error-handler.ts, clerk-auth.ts, admin-guard.ts, rate-limit-headers.ts
│   │       ├── routes/                    # public/* (Wave 1), user/* (Wave 2), payment/* & webhooks/* (Wave 3), grading/* & uploads/* (Wave 4), admin/* (Wave 5)
│   │       ├── durable-objects/           # payment-session-do.ts (Wave 3)
│   │       ├── workflows/                 # grading-workflow.ts (Wave 4), remove-watermark-workflow.ts (Wave 5)
│   │       ├── queues/                    # events-consumer.ts, tracking-batch-recompute.ts, email-dispatch.ts
│   │       ├── crons/                     # vn-time.ts, cron-lock.ts, expire-orders.ts, subscription-lifecycle.ts
│   │       └── extraction/                # docx-stream-extractor.ts (fflate.Unzip <= 2MB), visual-hash-stream.ts
│   └── web/                               # Sửa có khoanh vùng: checkout.tsx (Phase 02), api-client.ts + upload presign/poll (Phase 03)
├── deploy/
│   └── maintenance/                       # Nâng cấp thành Edge Strangler Router ở Phase 01 ((method, specificity), 410 /sepay-payment, [[ratelimits]], Unified CORS)
└── .github/workflows/
    ├── deploy-api.yml                     # Chuyển sang ubuntu-latest + vitest + ensure-indexes + wrangler deploy (Phase 04)
    └── crawl-youpass.yml                  # MỚI (Phase 04) — Chạy YouPass ImageMagick CLI crawler ngoài Workers
```

### 2.4. Extension Trace (Ranh giới Biến thể Tiếp theo)

- **Seam 1 — `apps/api-worker/src/db/` (Repository ↔ `MongoPoolDO` EJSON RPC):** Hợp đồng ổn định là tầng service chỉ truyền/nhận plain object + hex ID string + kết quả typed `{ ok: true, data } | { ok: false, duplicateKey: true }`. Nếu **Gate 0 POC FAIL** (hoặc ở Phụ lục Phase 05 muốn chuyển sang DB-2 D1 + Drizzle), chỉ thay thế lớp repository adapter trong `src/db/` mà giữ nguyên 100% Hono routes, `packages/domain`, Workflows, Queues, R2 và `PaymentSessionDO`. Không xây ORM abstraction thừa ở Phase 00–04.
- **Seam 2 — `deploy/maintenance` (`ROUTE_MIGRATION_MAP` matcher):** Hợp đồng ổn định là `resolveRouteTarget(method, pathname, map)` trả `'hono' | 'vps' | 'block_410'` trước khi chạm body stream (`rawBody` nguyên vẹn). Sau khi giải thể VPS ở Phase 04, rút gọn `ROUTE_MIGRATION_MAP` về direct Service Binding `env.HONO_API` mà không đổi hợp đồng Maintenance `503` / CORS / bypass.

---

## 3. Lộ trình 5 Pha & Mục lục Tài liệu Chi tiết

| Pha | File chi tiết | Mục tiêu cốt lõi | Thời lượng dự kiến | Hard Gate bắt buộc để qua pha |
| :--- | :--- | :--- | :---: | :--- |
| **Phase 00** | [phase-00-db-cutover-domain-and-poc.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-00-db-cutover-domain-and-poc.md) | Pre-flight 6 ẩn số (`db.stats()`, `TZ`, SePay dashboard, DNS TTL); PR #1 gỡ P0 `/sepay-payment` + fail-closed `SEPAY_WEBHOOK_KEY`; **Stage-0A DB Cutover** (VPS `mongo:7` → Atlas SG 7.0 + 5 compensating controls + soak 24–48h); tách 76 file pure TS sang `packages/domain`; dựng `apps/api-worker` + `MongoPoolDO` (4 shards, `maxPoolSize: 4`, EJSON + typed `duplicateKey`) + `pnpm db:ensure-indexes`; chạy **Gate 0 POC** (fail → pivot DB-2 ngày 2). | 4–6 ngày *(gồm 24–48h soak VPS)* | **Gate 0 (POC Benchmarks & OpenAI Files/URL)** + **Gate 2 (phần P0 NestJS)** + **Gate 4 (CI `ensure-indexes`)** |
| **Phase 01** | [phase-01-wave1-2-edge-router-public-user.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-01-wave1-2-edge-router-public-user.md) | Nâng cấp `deploy/maintenance` với **`(method, specificity)` route matcher**, chặn `410` `POST /sepay-payment`, hợp nhất CORS (5 exposed headers) + `[[ratelimits]]`; **Wave 1** (5 public controllers + `$count` leaderboard + KV cache); **Wave 2** (Clerk JWT + 8 user controllers + bỏ `.toArray()` unbounded ở `/tracking` + typed `duplicateKey` ở `/quota`); `@cloudflare/vitest-plugin` + cắt KV + rollback drill `< 10s`. | 6–8 ngày | **Gate 1 (phần Mongo DO `$count` & bỏ `.toArray()`)** + **Gate 2 (Edge P0, Matcher, CORS 5 headers)** + **Gate 4 (Vitest + Rollback `< 10s`)** |
| **Phase 02** | [phase-02-wave3-atomic-payment-webhooks-crons.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-02-wave3-atomic-payment-webhooks-crons.md) | Vá đủ **3 bug SSE** ở `checkout.tsx` **TRƯỚC Wave 3**; `PaymentSessionDO` (`idFromName(orderId)` SSE + `setAlarm(16m)`); state machine `transactions` **`received → activated`**; `EVENTS_QUEUE` + DLQ (`sendPaymentReceipt` + Resend `Idempotency-Key` + rethrow transient); Svix `c.req.raw` `/clerk-webhook`; **đủ 4 UTC Crons** (`* * * * *`, `5 17 * * *`, `30 17 * * *`, `0 2 * * *` + `startOfVietnamDayUtc` + `cron_locks` + `DISABLE_SCHEDULERS=true` trên VPS); **Playbook cắt Atomic Wave 3 (~2m)** + test QR thật. | 5–7 ngày | **Gate 2 (Atomic Wave 3, `checkout.tsx`, `DISABLE_SCHEDULERS`, 4 UTC Crons)** + **Gate 3 (Payment state machine & Queue Resend idempotency)** |
| **Phase 03** | [phase-03-wave4-grading-workflows-r2-upload.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-03-wave4-grading-workflows-r2-upload.md) | **Direct-to-R2 Presigned PUT** (`POST /uploads/presign`, `aws4fetch`, TTL 5m, max 10 MB, Lifecycle 24h); streaming **`fflate.Unzip`** (`<= 2 MB` uncompressed, chống ZIP-bomb, `8000` chars); nhánh **hash-only streaming** trong `question-visual-content-identity.ts`; **Cloudflare Workflows (`202` + `grading_jobs` `Idempotency-Key`, OpenAI `maxRetries: 0`, upsert `essays` theo `jobId`, `quotaReleased` guard)**; Queue `grading.completed` (batch dedupe `userId` + auto-email Resend `Idempotency-Key`); deploy `apps/web` (`200`/`202` + Presigned PUT) **TRƯỚC** KV Wave 4. | 7–10 ngày | **Gate 1 (128 MB RAM: Presigned PUT, `fflate` ZIP-bomb, hash-only)** + **Gate 3 (Workflows `maxRetries: 0`, `quotaReleased`, Queue DLQ)** + **Gate 4 (Rollback `< 10s`)** |
| **Phase 04** | [phase-04-wave5-admin-cicd-decommission.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-04-wave5-admin-cicd-decommission.md) | Gỡ 4 điểm coupling Admin ↔ crawler; `upload-image` dùng R2 native binding; `remove-watermark` GPT Image 2 Workflow (`retries: { limit: 0 }`, `<= 8 MB`, chunked `b64_json`); `crawl-youpass.yml` GitHub Actions; chuyển `deploy-api.yml` + `validate-api-deploy-workflow.mjs` sang `ubuntu-latest` + `@cloudflare/vitest-plugin` + `pnpm db:ensure-indexes` + `wrangler deploy`; soak 7 ngày 100% Hono → giải thể VPS `116.118.9.81`, dọn `ROUTE_MIGRATION_MAP`, gỡ NestJS runtime; kèm **Phụ lục Phase 05 (DB-2 D1 tùy chọn)**. | 5–10 ngày *(gồm 7 ngày soak 100% Hono)* | **Gate 1 (`remove-watermark <= 8 MB` Workflow)** + **Gate 4 (Full Parity, CI `ubuntu-latest`, 7d Soak & Clean Decommission)** |

---

## 4. Ma trận Phân quyền Sở hữu File Độc quyền (Disjoint File Ownership — `< 200 LOC`/File Mới)

> **Quy tắc cứng:** Không có 2 vai trò hay 2 track song song nào được phép sửa cùng 1 file. Mọi file mã nguồn mới tạo đặt tên `kebab-case` và giới hạn **`< 200` LOC**. Đường dẫn tính từ `/data/projects/Ieltswritingaigrader/`.

| Pha / Track | Phụ thuộc | Vai trò sở hữu | Danh sách file ĐỘC QUYỀN được tạo / chỉnh sửa | Ràng buộc biên giới |
| :--- | :--- | :--- | :--- | :--- |
| **Planning** *(hiện tại)* | Không | `Planner (WriteBuddy)` | `plans/261219-0454-backend-api-hono-workers-rewrite/plan.md`<br>`plans/261219-0454-backend-api-hono-workers-rewrite/phase-00-*.md` .. `phase-04-*.md` | Chỉ lập kế hoạch; cấm sửa `apps/*`, `packages/*`, `deploy/*`, `.github/*`, `docs/*`, `reports/*`. |
| **P0-Track-A (P0 SePay & VPS Flag)** *(song song P0-Track-B & P0-Track-C)* | Pre-flight #3 | `Fullstack Dev (WriteBuddy)` | • **XÓA:** `apps/api/src/payment/sepay-public-webhook.controller.ts`<br>• **SỬA:** `apps/api/src/payment/payment.module.ts`, `apps/api/src/payment/payment.controller.ts` *(fail-closed `SEPAY_WEBHOOK_KEY`)*<br>• **SỬA:** `apps/api/src/app.module.ts` *(thêm guard `DISABLE_SCHEDULERS=true` tắt `ScheduleModule.forRoot()` cho Wave 3)*<br>• **TẠO:** `apps/api/src/payment/payment.controller.test.ts` *(~125 LOC)* | Chỉ chạm 4 file trên trong `apps/api/src/`. Deploy VPS trước Stage-0A DB Cutover. |
| **P0-Track-B (`packages/domain`)** *(song song P0-Track-A & P0-Track-C)* | Planning | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `packages/domain/package.json`, `packages/domain/tsconfig.json`, `packages/domain/vitest.config.ts`<br>• **TẠO:** `packages/domain/src/**` *(di chuyển 76 file pure TS + chuyển `sample-source-identity.ts` sang Web Crypto + tách `leaderboard-aggregation-builder.ts` bỏ import `mongodb`)*<br>• **SỬA:** re-export/import trong `apps/api/src/{ielts-writing-framework,grading,writing-questions,leaderboard,notification,quota,submissions,telemetry,vocabulary}/` & `apps/api/package.json` *(thêm `@writebuddy/domain: workspace:*`)* | Cấm chạm `apps/api/src/payment/*`, `apps/api/src/app.module.ts`, `apps/api-worker/*`, `deploy/*`. |
| **P0-Track-C (`apps/api-worker` Skeleton + `MongoPoolDO` + POC)** *(song song P0-Track-A & P0-Track-B)* | Planning | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/package.json`, `tsconfig.json`, `wrangler.toml`, `vitest.config.ts`<br>• **TẠO:** `apps/api-worker/src/env.ts` *(~90 LOC)*, `src/index.ts` *(~95 LOC)*<br>• **TẠO:** `apps/api-worker/src/db/ejson-codec.ts` *(~95 LOC)*, `src/db/rpc-types.ts` *(~85 LOC)*, `src/db/mongo-pool-do.ts` *(~180 LOC)*, `src/db/mongo-client-proxy.ts` *(~165 LOC)*, `src/db/shard-router.ts` *(~55 LOC)*<br>• **TẠO:** `apps/api-worker/scripts/ensure-indexes.ts` *(~165 LOC)*, `apps/api-worker/scripts/poc-bench.ts` *(~155 LOC)*<br>• **TẠO:** `apps/api-worker/test/mongo-pool-do.test.ts` *(~170 LOC)*<br>• **SỬA:** `package.json` *(root: thêm `"db:ensure-indexes"`)* | Chỉ tạo mới trong `apps/api-worker/*` + 1 script root. Cấm chạm `apps/api/*`, `packages/domain/*`, `deploy/*`. |
| **P1-Track-A (`deploy/maintenance` Edge Router)** *(song song P1-Track-B)* | Gate 0 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `deploy/maintenance/src/route-matcher.js` *(~125 LOC — `(method, specificity)` + `410 /sepay-payment`)*, `deploy/maintenance/src/edge-rate-limit.js` *(~75 LOC)*, `deploy/maintenance/tests/route-matcher.test.mjs` *(~165 LOC)*<br>• **SỬA:** `deploy/maintenance/src/config.js`, `deploy/maintenance/src/http-headers.js` *(5 exposed headers + `Idempotency-Key`)*, `deploy/maintenance/src/worker.js` *(Service Binding `HONO_API` + `rawBody` nguyên vẹn)*, `deploy/maintenance/wrangler.toml`, `deploy/maintenance/tests/worker.test.mjs` | Nằm ngoài `pnpm-workspace.yaml`. Cấm chạm `apps/*`, `packages/*`. |
| **P1-Track-B (Wave 1 Public + Wave 2 User Routes)** *(song song P1-Track-A)* | Gate 0 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/src/middleware/{error-handler,clerk-auth,optional-auth,cors-headers}.ts` *(mỗi file `< 130 LOC`)*<br>• **TẠO:** `apps/api-worker/src/routes/public/{health-version,writing-questions,leaderboard,vocabulary,email-leads}.ts` + `src/services/leaderboard-rank.ts` *(`$count`)* + `src/services/leaderboard-cache.ts` *(KV)* *(mỗi file `< 190 LOC`)*<br>• **TẠO:** `apps/api-worker/src/routes/user/{user-settings,onboarding,submissions,shared-submissions,feedback,tracking,telemetry,quota}.ts` + `src/services/{submission-queries,tracking-stats,quota-service}.ts` *(mỗi file `< 190 LOC`)*<br>• **TẠO:** `apps/api-worker/test/{wave1-public,wave2-user,quota-duplicate-key}.test.ts` *(mỗi file `< 190 LOC`)*<br>• **SỬA:** `apps/api-worker/src/index.ts` *(mount Wave 1 & Wave 2 routers)* | Chỉ thao tác trong `apps/api-worker/*`. Mọi file mới `< 200 LOC`. |
| **P2-Track-A (Web `checkout.tsx` SSE Fix)** *(song song P2-Track-B)* | Phase 01 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/web/src/app/checkout-order-stream.ts` *(~135 LOC — `!res.ok`, premature `done` → polling, `{ stream: true }` + line buffer)*, `apps/web/test/checkout-order-stream.test.ts` *(~155 LOC)*<br>• **SỬA:** `apps/web/src/routes/_fullscreen/checkout.tsx` | Chỉ chạm 3 file web checkout; deploy production **TRƯỚC** Wave 3 cutover. |
| **P2-Track-B (Wave 3 Payment DO, Queues, Webhooks, 4 UTC Crons)** *(song song P2-Track-A)* | Phase 01 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/src/durable-objects/payment-session-do.ts` *(~165 LOC)*<br>• **TẠO:** `apps/api-worker/src/services/{payment-service,payment-state-machine,subscription-service,resend-client}.ts` *(mỗi file `< 185 LOC`)*<br>• **TẠO:** `apps/api-worker/src/routes/payment/{orders,sepay-webhook,subscription}.ts`, `src/routes/webhooks/clerk-webhook.ts` *(Svix `c.req.raw`, `< 150 LOC`)*<br>• **TẠO:** `apps/api-worker/src/queues/{events-consumer,payment-receipt-handler}.ts` *(rethrow transient + Resend `Idempotency-Key`)*<br>• **TẠO:** `apps/api-worker/src/crons/{vn-time,cron-lock,expire-orders,subscription-lifecycle,scheduler}.ts` *(4 UTC crons + `startOfVietnamDayUtc`)*<br>• **TẠO:** `apps/api-worker/test/{payment-state-machine,payment-session-do,clerk-webhook,crons-utc}.test.ts` *(mỗi file `< 190 LOC`)*<br>• **SỬA:** `apps/api-worker/src/index.ts`, `apps/api-worker/wrangler.toml` *(PaymentSessionDO, EVENTS_QUEUE + DLQ, 4 crons)* | Chỉ thao tác trong `apps/api-worker/*`. Không chạm `apps/web/*`. |
| **P3-Track-A (Contracts + Web Async `200`/`202` & Presigned PUT)** *(song song P3-Track-B)* | Phase 02 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `packages/contracts/src/grading-job.ts` *(~95 LOC)*, `packages/contracts/src/upload-presign.ts` *(~65 LOC)*<br>• **SỬA:** `packages/contracts/src/index.ts`<br>• **TẠO:** `apps/web/src/app/grading-job-poller.ts` *(~130 LOC — hỗ trợ `200` VPS + `202` Hono + `Idempotency-Key`)*, `apps/web/src/app/r2-presigned-upload.ts` *(~95 LOC)*, `apps/web/test/{grading-job-poller,r2-presigned-upload}.test.ts` *(mỗi file `< 160 LOC`)*<br>• **SỬA:** `apps/web/src/app/api-client.ts` *(bọc `submitAndPollJob()` tại 4 điểm grading + presigned upload)* | Chỉ chạm `packages/contracts/*` & `apps/web/*`. Deploy web **TRƯỚC** khi bật KV Wave 4. |
| **P3-Track-B (Wave 4 Grading Workflows, Presign R2, `fflate`, Hash-Only)** *(song song P3-Track-A)* | Phase 02 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/src/extraction/{docx-stream-extractor,visual-hash-stream,r2-presigner,openai-file-bridge}.ts` *(mỗi file `< 175 LOC`)*<br>• **TẠO:** `apps/api-worker/src/routes/uploads/presign.ts` *(~110 LOC)*, `apps/api-worker/src/routes/grading/{submit-routes,job-status}.ts` *(mỗi file `< 180 LOC`)*<br>• **TẠO:** `apps/api-worker/src/workflows/{grading-workflow,grading-steps,grading-compensation}.ts` *(OpenAI `maxRetries: 0`, upsert `essays` theo `jobId`, `quotaReleased`, `< 190 LOC`)*<br>• **TẠO:** `apps/api-worker/src/queues/{grading-completed-handler,grading-email-service}.ts` *(batch dedupe `userId` + Resend `Idempotency-Key` + rethrow transient)*<br>• **TẠO:** `apps/api-worker/test/{docx-zip-bomb,visual-hash-stream,grading-workflow,grading-queue}.test.ts` *(mỗi file `< 190 LOC`)*<br>• **SỬA:** `apps/api-worker/src/index.ts`, `apps/api-worker/wrangler.toml`, `apps/api-worker/src/queues/events-consumer.ts` | Chỉ thao tác trong `apps/api-worker/*`. Không chạm `apps/web/*` hay `packages/contracts/*`. |
| **P4-Track-A (Wave 5 Admin & Remove-Watermark Workflow)** *(song song P4-Track-B)* | Phase 03 PASS | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/src/routes/admin/{admin-me,admin-feedback,admin-users,admin-questions,admin-usage-stats}.ts` *(mỗi file `< 185 LOC`)*<br>• **TẠO:** `apps/api-worker/src/services/{admin-crawl-run-mapper,admin-r2-upload,admin-users-query}.ts` *(bounded pagination/projection, R2 native binding, `< 175 LOC`)*<br>• **TẠO:** `apps/api-worker/src/workflows/remove-watermark-workflow.ts` *(~165 LOC — `retries: { limit: 0 }`, `<= 8 MB`, chunked `b64_json`)*<br>• **TẠO:** `apps/api-worker/test/{wave5-admin,remove-watermark-workflow}.test.ts` *(mỗi file `< 190 LOC`)*<br>• **SỬA:** `apps/api-worker/src/index.ts`, `apps/api-worker/wrangler.toml` | Chỉ thao tác trong `apps/api-worker/*`. Gỡ sạch coupling crawler. |
| **P4-Track-B (CI/CD `ubuntu-latest` + YouPass GH Actions + Decommission)** *(song song P4-Track-A; bước xóa NestJS chạy sau 7d soak)* | Phase 03 PASS *(xóa NestJS sau 7 ngày soak)* | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `.github/workflows/crawl-youpass.yml` *(~85 LOC)*<br>• **SỬA:** `.github/workflows/deploy-api.yml` *(chuyển `ubuntu-latest` + `@cloudflare/vitest-plugin` + `pnpm db:ensure-indexes` + `wrangler deploy` + Discord notify)*<br>• **SỬA:** `scripts/validate-api-deploy-workflow.mjs` *(contract check cho Workers deploy)*<br>• **SAU 7 NGÀY SOAK:** dọn `ROUTE_MIGRATION_MAP` trong `deploy/maintenance/`, gỡ NestJS HTTP runtime khỏi `apps/api/` (chỉ giữ CLI offline nếu cần) | Không sửa `apps/api-worker/*`. Xóa NestJS chỉ thực hiện sau khi đủ 7 ngày soak 100% Hono xanh. |
| **QA Verification** *(mỗi pha)* | Sau Dev mỗi pha | `Tester (WriteBuddy)` | `plans/261219-0454-backend-api-hono-workers-rewrite/reports/qa-phase-00.md` .. `qa-phase-04.md` | **Read-only** với mã nguồn; thực thi ma trận `@cloudflare/vitest-plugin` & 5 Go/No-Go Hard Gates. |
| **Code Review** *(mỗi pha)* | Sau Dev mỗi pha | `Code Reviewer (WriteBuddy)` | `plans/261219-0454-backend-api-hono-workers-rewrite/reports/review-phase-00.md` .. `review-phase-04.md` | **Read-only** với mã nguồn; kiểm soát `< 200 LOC`, EJSON/duplicateKey, zero-OOM 128 MB, fail-closed auth, idempotency. |
| **Docs Sync** *(sau Phase 04)* | Phase 04 Go-Live PASS | `Docs Manager (WriteBuddy)` | `docs/deployment-guide.md`, `docs/cloudflare-migration-maintenance-runbook.md`, `apps/api-worker/README.md` *(mới)* | **Read-only** với code/test; đồng bộ tài liệu vận hành & kiến trúc Hono Workers. |
| **Git & Release** *(mỗi PR/Wave)* | QA + Review PASS | `Git Manager (WriteBuddy)` | Không sửa nội dung code; quản lý branch, PR theo pha/track, commit hygiene, tag release (`v*-hono-waveN`). | Đảm bảo mỗi PR tương ứng đúng 1 track/pha độc lập. |

---

## 5. Đầy đủ 5 Go/No-Go Hard Gates (Khóa Cứng từ Red-Team Section 0)

> **Quy tắc tuyệt đối:** Không được bước sang Wave/Pha kế tiếp nếu **bất kỳ** điều kiện nào trong Gate tương ứng ở trạng thái **FAIL**.

| Gate | Pha áp dụng | Tiêu chí PASS đo lường được | Lệnh / Kịch bản Kiểm chứng Bắt buộc | Hành động nếu FAIL |
| :--- | :---: | :--- | :--- | :--- |
| **Gate 0 — Phase-0 POC (`workerd` thật + Staging Atlas SG)** | Phase 00 *(NO-GO trước Wave 1)* | 1. Bundle `apps/api-worker` uncompressed **`< 20 MiB`**; startup time **`< 500 ms`**.<br>2. Warm `MongoPoolDO` (`locationHint: 'apac'`, `maxPoolSize: 4`) `findOne` **`p95 < 80 ms`**.<br>3. Idle **15 phút** + mô phỏng drop socket reconnect **`100%`** (0 lỗi 500); tổng Atlas connections **`<= 16`**.<br>4. EJSON RPC round-trip giữ nguyên `ObjectId`, `Date`, `$facet`, pipeline update **VÀ** trả typed `{ ok: false, duplicateKey: true }` cho lỗi `11000`.<br>5. 20 concurrent requests đạt **`0` OOM** & DO GB-s ước tính **`< 20%`** free tier (`< 80k GB-s/th`).<br>6. Verify **OpenAI Files API / R2 signed URL** hoạt động thông suốt với `OPENAI_BASE_URL` & `OPENAI_VISION_BASE_URL` thực tế. | `pnpm --filter @writebuddy/api-worker exec wrangler deploy --dry-run --outdir dist`; `pnpm --filter @writebuddy/api-worker test`; `tsx apps/api-worker/scripts/poc-bench.ts --env staging`; Atlas Metrics snapshot; probe OpenAI Files API qua custom `OPENAI_BASE_URL`. | Thử fallback seedlist URI `mongodb://` (bỏ SRV) nếu lỗi DNS. **Nếu vẫn FAIL → DỪNG DB-1 ngay Ngày thứ 2 và kích hoạt Pivot sang DB-2 (D1 + Drizzle).** |
| **Gate 1 — 128 MB RAM & Zero-OOM** | Phase 01, 03, 04 | 1. Đã viết lại `higherCount` (+ `$lookup`) ở `leaderboard` sang **`$count`**; đã loại bỏ toàn bộ `.toArray()` không giới hạn ở `tracking` & `subscription`; giới hạn pagination/projection ở `admin-users`.<br>2. `fflate.Unzip` streaming lọc riêng `word/document.xml`, đếm byte thực trong callback, **abort ngay khi `> 2 MB` uncompressed** (ZIP-bomb 50 KB → 100 MB trả `413`/`400`, RAM không tăng đột biến).<br>3. `/grading/from-file` dùng **Direct-to-R2 Presigned PUT** (`<= 10 MB`, R2 Lifecycle 24h) + nhánh **hash-only streaming** cho `gradeEssay` (0 base64 trong RAM).<br>4. `remove-watermark` chạy trong Workflow (`retries: { limit: 0 }`), cap ảnh **`<= 8 MB`**, decode `b64_json` chunked sang `Uint8Array`.<br>5. Stress test Staging (10 concurrent DOCX + 5 presigned 10 MB PDF/Img + 2 `full-test` + 1 `remove-watermark` 8 MB): **`0` OOM (`exceeded memory limit`)**. | `pnpm --filter @writebuddy/api-worker test -- docx-zip-bomb visual-hash-stream`; Staging memory soak test + Cloudflare Workers Logs (`outcome !== 'exceededMemory'`). | Chặn cutover Wave 4/5; giảm chunk size / thêm projection / kiểm tra leak reference trong `ArrayBuffer`. |
| **Gate 2 — Atomic Cutover, Edge Matcher & P0 Security** | Phase 00, 01, 02 | 1. `POST /sepay-payment` trả **`404`** (VPS) và **`410`** tại Edge `writebuddy-maintenance` **TRƯỚC Wave 1**; `SEPAY_WEBHOOK_KEY` fail-closed **`401`**.<br>2. `ROUTE_MIGRATION_MAP` dùng **`(method, specificity)` matcher** (cấm `startsWith` thô), pass 100% test xung đột (`/submissions/:id/share` vs `/submissions/:id`, `/admin/questions/crawl` & `/crawl-status` vs `/admin/questions/:id`, `/grading/*`).<br>3. Unified CORS (`credentials: true`, explicit `CORS_ORIGIN`, `allowHeaders` gồm `Idempotency-Key` & `X-Maintenance-Bypass`, đủ **5 exposed headers**) + `[[ratelimits]]` tại Gateway; `rawBody` nguyên vẹn cho Svix (`200`/`401`).<br>4. Vá đủ **3 bug `checkout.tsx`** và bật **`DISABLE_SCHEDULERS=true`** trên VPS **TRƯỚC Wave 3**; cắt **atomic** `/payment/*` + `/subscription/*` + `/clerk-webhook` + đủ **4 UTC Crons** (`* * * * *`, `5 17 * * *`, `30 17 * * *`, `0 2 * * *`). | `curl -s -o /dev/null -w "%{http_code}" -X POST https://api.writebuddy.io.vn/sepay-payment` (`410`/`404`); `cd deploy/maintenance && npm test`; `pnpm --filter @writebuddy/web test -- checkout-order-stream`; Svix live replay; giao dịch QR thật trên prod Wave 3. | Dừng Wave ngay; không bao giờ tách webhook SePay ra khỏi SSE `PaymentSessionDO` hoặc chạy song song 2 bộ cron. |
| **Gate 3 — End-to-End Idempotency & No Double-Charge** | Phase 02, 03 | 1. `transactions` dùng state machine **`received → activated`** (mô phỏng crash sau insert `sepayId` → replay webhook vẫn kích hoạt Pro thành công, không bị nuốt bởi `11000`).<br>2. `grading_jobs/{jobId}` unique `{ userId, idempotencyKey }` + reserve quota nguyên tử **TRƯỚC** `GRADING_WORKFLOW.create({ id: jobId })`; OpenAI SDK **`maxRetries: 0`**; upsert `essays` theo `jobId` (0 doc mồ côi `overallBand: 0`); `releaseSlots(..., reservedDateKey)` bảo vệ bằng cờ `quotaReleased`.<br>3. `EVENTS_QUEUE` truyền **Resend `Idempotency-Key`** và **rethrow lỗi transient** (xác nhận message rơi vào `EVENTS_DLQ` sau max retries); `TrackingStats` dedupe `userId` theo batch. | `@cloudflare/vitest-plugin` tests (`payment-state-machine.test.ts`, `grading-workflow.test.ts`, `grading-queue.test.ts`) mô phỏng crash giữa chừng + replay webhook + 429/500 Resend/OpenAI. | Chặn bật KV Wave 3/4; sửa idempotency guard trước khi chạy tiền thật hoặc gọi `gpt-6-luna`. |
| **Gate 4 — Ops, Test Parity, Rollback & Clean Decommission** | Phase 00–04 | 1. Toàn bộ `EnsureIndexesService` & `onModuleInit` tạo index đã tách ra `pnpm db:ensure-indexes` (0 lệnh `createIndex` trong DO/Worker boot).<br>2. **`@cloudflare/vitest-plugin`** contract tests pass **100%** trên `workerd` thật + `pnpm run test:ci` xanh.<br>3. Diễn tập **KV rollback `< 10 giây`** thành công cho **từng Wave (1→5)** trước khi giữ traffic chính thức.<br>4. `.github/workflows/deploy-api.yml` chạy sạch trên **`ubuntu-latest`** (`vitest` + `pnpm db:ensure-indexes` + `wrangler deploy` + verify `/health` & `/version` + Discord notify).<br>5. Soak **7 ngày** liên tiếp 100% traffic trên Hono Workers (0 OOM, 0 lỗi thanh toán, 0 lệch cron) trước khi giải thể VPS `116.118.9.81` và gỡ NestJS. | `pnpm run test:ci`; `pnpm --filter @writebuddy/api-worker test`; log timed KV rollback `< 10s`; GitHub Actions `ubuntu-latest` green run; báo cáo soak 7 ngày. | Giữ VPS standby (stopped, `DISABLE_SCHEDULERS=true`) cho tới khi đủ 7 ngày sạch sự cố. |

---

## 6. Bảng Đầy đủ Cloudflare Bindings, Environment Vars & Secrets

> **Nguyên tắc bảo mật:** Không bao giờ commit secrets vào `wrangler.toml` hay git. Toàn bộ secret nạp qua `wrangler secret put <KEY>` (tách riêng Production và `[env.staging]`).

### 6.1. Cloudflare Bindings (`apps/api-worker/wrangler.toml` & `deploy/maintenance/wrangler.toml`)

| Worker | Loại Binding | Tên Binding | Cấu hình Chuẩn Production | Pha kích hoạt |
| :--- | :--- | :--- | :--- | :---: |
| `writebuddy-maintenance` | **Service Binding** | `HONO_API` | `service = "writebuddy-api-worker"` (0 ms internal hop, `rawBody` intact) | Phase 01 |
| `writebuddy-maintenance` | **KV Namespace** | `MAINTENANCE_KV` | Giữ nguyên KV hiện tại + key `ROUTE_MIGRATION_MAP` (JSON versioned) | Phase 01 |
| `writebuddy-maintenance` | **Rate Limiting** | `API_RATE_LIMITER` | `[[ratelimits]]` `limit = 60`, `period = 60` (key theo `CF-Connecting-IP` + bucket) | Phase 01 |
| `writebuddy-maintenance` | **Rate Limiting** | `AUTH_STRICT_LIMITER` | `[[ratelimits]]` `limit = 15`, `period = 60` (cho `email-leads`, `shared-comment`, `wait-event`) | Phase 01 |
| `writebuddy-api-worker` | **Durable Object** | `MONGO_POOL_DO` | Class `MongoPoolDO`, 4 shards `mongo-pool-0..3`, **`locationHint: 'apac'`**, `new_classes` migration | Phase 00 |
| `writebuddy-api-worker` | **KV Namespace** | `LEADERBOARD_KV` | Cache bảng xếp hạng & user rank (TTL 300s) | Phase 01 |
| `writebuddy-api-worker` | **Durable Object** | `PAYMENT_SESSION_DO` | Class `PaymentSessionDO`, `idFromName(orderId)`, SSE + `setAlarm(16m)` | Phase 02 |
| `writebuddy-api-worker` | **Queue Producer** | `EVENTS_QUEUE` | Queue `writebuddy-events-prod` (`max_retries = 5`, `dead_letter_queue = "writebuddy-events-dlq-prod"`) | Phase 02 |
| `writebuddy-api-worker` | **Queue Consumer** | `writebuddy-events-prod` | `max_batch_size = 20`, `max_batch_timeout = 5` (xử lý `payment.receipt`, `grading.completed`) | Phase 02 & 03 |
| `writebuddy-api-worker` | **R2 Bucket** | `R2_BUCKET` | Bucket production (`tmp/grading-uploads/*` có Lifecycle 24h; ảnh đề thi admin) | Phase 03 & 04 |
| `writebuddy-api-worker` | **Workflow** | `GRADING_WORKFLOW` | Class `GradingWorkflow` (`single`, `from_file`, `full_test`, `rewrite`) | Phase 03 |
| `writebuddy-api-worker` | **Workflow** | `REMOVE_WATERMARK_WORKFLOW` | Class `RemoveWatermarkWorkflow` (GPT Image 2, `retries: { limit: 0 }`) | Phase 04 |
| `writebuddy-api-worker` | **Cron Triggers** | `[triggers] crons` | `["* * * * *", "5 17 * * *", "30 17 * * *", "0 2 * * *"]` (100% UTC) | Phase 02 |

### 6.2. Environment Variables & Secrets (`apps/api-worker` + CI/CD)

| Nhóm | Tên biến / Secret | Loại | Giá trị / Quy tắc Production | Ghi chú Bắt buộc |
| :--- | :--- | :---: | :--- | :--- |
| **Runtime** | `NODE_ENV` / `APP_VERSION` / `GIT_SHA` / `BUILD_AT` | Var | `production` / build metadata (`GET /version`) | Truyền qua `--var` lúc `wrangler deploy` |
| | `CORS_ORIGIN` / `WEB_APP_ORIGIN` | Var | `https://writebuddy.io.vn,https://app.writebuddy.vn` / `https://writebuddy.io.vn` | Cấm `*` khi `credentials: true` |
| | `DAILY_GRADING_LIMIT` | Var | Khớp prod hiện tại (`FREE_DAILY_GRADING_LIMIT`) | Quota chặt lưu ở Atlas UTC |
| **Database** | `MONGODB_URI` | **Secret** | `mongodb+srv://wb_prod_api:<36-char>@<cluster>.mongodb.net/?retryWrites=true&w=majority&tls=true` | Least-privilege `readWrite` trên `writebuddy` |
| | `MONGODB_SEEDLIST_URI` | **Secret** | Standard `mongodb://host1,host2,host3/...` (tùy chọn dự phòng) | Fallback tức thì nếu `resolveSrv` sự cố |
| | `MONGODB_DB_NAME` | Var | **`writebuddy`** (tường minh, cấm rỗng) | Đối chiếu guard CI `PRODUCTION_MONGODB_DB_NAME` |
| **AI Providers** | `OPENAI_API_KEY` | **Secret** | Secret production | Khởi tạo với `maxRetries: 0` trong Workflow |
| | `OPENAI_BASE_URL` / `OPENAI_MODEL` / `OPENAI_MODEL_TASK1` / `OPENAI_VISION_BASE_URL` | Var | Giữ nguyên prod (`gpt-6-luna`, ...) | Verify Files API ở Gate 0 POC |
| | `LEARNING_CONTENT_MODEL` / `LEARNING_CONTENT_BASE_URL` / `LEARNING_CONTENT_API_KEY` | Var / **Secret** | Giữ nguyên prod (`gpt-5.6-luna`) | Cặp URL + Key đồng bộ |
| | `SAMPLE_ESSAY_IMAGE_HOSTS` | Var | Allowlist host ảnh bài mẫu | Dùng cho `validateConfiguredMultimodalSource` |
| **Auth & Admin** | `CLERK_SECRET_KEY` / `CLERK_WEBHOOK_SECRET` | **Secret** | Secret production / `whsec_...` | Svix đọc `c.req.raw` chưa parse |
| | `CLERK_PUBLISHABLE_KEY` / `CLERK_AUTHORIZED_PARTIES` | Var | Production key & origins | Truyền vào `verifyToken(...)` |
| | `ADMIN_USER_IDS` / `CONTENT_EDITOR_USER_IDS` | **Secret** | CSV Clerk user IDs | Fail-closed nếu rỗng |
| | `DISCORD_WEBHOOK_URL` | **Secret** | URL kênh thông báo đăng ký & CI deploy | — |
| **Payment & Mail** | `SEPAY_BANK_CODE` / `SEPAY_ACCOUNT_NUMBER` | Var | Giữ nguyên prod | Tạo QR URL `qr.sepay.vn` |
| | `SEPAY_API_TOKEN` / `SEPAY_WEBHOOK_KEY` | **Secret** | Bắt buộc khác rỗng (fail-closed `401`) | `crypto.subtle.timingSafeEqual` (so SHA-256) |
| | `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | **Secret** / Var | Giữ nguyên prod (`noreply@writebuddy.vn`) | Bắt buộc kèm header `Idempotency-Key` |
| **R2 Presign & Obs** | `CLOUDFLARE_ACCOUNT_ID` / `R2_BUCKET_NAME` / `R2_PUBLIC_URL` | Var | Giữ nguyên prod | R2 Lifecycle Rule 24h cho `tmp/grading-uploads/` |
| | `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | **Secret** | Quyền scoped chỉ cho bucket upload | Dùng bởi `aws4fetch` ký Presigned PUT/GET |
| | `SENTRY_DSN` | **Secret** | DSN production | `@sentry/cloudflare` + `@sentry/hono` |
| **GitHub Actions** | `CLOUDFLARE_API_TOKEN` / `GH_CRAWL_DISPATCH_TOKEN` | **GH Secret** | Deploy Workers/DO/Workflows/Queues; trigger `crawl-youpass.yml` | Chạy 100% trên `ubuntu-latest` |
| | `MONGODB_INDEX_URI` / `PRODUCTION_MONGODB_DB_NAME` | **GH Secret** / **GH Var** | User có quyền `createIndex` trên `writebuddy` / `writebuddy` | Chạy `pnpm db:ensure-indexes` trước deploy |

---

## 7. Ma trận Kiểm thử (`@cloudflare/vitest-plugin` & Soak/Drill)

| Tầng kiểm thử | Công cụ / Lệnh | Phạm vi & Pha áp dụng | Tiêu chí PASS |
| :--- | :--- | :--- | :--- |
| **Domain Pure Unit Tests** | `pnpm --filter @writebuddy/domain test` | Phase 00–04 (76 file pure TS: IELTS prompts, validators, taxomomy, Web Crypto hash, leaderboard builder) | 100% pass, **0** import `@nestjs`/`mongodb`/`node:*`/`Buffer` |
| **Workers Runtime (`workerd`) Integration** | `pnpm --filter @writebuddy/api-worker test` (`@cloudflare/vitest-plugin` + Miniflare) | Phase 00 (`MongoPoolDO`, EJSON, `duplicateKey: true`); Phase 01 (Wave 1–2); Phase 02 (`PaymentSessionDO`, `received→activated`, Svix, 4 UTC crons, `cron_locks`, `EVENTS_QUEUE` DLQ); Phase 03 (`fflate` ZIP-bomb, Presigned PUT, `GradingWorkflow` `maxRetries: 0`, `quotaReleased`); Phase 04 (Admin, `RemoveWatermarkWorkflow` `retries: 0`) | 100% pass trên `workerd` thật với bindings thật (DO, KV, R2, Queues, Workflows) |
| **Edge Strangler Router Tests** | `cd deploy/maintenance && npm test` | Phase 01 (`(method, specificity)` matcher, 0 xung đột route, `410 /sepay-payment`, `rawBody` intact, Unified CORS 5 exposed headers, `[[ratelimits]]`) | 100% pass, 0 regression trên maintenance mode `503` |
| **Frontend Compatibility Tests** | `pnpm --filter @writebuddy/web test` | Phase 02 (`checkout-order-stream.test.ts` 3 bug SSE); Phase 03 (`grading-job-poller.test.ts` cả `200` & `202`, `r2-presigned-upload.test.ts`) | 100% pass, SSE fallback `<= 5s`, `200`/`202` seamless |
| **CI Safety Contract** | `pnpm run test:ci` | Mọi PR (Phase 00–04, gồm `validate-api-deploy-workflow.mjs` cập nhật ở Phase 04) | Exit code `0`, typecheck + build + workflow guard xanh |
| **Gate 0 POC & Staging Soak** | `poc-bench.ts` + Staging load/chaos scripts | Phase 00 (Gate 0), Phase 03 (Gate 1 RAM), Phase 04 (7d Prod Soak) | Bundle `< 20 MiB`, startup `< 500 ms`, warm DO `p95 < 80 ms`, `0` OOM, `0` mất thanh toán |

---

## 8. Ước tính Chi phí Hàng tháng (USD/tháng — 2026)

| Thành phần chi phí | DB-1 Mặc định: Hono + Atlas DO (MVP 20k req/th) | DB-1 Mặc định: Hono + Atlas DO (Growth 200k req/th) | Nhánh dự phòng DB-2: Hono + D1 (Growth 200k req/th) | Ghi chú định mức (Workers Paid $5) |
| :--- | :---: | :---: | :---: | :--- |
| **Workers Paid Base** | **$5.00** | **$5.00** | **$5.00** | Gồm 10M req, 30M CPU ms, 1M DO req, 400k DO GB-s, 500k Workflow steps, 1M Queue ops, 10M KV reads |
| **Durable Objects (`MongoPoolDO` 4 shards + `PaymentSessionDO`)** | **$0.00** | **$0.00 – $1.50** | **$0.00** | `maxIdleTimeMS: 30_000` giữ DO duration `< 20%` (400k GB-s); `PaymentSessionDO` SSE + `setAlarm(16m)` miễn phí tới ~3.300 phiên worst-case |
| **Workflows + Queues + KV + `[[ratelimits]]`** | **$0.00** | **$0.00** | **$0.00** | ~30k Workflow steps << 500k; ~60k Queue ops << 1M; 0 Container = **$0 Container fee** |
| **Cloudflare R2** | **$0.00** | **~$0.30** | **~$0.30** | 10 GB free, `$0.015`/GB-tháng, `$0` egress; `tmp/grading-uploads/*` xóa tự động sau 24h |
| **Database (MongoDB Atlas SG vs D1)** | **$0 – $10** *(Flex)* | **$15 – $57** *(Flex/M10)* | **$0.00** *(D1)* | Tiết kiệm hoàn toàn chi phí VPS + Container (~$12–$34/tháng) |
| **TỔNG PHÍ CLOUDFLARE** | **$5.00 / tháng** | **$5.30 – $6.80 / tháng** | **$5.30 / tháng** | Không gồm OpenAI / Resend / Clerk / Sentry |
| **TỔNG GỒM DATABASE** | **$5 – $15 / tháng** | **$20 – $64 / tháng** | **$5.30 / tháng** | DB-1 tối ưu rủi ro & tốc độ ra prod; DB-2 có thể làm ở Phase 05 tùy chọn |

---

## 9. Tóm tắt Rollback `< 10 giây` / Wave & Ranh giới An toàn Dữ liệu

| Chặng / Wave | Thời gian Rollback | Thủ tục Rollback Chuẩn | Ranh giới Dữ liệu (Data Safety) |
| :--- | :---: | :--- | :--- |
| **Phase 00 (Stage-0A DB Cutover)** | **~2 phút** *(chỉ TRƯỚC khi mở traffic)* | Khôi phục `MONGODB_URI=mongodb://mongodb:27017` trên VPS `.env` → `docker compose up -d api` → tắt Maintenance. | **0 mất dữ liệu** trước khi mở traffic. Sau khi mở traffic lên Atlas và có giao dịch mới: **cấm** trỏ ngược về `mongo:7` VPS (chỉ xử lý forward hoặc bảo trì reverse-dump 7.0→7.0). |
| **Wave 1 (Public/Read)** | **`< 10 giây`** | Xóa các rule Wave 1 khỏi KV `ROUTE_MIGRATION_MAP` (`wrangler kv key put ...`). | **0 mất dữ liệu** (read-only + `email-leads` chung Atlas). |
| **Wave 2 (User CRUD & Auth)** | **`< 10 giây`** | Xóa các rule Wave 2 khỏi KV `ROUTE_MIGRATION_MAP`. | **0 mất dữ liệu** (Hono & VPS dùng chung 1 Atlas DB `writebuddy`). |
| **Wave 3 (Atomic Payment + Webhooks + 4 Crons)** | **`< 60 giây`** *(kèm chuyển cron)* | 1. Bật `MAINTENANCE_MODE=true` (30s) → xóa **đồng thời** toàn bộ rule `/payment/*`, `/subscription/*`, `/clerk-webhook` khỏi KV.<br>2. Tắt 4 CF Cron Triggers (hoặc bật kill-switch `CRONS_ENABLED=false`) rồi bật lại `DISABLE_SCHEDULERS=false` trên VPS.<br>3. Tắt `MAINTENANCE_MODE=false`. | **0 mất dữ liệu thanh toán** (SePay auto-retry + state machine `received → activated` trên Atlas dùng chung; không bao giờ để 2 bên cùng chạy cron). |
| **Wave 4 (Grading Workflows + Presigned PUT)** | **`< 10 giây`** | Xóa các rule `/grading*` & `/uploads/presign` khỏi KV `ROUTE_MIGRATION_MAP`. | **0 mất bài chấm:** Job đã vào `GRADING_WORKFLOW` chạy tiếp đến khi xong và lưu vào Atlas; request mới quay về VPS trả `200` (được `apps/web` `submitAndPollJob()` hỗ trợ sẵn). |
| **Wave 5 (Admin)** | **`< 10 giây`** *(trong 7 ngày soak)* | Xóa rule `/admin/*` khỏi KV `ROUTE_MIGRATION_MAP`. | **0 mất dữ liệu** (chung Atlas + R2 bucket). Sau 7 ngày soak xanh mới giải thể VPS. |
