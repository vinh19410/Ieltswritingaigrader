---
title: "Phase 04: Wave 5 Admin, Remove-Watermark Workflow, CI/CD ubuntu-latest, Giải thể VPS & Phụ lục Phase 05 (DB-2 D1)"
phase: 4
status: pending
effort: 5-10d
depends_on: [phase-03-wave4-grading-workflows-r2-upload]
gates: [Gate 1 (remove-watermark <= 8MB Workflow), Gate 4 (Full Parity, CI ubuntu-latest, 7d Soak & Clean Decommission)]
created: 2026-12-19
---

# Phase 04: Wave 5 (Admin), CI/CD `ubuntu-latest`, Giải thể VPS & Phụ lục Phase 05 (DB-2 D1)

- **Mục tiêu:**
  1. Gỡ sạch **4 điểm coupling Admin ↔ `writing-question-crawler`** để hoàn tất **100% Native Cloudflare Workers (0 Cloudflare Container)**: `upload-image` dùng R2 native binding (`env.R2_BUCKET`), `admin-users` bounded pagination/projection, `remove-watermark` chạy trên **Cloudflare Workflow (`retries: { limit: 0 }`, ảnh `<= 8 MB`, decode `b64_json` chunked sang `Uint8Array`)**, và tách YouPass ImageMagick crawler sang GitHub Actions **`.github/workflows/crawl-youpass.yml`**.
  2. Chuyển `.github/workflows/deploy-api.yml` + `scripts/validate-api-deploy-workflow.mjs` từ `[self-hosted, Linux, X64]` sang **`ubuntu-latest`** + **`@cloudflare/vitest-plugin`** + **`pnpm db:ensure-indexes`** + **`wrangler deploy`** + Discord notify.
  3. Cắt **Wave 5 (`/admin/*`)** → đạt **100% traffic trên Hono Workers** → soak **7 ngày liên tiếp** → giải thể sạch VPS `116.118.9.81`, dọn `ROUTE_MIGRATION_MAP`, gỡ NestJS HTTP runtime khỏi repo.
  4. Kèm **Phụ lục Phase 05 (Tùy chọn)** đặc tả phạm vi chuyển đổi MongoDB Atlas → Cloudflare D1 + Drizzle ORM nếu sau này muốn đưa chi phí DB về `$0` (hoặc dùng làm blueprint pivot nếu Gate 0 POC FAIL).
- **Thời lượng dự kiến:** 5–10 ngày *(gồm cửa sổ soak 7 ngày 100% Hono trước khi hủy VPS)*.
- **Phụ thuộc:** [phase-03-wave4-grading-workflows-r2-upload.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-03-wave4-grading-workflows-r2-upload.md) PASS & ổn định.

---

## 1. Phân quyền Sở hữu File Độc quyền (2 Track Song Song, `< 200 LOC`/File Mới)

| Track | Vai trò | Danh sách file ĐỘC QUYỀN | Ràng buộc biên giới |
| :--- | :--- | :--- | :--- |
| **P4-Track-A** *(Wave 5 Admin & `RemoveWatermarkWorkflow`)* | `Fullstack Dev (WriteBuddy)` | • **TẠO (Middleware & Services):** `apps/api-worker/src/middleware/admin-guard.ts` *(~80 LOC)*, `apps/api-worker/src/services/admin-crawl-run-mapper.ts` *(~90 LOC)*, `apps/api-worker/src/services/admin-r2-upload.ts` *(~115 LOC)*, `apps/api-worker/src/services/admin-users-query.ts` *(~155 LOC)*<br>• **TẠO (Routes):** `apps/api-worker/src/routes/admin/{admin-me,admin-feedback,admin-users,admin-questions,admin-usage-stats}.ts` *(mỗi file `< 185 LOC`)*<br>• **TẠO (Workflow):** `apps/api-worker/src/workflows/remove-watermark-workflow.ts` *(~165 LOC)*<br>• **TẠO (Tests):** `apps/api-worker/test/{wave5-admin,remove-watermark-workflow}.test.ts` *(mỗi file `< 190 LOC`)*<br>• **SỬA:** `apps/api-worker/src/index.ts`, `apps/api-worker/wrangler.toml` *(thêm `REMOVE_WATERMARK_WORKFLOW`)* | Mọi file mới `< 200 LOC`. Cấm import `@aws-sdk/client-s3`, `writing-question-crawler/*`, `node:child_process`. |
| **P4-Track-B** *(YouPass GH Actions, CI/CD `ubuntu-latest` & Decommission sau 7d soak)* | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `.github/workflows/crawl-youpass.yml` *(~85 LOC)*<br>• **SỬA:** `.github/workflows/deploy-api.yml`, `scripts/validate-api-deploy-workflow.mjs`<br>• **SAU 7 NGÀY SOAK XANH (PR dọn dẹp cuối):** rút gọn `deploy/maintenance/src/{worker,route-matcher,config}.js` (xóa nhánh `vps` fallback), gỡ NestJS HTTP runtime khỏi `apps/api/` (giữ lại CLI crawler/evals offline trong `apps/cli` nếu cần) | Không sửa `apps/api-worker/*`. Bước gỡ NestJS/VPS **chỉ chạy sau khi đủ 7 ngày soak 100% Hono**. |
| **QA & Review** | `Tester` & `Code Reviewer` | `plans/261219-0454-backend-api-hono-workers-rewrite/reports/qa-phase-04.md` & `review-phase-04.md` | **Read-only** với mã nguồn. |
| **Docs Sync** *(sau Go-Live)* | `Docs Manager (WriteBuddy)` | `docs/deployment-guide.md`, `docs/cloudflare-migration-maintenance-runbook.md`, `apps/api-worker/README.md` | **Read-only** với mã nguồn/test. |

---

## 2. Bước 4.1 — P4-Track-A: Gỡ 4 Điểm Coupling Crawler & Port 3 Admin Controllers

### 2.1. Gỡ Sạch 4 Điểm Coupling Admin ↔ `writing-question-crawler`
Đối chiếu trực tiếp từ [hono-portability-audit.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-portability-audit.md):
1. `admin-crawl-run-mapper.ts#L10` → viết lại pure mapper `apps/api-worker/src/services/admin-crawl-run-mapper.ts` (~90 LOC) chỉ đọc collection `crawl_runs` qua `MongoPoolDO` (0 import crawler).
2. `admin-writing-questions.controller.ts#L47-L50` & `admin-writing-questions.service.ts#L35-L47` →
   - `GET /admin/questions/crawl-status`: đọc thẳng `crawl_runs` từ Atlas qua `MongoPoolDO`.
   - `POST /admin/questions/crawl`: gọi GitHub REST API `POST /repos/vinh19410/Ieltswritingaigrader/actions/workflows/crawl-youpass.yml/dispatches` (bằng `GH_CRAWL_DISPATCH_TOKEN` secret, trả `202 Accepted` kèm link GitHub Actions run; nếu không cấu hình token thì trả `501` kèm hướng dẫn chạy CLI local).
3. `admin.module.ts#L5-L14,#L32-L51` → loại bỏ hoàn toàn `IMAGE_PIPELINE_FACTORY`, `@aws-sdk/client-s3` và `node:child_process` (`magick`) khỏi runtime API.

### 2.2. `upload-image` Native R2 Binding & `admin-users` Bounded Query
- **`POST /admin/questions/upload-image` (`services/admin-r2-upload.ts`, ~115 LOC):**
  - Chặn sớm `Content-Length > 11 * 1024 * 1024` (`413`).
  - Đọc 12 byte đầu kiểm tra magic bytes thực sự (`FF D8 FF` JPEG, `89 50 4E 47` PNG, `52 49 46 46 ... 57 45 42 50` WebP) — không chỉ tin `Content-Type`.
  - Stream thẳng qua `FixedLengthStream(file.size)` lên **`env.R2_BUCKET.put(key, stream, { httpMetadata })`** (0 `@aws-sdk/client-s3`, 0 Base64).
- **`GET /admin/users` (`services/admin-users-query.ts`, ~155 LOC — Binding Ruling #2):**
  - Loại bỏ nguy cơ OOM 128 MB tại `admin-users.service.ts:224-246` (`$sort/$group/$facet` toàn collection `grading_results`):
    - Phân trang từ bảng `users` trước (`$skip` / `$limit <= 50` + projection gọn chỉ lấy trường hiển thị).
    - Sau đó chỉ `$lookup` / `$match: { userId: { $in: pageUserIds } }` trên tập `<= 50` user của trang hiện tại để tính tổng số bài/band trung bình (tốn `< 50 KB` RAM thay vì quét cả collection).
- **`GET /admin/me`, `/admin/feedback*`, `/admin/usage-stats`:** Port đầy đủ qua `admin-guard.ts` (đọc `ADMIN_USER_IDS` / `CONTENT_EDITOR_USER_IDS` fail-closed nếu rỗng).

### 2.3. `RemoveWatermarkWorkflow` — GPT Image 2 Zero-OOM & Zero Double-Bill (Binding Ruling #3)
Thay thế `remove-watermark-via-gpt-image-2.ts` (180s) bằng **`apps/api-worker/src/workflows/remove-watermark-workflow.ts`** (~165 LOC):
- Endpoint `POST /admin/questions/:id/remove-watermark` tạo job idempotent → khởi chạy `env.REMOVE_WATERMARK_WORKFLOW.create({ id: jobId, params: { questionId, sourceR2Key } })` → trả `202 Accepted { jobId, pollUrl }` (cùng pattern polling `adminJobStatusSchema` đã quen thuộc ở Wave 4).
- **Quy tắc chống double-bill & OOM 128 MB bên trong Workflow step:**
  1. Cấu hình step **`retries: { limit: 0 }`** và khởi tạo `new OpenAI({ apiKey, maxRetries: 0, timeout: 180_000 })` — **tuyệt đối không retry tự động** gọi `gpt-image-2`.
  2. Đọc ảnh nguồn từ `const obj = await env.R2_BUCKET.get(sourceR2Key)`: kiểm tra cứng **`obj.size <= 8 * 1024 * 1024` (8 MB)** (nếu vượt 8 MB → fail `NonRetryableError('IMAGE_TOO_LARGE_FOR_WORKER')`, tránh ảnh YouPass 12.6 MB gây OOM).
  3. Đọc `ArrayBuffer` → dựng `File` cho `openai.images.edit({ model: 'gpt-image-2', ... })`, sau khi gọi xong **bỏ tham chiếu buffer ảnh gốc ngay lập tức** (`originalBytes = null`).
  4. Giải mã `response.data[0].b64_json` **theo từng chunk** (vd 256 KB base64/lần → `Uint8Array`, không dùng `Buffer` và không nhân đôi chuỗi trung gian) → ghi thẳng **`await env.R2_BUCKET.put(cleanKey, outputBytes, { httpMetadata: { contentType: 'image/png' } })`** → cập nhật `writing_questions.imageUrl` qua `MongoPoolDO`.

---

## 3. Bước 4.2 — P4-Track-B: `crawl-youpass.yml` & Di cư CI/CD sang `ubuntu-latest`

### 3.1. GitHub Actions `.github/workflows/crawl-youpass.yml` (~85 LOC)
- Kích hoạt bằng `workflow_dispatch` (nhận inputs: `limit`, `dry_run`, `question_ids`) và/hoặc lịch cron tùy chọn.
- Chạy trên **`ubuntu-latest`**, cài `imagemagick` (`sudo apt-get update && sudo apt-get install -y imagemagick`), `pnpm install --frozen-lockfile`, rồi chạy CLI `writing-question-crawler` trực tiếp với `MONGODB_URI` (Atlas SG) và R2 credentials → **100% cô lập `magick` khỏi runtime API online**.

### 3.2. Nâng cấp `.github/workflows/deploy-api.yml` & `scripts/validate-api-deploy-workflow.mjs`
- Chuyển toàn bộ 3 job (`test_and_verify`, `deploy_production`, `notify_discord`) sang **`runs-on: ubuntu-latest`** (xóa hoàn toàn `[self-hosted, Linux, X64]`, `docker/build-push-action`, `appleboy/ssh-action`).
- **Pipeline chuẩn của `deploy-api.yml`:**
  1. `test_and_verify`: `pnpm install --frozen-lockfile` → `pnpm run test:ci` (gồm `@writebuddy/domain` tests, **`@cloudflare/vitest-plugin`** cho `apps/api-worker`, `deploy/maintenance` tests, typecheck, build).
  2. `deploy_production` (hỗ trợ cả `push main` & `workflow_dispatch` với `release_sha` + `confirm_database`):
     - Giữ nguyên guard xác thực `RELEASE_SHA` thuộc `origin/main` và `CONFIRM_DATABASE === vars.PRODUCTION_MONGODB_DB_NAME` (`writebuddy`).
     - Chạy **`pnpm db:ensure-indexes`** đối chiếu `MONGODB_DB_NAME === $CONFIRM_DATABASE` (đảm bảo mọi index đã tồn tại trên Atlas trước khi Worker mới nhận traffic).
     - Chạy **`pnpm --filter @writebuddy/api-worker exec wrangler deploy --var APP_VERSION:... --var GIT_SHA:$RELEASE_SHA --var BUILD_AT:...`** bằng `CLOUDFLARE_API_TOKEN`.
     - Verify post-deploy: `curl -fsS https://api.writebuddy.io.vn/health` (`"mongo":"connected"`) và `curl -fsS https://api.writebuddy.io.vn/version` chứa `$RELEASE_SHA`. Nếu fail → tự động chạy **`wrangler rollback --yes`**!
  3. `notify_discord`: giữ nguyên thông báo tiếng Việt tới `DISCORD_WEBHOOK_URL` trên `ubuntu-latest`.
- Cập nhật [scripts/validate-api-deploy-workflow.mjs](file:///data/projects/Ieltswritingaigrader/scripts/validate-api-deploy-workflow.mjs) khẳng định hợp đồng an toàn mới (`runs-on: ubuntu-latest`, không còn `self-hosted`, `db:ensure-indexes` chạy trước `wrangler deploy`, `wrangler rollback` khi `/health` hoặc `/version` fail).

---

## 4. Bước 4.3 — Cắt Wave 5, Soak 7 Ngày 100% Hono & Giải thể Sạch VPS `116.118.9.81`

### 4.1. Cắt Wave 5 & Soak 7 Ngày (100% Traffic trên Hono Workers)
1. Deploy `apps/api-worker` Wave 5 + cập nhật KV `ROUTE_MIGRATION_MAP` thêm toàn bộ `/admin/*` → `hono` (lúc này **100% 21 controllers** đã chạy trên Hono Native Workers).
2. Thực hiện smoke test Admin (`/admin/me`, `/admin/users`, `/admin/questions/upload-image`, `/admin/questions/:id/remove-watermark`, `/admin/questions/crawl` trigger `crawl-youpass.yml`, `/admin/usage-stats`) và diễn tập **KV rollback `< 10 giây`** cho Wave 5.
3. Chạy thử **1 lượt deploy sạch** qua `.github/workflows/deploy-api.yml` trên `ubuntu-latest` và xác nhận xanh 100%.
4. **Cửa sổ Soak 7 Ngày Liên tiếp** *(VPS `116.118.9.81` giữ ở trạng thái standby `docker compose stop api`, `DISABLE_SCHEDULERS=true`)*:
   - Theo dõi hằng ngày Cloudflare Workers Logs, Sentry, Atlas Metrics & `EVENTS_DLQ`:
     - **`0`** lỗi OOM (`exceededMemory`), **`0`** message tồn trong `EVENTS_DLQ`, **`0`** orphan `transactions`, **`0`** sai giờ cron (00:05 / 00:30 / 09:00 VN), **`<= 16`** connections từ Workers trên Atlas, DO GB-s trong ngân sách.

### 4.2. Checklist Giải thể VPS & Dọn dẹp Repository (Sau Đủ 7 Ngày Soak Xanh)
1. **Dọn `deploy/maintenance`:** Chuyển mặc định routing sang direct Service Binding `env.HONO_API.fetch(request)` (gỡ nhánh fallback `vps` và xóa key `ROUTE_MIGRATION_MAP` thừa; vẫn giữ nguyên cơ chế `MAINTENANCE_MODE`, `BYPASS_SECRET`, chặn `410 /sepay-payment`, Unified CORS & `[[ratelimits]]`).
2. **Kiểm tra DNS `api.writebuddy.io.vn`:** Đổi bản ghi origin placeholder (`AAAA 100::` proxied Orange Cloud vì Worker Route sở hữu 100% traffic) — không còn trỏ IP `116.118.9.81`.
3. **Hủy tài nguyên VPS `116.118.9.81`:**
   - Lưu bản snapshot backup cuối từ Atlas / lưu trữ log lịch sử nếu cần.
   - Gỡ GitHub self-hosted runner khỏi `Settings → Actions → Runners`.
   - Thu hồi SSH key deploy (`VPS_SSH_KEY`, `VPS_HOST`, `VPS_USER`, `DOCKERHUB_TOKEN` khỏi GitHub Secrets).
   - Xóa VPS `116.118.9.81` (cắt hoàn toàn chi phí VPS).
4. **Gỡ NestJS HTTP Runtime khỏi Repo:**
   - Gỡ toàn bộ NestJS controllers/modules/guards/Dockerfile khỏi `apps/api/` (nếu vẫn giữ CLI crawler/evals offline, gom gọn sang `apps/cli/` dùng chung `@writebuddy/domain` & `@writebuddy/contracts`; xóa dependencies `@nestjs/*`, `express`, `multer`, `mammoth`, `rxjs`, `@sentry/node` khỏi workspace).
   - `Docs Manager` cập nhật `docs/deployment-guide.md`, `docs/cloudflare-migration-maintenance-runbook.md` và `apps/api-worker/README.md`.

---

## 5. Failure Modes & Edge Cases Phase 04

| Failure Mode | Tác động | Cách phòng ngừa & Xử lý |
| :--- | :--- | :--- |
| Ảnh YouPass nặng `12.6 MB` gọi `remove-watermark` | OOM 128 MB trong Workflow | Kiểm tra `obj.size <= 8 MB` từ `R2_BUCKET.get()`; ảnh lớn hơn xử lý qua `crawl-youpass.yml` (ImageMagick/resize) trước. |
| Workflow retry `gpt-image-2` khi timeout mạng | Double-bill OpenAI Image API | Khóa cứng `retries: { limit: 0 }` ở Workflow step + `maxRetries: 0` ở OpenAI SDK. |
| Hủy VPS trước khi chuyển `deploy-api.yml` sang `ubuntu-latest` | Mất hoàn toàn khả năng CI/CD deploy | Bắt buộc chứng minh **ít nhất 1 lần deploy production xanh trên `ubuntu-latest`** trước khi chạm vào VPS. |
| `admin-users` quét toàn collection `grading_results` | OOM Mongo DO hoặc chậm > 5s | Phân trang `users` (`<= 50` user/trang) trước, rồi `$match: { userId: { $in: pageUserIds } }`. |

---

## 6. Tiêu chí Hoàn thành Phase 04 (Exit Checklist)

- [ ] Gỡ sạch 4 điểm coupling Admin ↔ crawler; `0` import `@aws-sdk/client-s3` và `magick` trong `apps/api-worker`.
- [ ] `wave5-admin.test.ts` & `remove-watermark-workflow.test.ts` PASS 100% trên `@cloudflare/vitest-plugin` (`retries: { limit: 0 }`, cap `<= 8 MB`, chunked `b64_json`).
- [ ] `crawl-youpass.yml` chạy thành công trên `ubuntu-latest`; `deploy-api.yml` + `validate-api-deploy-workflow.mjs` chạy xanh 100% trên `ubuntu-latest` (**Gate 4**).
- [ ] Soak **7 ngày liên tiếp** 100% traffic trên Hono Workers đạt 0 OOM, 0 DLQ, 0 lỗi thanh toán/cron.
- [ ] VPS `116.118.9.81` đã giải thể, `ROUTE_MIGRATION_MAP` đã rút gọn, NestJS HTTP runtime đã gỡ khỏi repo, tài liệu `docs/` đã đồng bộ.

---

## 7. Phụ lục Phase 05 (Tùy chọn): Chuyển đổi MongoDB Atlas → Cloudflare D1 + Drizzle ORM

> **Khi nào kích hoạt phụ lục này?**
> - **Nhánh A (Tối ưu TCO sau Phase 04):** Khi toàn bộ API đã chạy ổn định 100% trên Hono Workers và Owner muốn xóa hoàn toàn hóa đơn MongoDB Atlas ($15–$57/tháng ở Growth) về **$0 DB** trên Workers Paid $5.
> - **Nhánh B (Pivot khẩn cấp Ngày thứ 2 của Phase 00):** Khi **Gate 0 POC FAIL** với `mongodb@7` trong `workerd` (tận dụng nguyên vẹn `packages/domain`, Workflows, Queues, R2 và `PaymentSessionDO` — chỉ thay lớp `apps/api-worker/src/db/`).

### 7.1. Phạm vi & Ràng buộc Cứng của D1 (Kiểm chứng 2026)
- **Giới hạn nền tảng D1 Paid:** Tối đa **10 GB / DB**, **2 MB / row** (`2,000,000 bytes`), **100 bound params / câu SQL** (mọi bulk insert Drizzle phải chunk `<= floor(100 / numCols)` dòng/batch), **single-writer** primary + Global Read Replicas.
- **Tiên quyết kiểm tra dữ liệu:** Chạy script đo `maxBsonBytes` trên 23 collections (đặc biệt `grading_results` và `writing_questions`). Mọi trường binary/ảnh phải nằm trên R2 (cấm lưu base64 trong D1 row).

### 7.2. Lộ trình 4 Bước nếu Triển khai Phase 05 (Ước tính 2–3 Tuần — Big-Bang Cutover)
1. **Thiết kế Schema Hybrid Relational + JSON (`packages/db-d1` + Drizzle ORM):**
   - Nhóm bảng phẳng quan hệ (`users`, `orders`, `transactions`, `subscriptions`, `user_daily_quotas`, `grading_jobs`, `cron_locks`, `email_leads`, `feedback`, `ai_usage_logs`).
   - Nhóm bảng Hybrid JSON (`grading_results`, `writing_questions`, `ielts_writing_framework`, `user_progress_stats`): tách cột lọc/index (`id`, `user_id`, `task_type`, `overall_band`, `graded_at`) ra cột thường, phần chi tiết chấm điểm lưu `TEXT` (`mode: 'json'`) + dùng **`env.DB.withSession()`** (Sessions API bookmark) cho mọi luồng read-after-write và **`db.batch([...])`** cho thao tác nguyên tử.
   - Viết lại 6 truy vấn `.aggregate()` (`leaderboard`, `admin-users`, `ai-usage-stats`, `submission-query-helpers`) sang SQL index hóa.
2. **Thay Thế Lớp `apps/api-worker/src/db/` (Seam 1):**
   - Hoán đổi các hàm repository từ `MongoPoolDO` EJSON RPC sang Drizzle D1 queries; **giữ nguyên 100%** Hono routes, `packages/domain`, Workflows, Queues, R2, `PaymentSessionDO` và bộ contract tests `@cloudflare/vitest-plugin`.
   - Cập nhật CLI offline (`crawl-youpass.yml` & `grading-evals`) đọc/ghi qua D1 HTTP API hoặc Admin API thay vì kết nối MongoDB trực tiếp.
3. **ETL & Kiểm chứng Đối chiếu 23 Collections:**
   - Script ETL idempotent export Atlas → transform (`ObjectId` → 24-char hex `TEXT` PK để giữ nguyên 100% URL `/submissions/:id` & `/writing-questions/:id`) → import chunked vào D1 Staging; verify 100% row count, checksum & parity test.
4. **Cửa sổ Big-Bang Cutover (1–2 Giờ Maintenance):**
   - T-20m khóa `POST /payment/orders` chờ `pending = 0` → bật `MAINTENANCE_MODE=true` → chạy final ETL Atlas → D1 → verify count/checksum → deploy Worker trỏ D1 → smoke test qua `BYPASS_SECRET` → tắt Maintenance. Giữ Atlas snapshot read-only 14 ngày để kiểm toán đối chiếu.
