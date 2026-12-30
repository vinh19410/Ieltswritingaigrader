---
title: "Phase 00: Pre-flight, Stage-0A DB Cutover (Atlas SG 7.0), Tách packages/domain & Gate 0 POC"
phase: 0
status: pending
effort: 4-6d
depends_on: []
gates: [Gate 0, Gate 2 (P0 NestJS), Gate 4 (CI ensure-indexes)]
created: 2026-12-19
---

# Phase 00: Pre-flight, Stage-0A DB Cutover (VPS `mongo:7` → Atlas SG 7.0), Tách `packages/domain` & Gate 0 POC

- **Mục tiêu:**
  1. Xác minh toàn bộ 6 ẩn số hạ tầng production, đóng lỗ hổng P0 `POST /sepay-payment` + fail-closed `SEPAY_WEBHOOK_KEY`, và hoàn tất **Stage-0A DB Cutover** (chuyển MongoDB production từ container nội bộ `mongodb:27017` trên VPS sang **MongoDB Atlas Singapore 7.0** + soak 24–48h trên VPS) để mở khóa kiến trúc Strangler Fig.
  2. Song song tách **76 file pure TypeScript (~4.428+ LOC)** sang **`packages/domain` (`@writebuddy/domain` ESM)** dùng chung cho cả NestJS và Hono trong suốt quá trình chuyển đổi.
  3. Dựng skeleton **`apps/api-worker`** + **`MongoPoolDO`** (4 shards `locationHint: 'apac'`, **`maxPoolSize: 4`**, `maxIdleTimeMS: 30_000`, EJSON + typed `{ ok: false, duplicateKey: true }` RPC) + CI script **`pnpm db:ensure-indexes`**, và chạy **Gate 0 POC** trên `workerd` thật + Staging Atlas SG (kèm kịch bản **pivot sang DB-2 D1 ngay Ngày thứ 2** nếu FAIL).
- **Thời lượng dự kiến:** 4–6 ngày *(3 track dev chạy song song; bao gồm 24–48h soak test Stage-0A trên VPS)*.
- **Tài liệu gốc:** [plan.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/plan.md), [hono-red-team-review.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-red-team-review.md) *(Section 0 Rulings #1 & #2)*.

---

## 1. Phân quyền Sở hữu File Độc quyền (3 Track Song Song, `< 200 LOC`/File Mới)

| Track | Vai trò | Danh sách file ĐỘC QUYỀN | Ràng buộc biên giới |
| :--- | :--- | :--- | :--- |
| **P0-Track-A** *(P0 Security + VPS Scheduler Flag)* | `Fullstack Dev (WriteBuddy)` | • **XÓA:** `apps/api/src/payment/sepay-public-webhook.controller.ts`<br>• **SỬA:** `apps/api/src/payment/payment.module.ts`, `apps/api/src/payment/payment.controller.ts` *(fail-closed `SEPAY_WEBHOOK_KEY`)*<br>• **SỬA:** `apps/api/src/app.module.ts` *(bọc `ScheduleModule.forRoot()` bằng `process.env.DISABLE_SCHEDULERS !== 'true'` để sẵn sàng cho Wave 3)*<br>• **TẠO:** `apps/api/src/payment/payment.controller.test.ts` *(~125 LOC)* | Chỉ chạm 4 file trên trong `apps/api/src/`. Merge & deploy lên VPS **trước** Stage-0A DB Cutover. |
| **P0-Track-B** *(`packages/domain` Extraction)* | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `packages/domain/package.json`, `packages/domain/tsconfig.json`, `packages/domain/vitest.config.ts`<br>• **TẠO:** `packages/domain/src/{ielts-writing-framework,grading,writing-questions,leaderboard,helpers}/**` *(76 file pure TS, giữ cấu trúc module gốc, đổi `sample-source-identity.ts` sang Web Crypto)*<br>• **TẠO:** `packages/domain/test/sample-source-identity.test.ts` *(~80 LOC)*, `packages/domain/test/purity-boundary.test.ts` *(~90 LOC — tự động quét cấm `@nestjs`/`mongodb`/`node:*`/`Buffer`/`process.env`)*<br>• **SỬA:** cập nhật import trong `apps/api/src/{ielts-writing-framework,grading,writing-questions,leaderboard,notification,quota,submissions,telemetry,vocabulary}/` & `apps/api/package.json` | Cấm chạm `apps/api/src/payment/*`, `apps/api/src/app.module.ts`, `apps/api-worker/*`, `deploy/*`. |
| **P0-Track-C** *(`apps/api-worker` + `MongoPoolDO` + `ensure-indexes` + Gate 0 POC)* | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `apps/api-worker/package.json`, `tsconfig.json`, `wrangler.toml`, `vitest.config.ts`<br>• **TẠO:** `apps/api-worker/src/env.ts` *(~90 LOC)*, `src/index.ts` *(~95 LOC)*<br>• **TẠO:** `apps/api-worker/src/db/ejson-codec.ts` *(~95 LOC)*, `src/db/rpc-types.ts` *(~85 LOC)*, `src/db/shard-router.ts` *(~55 LOC)*, `src/db/mongo-pool-do.ts` *(~180 LOC)*, `src/db/mongo-client-proxy.ts` *(~165 LOC)*<br>• **TẠO:** `apps/api-worker/scripts/ensure-indexes.ts` *(~165 LOC)*, `apps/api-worker/scripts/poc-bench.ts` *(~155 LOC)*<br>• **TẠO:** `apps/api-worker/test/mongo-pool-do.test.ts` *(~170 LOC)*<br>• **SỬA:** `package.json` *(root: thêm `"db:ensure-indexes": "tsx apps/api-worker/scripts/ensure-indexes.ts"`)* | Mọi file mới `< 200 LOC`. Cấm chạm `apps/api/*`, `packages/domain/*`, `deploy/*`. |
| **QA & Review** | `Tester` & `Code Reviewer` | `plans/261219-0454-backend-api-hono-workers-rewrite/reports/qa-phase-00.md` & `review-phase-00.md` | **Read-only** với mã nguồn. |

---

## 2. Bước 0.1 — Pre-flight Kiểm chứng 6 Ẩn số Hạ tầng (30 Phút Đầu)

Thực thi trước khi khởi tạo Atlas production hoặc gỡ endpoint SePay, lưu toàn bộ kết quả vào log:

| # | Hạng mục xác minh | Lệnh / Màn hình kiểm tra | Quyết định rẽ nhánh |
| :---: | :--- | :--- | :--- |
| **1** | **Dung lượng DB & document lớn nhất trên VPS** | `ssh <vps> "cd /opt/writebuddy && docker compose exec -T mongodb mongosh writebuddy --eval 'db.stats()'"` và đo `maxObjSize` của `grading_results` & `writing_questions` | `dataSize + indexSize < 4 GB` → chốt **Atlas Flex**; `>= 4 GB` → **M10**. Ghi lại `maxDocBytes` dự phòng cho nhánh DB-2 D1 (trần 2 MB/row). |
| **2** | **SePay Dashboard URL & Auto-Retry** | Kiểm tra `SePay Dashboard → Tích hợp Webhook`: (a) URL đích `https://api.writebuddy.io.vn/payment/webhook/sepay`, (b) `Authorization: Apikey <KEY>` khớp VPS `.env`, (c) **"Auto retry on server error" = ON**. | Bắt buộc hoàn tất trước khi xóa `POST /sepay-payment` và trước Stage-0A T-20m. |
| **3** | **Timezone (`TZ`) thực tế của container `api` trên VPS** | `ssh <vps> "cd /opt/writebuddy && docker compose exec -T api date && grep -E '^TZ=' .env \|\| echo 'TZ_UNSET'"` | Ghi nhận để khớp lịch 3 cron ngày ở Phase 02 (`5 17 * * *`, `30 17 * * *`, `0 2 * * *` UTC cho 00:05 / 00:30 / 09:00 giờ VN). |
| **4** | **GitHub Actions Runner & DNS/SSL `api.writebuddy.io.vn`** | Kiểm tra `Settings → Actions → Runners` (xác nhận `[self-hosted, Linux, X64]`); Cloudflare DNS hạ TTL `api.writebuddy.io.vn` về `60s`, verify Universal SSL `Active`. | Đảm bảo không vô tình tắt self-hosted runner trước Phase 04. |
| **5** | **Tương thích `OPENAI_BASE_URL` & `OPENAI_VISION_BASE_URL`** | Đối chiếu `/opt/writebuddy/.env` xem `OPENAI_BASE_URL` / `OPENAI_VISION_BASE_URL` là OpenAI chính chủ hay proxy/gateway bên thứ ba. | Dùng trực tiếp cấu hình staging tương đương để kiểm chứng **OpenAI Files API (`POST /v1/files`) & signed R2 URL** ở Gate 0 POC. |
| **6** | **Kiểm tra trạng thái `writebuddy-maintenance`** | Kiểm tra Worker Route `api.writebuddy.io.vn/*` và `MAINTENANCE_KV` trên Cloudflare Dashboard. | Chuẩn bị bật Maintenance `scope: "all"` cho cửa sổ bảo trì Stage-0A. |

---

## 3. Bước 0.2 — P0-Track-A: Vá P0 SePay & Chuẩn bị `DISABLE_SCHEDULERS` trên VPS

1. **Gỡ bỏ hoàn toàn `apps/api/src/payment/sepay-public-webhook.controller.ts`:**
   - Xóa file và gỡ khỏi mảng `controllers` trong [payment.module.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment.module.ts) → `POST /sepay-payment` trả `404`.
2. **Fail-closed `SEPAY_WEBHOOK_KEY` trong [payment.controller.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment.controller.ts):**
   - `this.webhookKey = this.configService.get<string>('payment.sepay.webhookKey', '').trim()`.
   - Nếu `!this.webhookKey`, ném ngay `UnauthorizedException()` (`401`) trước khi gọi `timingSafeEqual`.
3. **Chuẩn bị kill-switch `DISABLE_SCHEDULERS=true` trong [app.module.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/app.module.ts):**
   - Chỉ đăng ký `ScheduleModule.forRoot()` khi `process.env.DISABLE_SCHEDULERS !== 'true'` (mặc định `false` trên VPS ở Phase 00–01; chuyển `true` ngay trước Wave 3 Atomic Cutover).
4. **Unit test `apps/api/src/payment/payment.controller.test.ts` (`~125 LOC`):**
   - Test key rỗng/`'   '` → `401`; header sai/thiếu độ dài → `401`; header đúng → gọi `paymentService.handleWebhook`; `PaymentModule` metadata không còn `SepayPublicWebhookController`.
5. **Deploy lên VPS & kiểm chứng:**
   ```bash
   pnpm --filter @writebuddy/api test
   # Sau khi deploy VPS:
   curl -s -o /dev/null -w "%{http_code}\n" -X POST https://api.writebuddy.io.vn/sepay-payment -H "Content-Type: application/json" -d '{}'
   # Kỳ vọng: 404
   curl -s -o /dev/null -w "%{http_code}\n" -X POST https://api.writebuddy.io.vn/payment/webhook/sepay -H "Authorization: Apikey " -H "Content-Type: application/json" -d '{}'
   # Kỳ vọng: 401
   ```

---

## 4. Bước 0.3 — Stage-0A DB Cutover (VPS `mongo:7` → MongoDB Atlas Singapore 7.0)

> **Tại sao BẮT BUỘC ở Phase 00 (Binding Ruling #1):** MongoDB hiện chạy cục bộ trong Docker network `mongodb:27017` trên VPS. Chưa đưa DB lên Atlas Singapore dùng chung thì không thể chạy bất kỳ Wave Strangler Fig nào.

### 4.1. Khởi tạo MongoDB Atlas Singapore & 5 Lớp Compensating Controls (`0.0.0.0/0`)
1. Tạo Cluster Production tại **AWS Singapore (`ap-southeast-1`)**, tier **Atlas Flex** (~$8–$30/tháng, auto daily backup; hoặc M10 nếu Pre-flight #1 `>= 4 GB`), **ghim cứng MongoDB 7.0** (trùng `mongo:7` trên VPS). Để database `writebuddy` **TRỐNG HOÀN TOÀN**.
2. Áp dụng đầy đủ **5 lớp kiểm soát bù đắp** khi mở IP Access List `0.0.0.0/0`:
   - **Lớp 1 — TLS 1.2+ bắt buộc:** `tls=true` trong URI, cấm `tlsInsecure`.
   - **Lớp 2 — SCRAM-SHA-256 mạnh:** Mật khẩu random `>= 36` ký tự lưu ở `wrangler secret` / `.env` VPS, xoay vòng 90 ngày.
   - **Lớp 3 — Least Privilege User:** `wb_prod_api` chỉ có quyền `readWrite` trên DB `writebuddy` (tách riêng user `wb_prod_ci` có quyền `createIndex` cho `pnpm db:ensure-indexes`, và tách riêng cluster/DB `writebuddy_staging`).
   - **Lớp 4 — Atlas Alerting:** Cảnh báo qua email/Discord khi failed auth đột biến, connections `> 70%` giới hạn, CPU/IOPS cao, backup lỗi.
   - **Lớp 5 — Connection Pool Cap:** VPS dùng `maxPoolSize=20`; Hono Worker `MongoPoolDO` khóa **`maxPoolSize: 4` × 4 shards = tối đa 16 connections** (tổng peak `<= 36 << 500` trần Atlas Flex).

### 4.2. Runbook Cắt DB (Khung 01:00–03:00 Giờ VN, Downtime 10–20 Phút)
1. **T-20m — Khóa `POST /payment/orders`:**
   - Thêm block Caddy tạm trên VPS trả `503` cho `POST /payment/orders` (không chặn `/payment/webhook/sepay`), reload Caddy.
   - Chờ đến khi số đơn `pending` còn hạn bằng `0`:
     ```bash
     docker compose exec -T mongodb mongosh writebuddy --quiet --eval \
       "print('ACTIVE_PENDING=' + db.orders.countDocuments({ status: 'pending', expiresAt: { \$gt: new Date() } }))"
     ```
   - **HARD STOP:** Chỉ sang T-0 khi `ACTIVE_PENDING=0`.
2. **T-0 — Đóng băng Ghi, Dump & Restore:**
   - Bật `MAINTENANCE_MODE=true` (`scope: "all"`), chờ KV lan truyền `~60s` và active requests trên VPS về `0`.
   - **BẮT BUỘC dừng container `api` TRƯỚC khi `mongodump`** (ngăn `ExpireOrdersScheduler` 1 phút ghi đè lên standalone Mongo):
     ```bash
     cd /opt/writebuddy && docker compose stop api
     ```
   - Chụp baseline `countDocuments()` & `getIndexes()` của mọi collection ra `/tmp/vps-db-baseline.json`.
   - Dump và restore vào DB `writebuddy` trống trên Atlas:
     ```bash
     docker compose exec -T mongodb mongodump --db=writebuddy --gzip --archive > /opt/writebuddy/backup-pre-atlas-$(date -u +%Y%m%dT%H%M%SZ).archive.gz
     docker compose exec -T mongodb mongorestore --uri="$ATLAS_MONGODB_URI" --nsInclude="writebuddy.*" --gzip --archive < /opt/writebuddy/backup-pre-atlas-*.archive.gz
     ```
   - Đối chiếu `countDocuments()` & `listIndexes()` trên Atlas khớp **100%** với `/tmp/vps-db-baseline.json`.
3. **Mở lại VPS trỏ Atlas & Soak 24–48 giờ:**
   - Cập nhật `MONGODB_URI` trong `/opt/writebuddy/.env` sang Atlas (giữ nguyên `MONGODB_DB_NAME=writebuddy`, kèm `maxPoolSize=20`), gỡ block Caddy `POST /payment/orders`, chạy `docker compose up -d api`.
   - Smoke test qua `BYPASS_SECRET` (`/health` `mongo: connected`, login, xem bài, tạo order test), sau đó tắt `MAINTENANCE_MODE=false`.
   - **Soak 24–48 giờ** trên VPS: đối soát `0` orphan `transactions`, latency ổn định, 0 lỗi auth/socket. *(Trong lúc chờ soak 24–48h, P0-Track-B và P0-Track-C chạy hoàn toàn song song.)*

---

## 5. Bước 0.4 — P0-Track-B: Tách 76 File Pure TS (~4.428+ LOC) sang `packages/domain`

1. **Cấu hình `packages/domain` (`@writebuddy/domain`):**
   - `"type": "module"`, `"module": "NodeNext"`, `"moduleResolution": "NodeNext"` khớp 100% với [packages/contracts/package.json](file:///data/projects/Ieltswritingaigrader/packages/contracts/package.json).
   - Export subpath sạch: `@writebuddy/domain/ielts`, `@writebuddy/domain/grading`, `@writebuddy/domain/questions`, `@writebuddy/domain/leaderboard`, `@writebuddy/domain/helpers`.
2. **Phạm vi di chuyển (76 file pure TS từ `hono-portability-audit.md`):**
   - `ielts-writing-framework/` (7 file pure + chuyển `sample-source-identity.ts` 50 LOC từ `node:crypto` sang Web Crypto `crypto.subtle.digest('SHA-256', ...)`).
   - `grading/` (13 file pure, ~2.189 LOC: `grading-prompt-builder`, `grading-rewrite-prompt-builder`, `grading-response-validation`, `grading-output-script-sanitizer`, `grading-error-normalization`, `grading-openai-runtime`, `grading-rewrite-cache`, `file-extraction-usage`, v.v.).
   - `writing-questions/` (14 file pure, ~1.376 LOC: guide/sample prompt builders, echo detector, visual inventory, language/script checks, completion params).
   - `leaderboard/leaderboard-aggregation-builder.ts` (bỏ import type `mongodb`, dùng `Record<string, unknown>`).
   - Pure helpers từ `notification/`, `payment/` (`extractOrderCode`, `calculateAmount`, `generateOrderCode`), `quota/`, `submissions/`, `telemetry/`, `vocabulary/`.
3. **Kiểm soát ranh giới (Purity Gate):**
   - Viết `packages/domain/test/purity-boundary.test.ts` quét AST/regex toàn bộ `packages/domain/src/**/*.ts`: **FAIL** ngay nếu phát hiện `@nestjs/`, `express`, `mongodb`, `node:`, `Buffer`, `process.env`.
   - Cập nhật `apps/api` import từ `@writebuddy/domain` và chạy `pnpm run test:ci` đảm bảo **0 regression** trên NestJS hiện hữu.

---

## 6. Bước 0.5 — P0-Track-C: Skeleton `apps/api-worker`, `MongoPoolDO` & `pnpm db:ensure-indexes`

### 6.1. Thiết kế Chuẩn `MongoPoolDO` (Binding Ruling #2)
- **Compatibility:** `compatibility_date = "2026-08-04"` (hoặc mới hơn), `compatibility_flags = ["nodejs_compat"]`.
- **Bundle Externalization:** Cấu hình `wrangler.toml` / `build` alias/externalize toàn bộ optional native deps của `mongodb@7` (`snappy`, `zstd`, `kerberos`, `gcp-metadata`, `@aws-sdk/credential-providers`, `mongodb-client-encryption`, `socks`) sang stub rỗng để tránh vỡ bundle.
- **4 DO Shards:** `mongo-pool-0` .. `mongo-pool-3` khởi tạo với **`{ locationHint: 'apac' }`** *(tuyệt đối KHÔNG dùng `'apac-se'`)*.
  - `shard-router.ts` (`~55 LOC`): route theo `fnv1a(userId) % 4` cho user routes; random `% 4` cho public reads.
- **Pool Config trong `mongo-pool-do.ts` (`~180 LOC`):**
  - **`maxPoolSize: 4`** *(4 shards × 4 = tối đa 16 connections toàn Worker)*, `minPoolSize: 0`, **`maxIdleTimeMS: 30_000`**, `serverSelectionTimeoutMS: 5_000`, `connectTimeoutMS: 5_000`, `socketTimeoutMS: 20_000`, `appName: 'writebuddy-api-worker'`.
  - Hỗ trợ fallback URI: nếu `MONGODB_URI` (`mongodb+srv://`) ném lỗi DNS SRV và có `MONGODB_SEEDLIST_URI`, tự động chuyển sang seedlist `mongodb://`.
  - Khi gặp `MongoNetworkError` / `MongoServerSelectionError` / `MongoTopologyClosedError`: gọi `client.close().catch(() => {})`, set `this.client = null`, recreate client và retry 1 lần cho lệnh read idempotent.
- **Hợp đồng Workers RPC (`ejson-codec.ts` ~95 LOC + `rpc-types.ts` ~85 LOC):**
  - Mọi filter / update / pipeline / document đi qua RPC được serialize bằng **`EJSON.stringify(payload, { relaxed: false })`** và deserialize bằng **`EJSON.parse(str)`** bên trong DO (giữ trọn vẹn `ObjectId`, `Date`, `$facet`, update pipeline `[$set]`).
  - **Typed Duplicate-Key Result:** Mọi hàm write (`insertOne`, `updateOne`, `findOneAndUpdate`) bắt lỗi ngay trong DO và trả kiểu tường minh:
    ```ts
    export type MongoRpcResult<T> =
      | { ok: true; ejson: string }
      | { ok: false; duplicateKey: true; code: 11000; message: string }
      | { ok: false; duplicateKey: false; code?: number; message: string };
    ```
    *(Giải quyết triệt để lỗi Workers RPC Structured Clone làm mất `err.code === 11000` mà `quota.service.ts:51,111`, `payment.service.ts:120`, `grading-email.service.ts:167,216` đang phụ thuộc.)*

### 6.2. Tách Toàn bộ Index Boot Hooks sang CI Script `pnpm db:ensure-indexes`
- Gom toàn bộ định nghĩa index từ `ensure-indexes.service.ts:11-137`, `subscription.service.ts:18-23`, `grading-email.service.ts:52-63`, `quota.service.ts:21-27`, `feedback.service.ts`, `full-test-session.service.ts` + các index mới cho Hono rewrite (`grading_jobs` unique `{ userId: 1, idempotencyKey: 1 }` + TTL 7 ngày, `cron_locks` unique `{ jobKey: 1, bucket: 1 }` + TTL 7 ngày, `users.clerkId`) vào **`apps/api-worker/scripts/ensure-indexes.ts`** (`~165 LOC`).
- **Quy tắc cứng:** `MongoPoolDO` và `apps/api-worker` **KHÔNG BAO GIỜ** gọi `createIndex` lúc boot hay xử lý request. CI/CD chạy `pnpm db:ensure-indexes` trên Node trước mỗi lần `wrangler deploy`.

---

## 7. Bước 0.6 — Gate 0 POC Benchmarks & Kịch bản Pivot DB-2 (Ngày 2)

Triển khai skeleton `apps/api-worker` (gồm Hono + Zod v4 + `mongodb@7` + `@clerk/backend` + `openai` + `resend` + `@sentry/cloudflare` + `fflate` + `aws4fetch`) lên **Staging Cloudflare + Staging Atlas SG** và chạy đủ 6 bài đo:

| # | Bài kiểm tra Gate 0 POC | Lệnh thực thi | Tiêu chí PASS (Bắt buộc 6/6) |
| :---: | :--- | :--- | :--- |
| **G0-1** | **Bundle Size & Startup Time** | `pnpm --filter @writebuddy/api-worker exec wrangler deploy --dry-run --outdir dist && du -sh dist/` + đo cold init trên Staging | Bundle uncompressed **`< 20 MiB`**; startup time **`< 500 ms`**. |
| **G0-2** | **Warm DO Latency & DNS/TLS** | `tsx apps/api-worker/scripts/poc-bench.ts --env staging --requests 100` | Warm DO `findOne` **`p95 < 80 ms`**; 0 lỗi TLS/SRV (nếu SRV lỗi, verify fallback seedlist pass). |
| **G0-3** | **Idle 15 Phút + Socket Drop Recovery** | Để idle 15 phút (kèm kịch bản ép đóng socket) rồi bắn 20 requests liên tiếp | Reconnect thành công **`100%`** (`0` lỗi 500); tổng connections trên Atlas Metrics **`<= 16`**. |
| **G0-4** | **EJSON & `duplicateKey: true` RPC Round-Trip** | `pnpm --filter @writebuddy/api-worker test -- mongo-pool-do.test.ts` + Staging integration | Round-trip `ObjectId`, `Date`, `leaderboard` `$facet`, `quota` update pipeline khớp 100%; vi phạm unique index trả đúng `{ ok: false, duplicateKey: true }`. |
| **G0-5** | **Concurrency 20 Req & DO GB-s Budget** | `tsx apps/api-worker/scripts/poc-bench.ts --env staging --concurrency 20 --duration 60s` | **`0` OOM** (`exceededMemory`), ước tính DO GB-s hàng tháng **`< 20%`** định mức free (`< 80,000 GB-s/tháng`). |
| **G0-6** | **OpenAI Files API / R2 Signed URL Compatibility** | Chạy probe trong `poc-bench.ts` gọi `POST /v1/files` + `chat.completions` (`file_id` & signed URL) qua `OPENAI_BASE_URL` và `OPENAI_VISION_BASE_URL` staging | Cả 2 endpoint (PDF via Files API & Image via signed URL/Files API) trả `200` hợp lệ qua provider đang cấu hình. |

### Kịch bản Pivot Khẩn cấp nếu Gate 0 FAIL (Dừng DB-1 ngay Ngày 2)
- Nếu **G0-1..G0-5 FAIL** sau khi đã thử fallback seedlist URI `mongodb://` và tối ưu tree-shaking:
  1. **DỪNG ngay toàn bộ hướng DB-1 (`MongoPoolDO`)** — không lãng phí thời gian viết Wave 1 trên nền không ổn định.
  2. Giữ nguyên thành quả **P0-Track-A** (vá P0 SePay), **Stage-0A** (VPS vẫn ổn định trên Atlas) và **P0-Track-B** (`packages/domain` hoàn toàn độc lập DB).
  3. Chuyển sang kế hoạch dự phòng **DB-2 (Cloudflare D1 + Drizzle ORM)** theo đặc tả schema/ETL tại [Phụ lục Phase 05](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-04-wave5-admin-cicd-decommission.md#7-phu-luc-phase-05-tuy-chon-chuyen-doi-mongodb-atlas--cloudflare-d1--drizzle-orm) (kiểm tra trước `maxDocBytes < 2 MB` từ Pre-flight #1).
- Nếu **chỉ G0-6 FAIL** (custom `OPENAI_BASE_URL` proxy không hỗ trợ `/v1/files`): giữ DB-1, đồng thời bổ sung nhánh fallback dùng **R2 short-lived signed GET URL** cho cả ảnh & PDF (hoặc gọi trực tiếp endpoint OpenAI chính chủ cho bước extraction) trước khi vào Phase 03.

---

## 8. Failure Modes, Edge Cases & Rollback Phase 00

| Failure Mode | Tác động | Cách phòng ngừa & Xử lý |
| :--- | :--- | :--- |
| Đơn QR tạo ở T-5m vẫn chờ chuyển khoản lúc `mongodump` | Mất đồng bộ đơn hàng giữa VPS và Atlas | Bắt buộc khóa `POST /payment/orders` từ **T-20m** và **HARD STOP** đến khi `ACTIVE_PENDING=0`. |
| `ExpireOrdersScheduler` ghi vào `mongo:7` lúc đang `mongodump` | Bản dump không nhất quán | Bắt buộc `docker compose stop api` **trước** `mongodump`. |
| Restore vào DB `writebuddy` đã có sẵn collection/index | `IndexOptionsConflict` | Khởi tạo DB `writebuddy` **TRỐNG HOÀN TOÀN**, không boot API trước `mongorestore`. |
| `packages/domain` vô tình giữ import `node:crypto` hoặc `mongodb` | Build `apps/api-worker` thất bại hoặc phình bundle | Test tự động `purity-boundary.test.ts` chạy trong `pnpm run test:ci`. |
| **Rollback Stage-0A** | Lỗi Atlas trước khi mở traffic | Khôi phục `MONGODB_URI=mongodb://mongodb:27017` trên VPS `.env` → `docker compose up -d api` → tắt Maintenance (~2 phút, 0 mất dữ liệu). |

---

## 9. Tiêu chí Hoàn thành Phase 00 (Exit Checklist)

- [ ] 6 ẩn số Pre-flight đã ghi nhận đầy đủ; SePay Dashboard trỏ `/payment/webhook/sepay` + Auto-Retry ON.
- [ ] PR #1 đã merge & deploy VPS: `POST /sepay-payment` trả `404`; `SEPAY_WEBHOOK_KEY` rỗng trả `401`.
- [ ] Stage-0A DB Cutover hoàn tất: `countDocuments()` & `listIndexes()` khớp 100%, VPS chạy ổn định trên Atlas SG 7.0 đủ **24–48 giờ** với `0` orphan `transactions`.
- [ ] `packages/domain` xuất ESM sạch (76 file pure TS, `purity-boundary.test.ts` PASS), `apps/api` dùng chung `@writebuddy/domain` với `pnpm run test:ci` xanh.
- [ ] `pnpm db:ensure-indexes` chạy idempotent thành công trên Staging Atlas.
- [ ] **Gate 0 POC PASS 6/6 tiêu chí (G0-1..G0-6)** trên `workerd` thật + Staging Atlas SG (có báo cáo QA `qa-phase-00.md` & `review-phase-00.md`).
