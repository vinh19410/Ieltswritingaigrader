---
title: "Phase 02: Grading Workflows & R2, Admin SQL/Watermark, Cổng Nội bộ /internal/* & Deploy Trước apps/web"
description: "Triển khai Grading Workflows + Direct-to-R2 Presigned PUT + fflate streaming <=2MB + visual-hash-stream (0 D1 I/O lúc gọi LLM, maxRetries=0, grading_jobs Idempotency-Key, quotaReleased), Admin (gỡ 4 coupling crawler, R2 native, admin-users json_each 500 IDs + ROW_NUMBER, RemoveWatermarkWorkflow retries=0 <=8MB), tuyến nội bộ /internal/* (0 D1 HTTP token, no CORS, SHA-256 timingSafeEqual, COALESCE R2 URL, <=20 items, <=1MB, 60 rpm, x-actor) + crawl-youpass.yml trên ubuntu-latest, và deploy trước apps/web tương thích 200/202 + Presigned PUT + vá 3 bug checkout.tsx."
status: pending
priority: P1
effort: 8-11d
phase: 02
depends_on: [01]
tags: [phase-02, grading-workflows, r2-presign, fflate, admin, internal-api, apps-web]
created: 2026-12-19
---

# Phase 02: Grading Workflows & R2, Admin, Cổng Nội bộ `/internal/*` & Deploy Trước `apps/web`

- **Kế hoạch mẹ:** [plan.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/plan.md)
- **Pha tiền đề:** [phase-01-core-public-user-payment-and-lazy-expiry.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/phase-01-core-public-user-payment-and-lazy-expiry.md) (**Core + Payment + Queues PASS trên Staging D1**).
- **Phán quyết áp dụng:** **Binding Ruling #1** (`grading_jobs`, `grading_rewrites`, cấm chạm D1 trong lúc `GradingWorkflow` chờ OpenAI), **Ruling #4** (OD-2 Zero-OOM 128 MB, `admin-users` 500 IDs dùng `json_each(?1)`), **Ruling #5** (deploy trước `apps/web` tương thích cả backend cũ & mới), **Ruling #6** (tuyến `/internal/*`, cấm D1 HTTP API token cho CLI/CI).

---

## 1. Track P2-A: Contracts & Deploy Trước `apps/web` Tương thích (Song song P2-B & P2-C)

> **Bắt buộc theo Binding Ruling #5:** Bản `apps/web` mới phải hoạt động trơn tru trên **cả VPS NestJS hiện tại (HTTP `200`) lẫn Hono + D1 (HTTP `202` + Presigned PUT)** và được deploy lên Production **TRƯỚC** cửa sổ Big-Bang Cutover Phase 03.

1. **Mở rộng `packages/contracts/src/` (`< 100 LOC`/file):**
   - `upload-presign.ts`: Zod v4 schema cho `POST /uploads/presign` (`filename`, `contentType`, `sizeBytes <= 10_485_760`) → `{ uploadUrl, objectKey, expiresAt }`.
   - `grading-job.ts`: schema cho response `202 Accepted` `{ jobId, status }` và `GET /grading/jobs/:id` (`queued | running | completed | failed`, `result`, `errorCode`).
   - `internal-api.ts`: schema chuẩn cho `POST /internal/writing-questions/batch-upsert` (`items.length <= 20`), `POST /internal/crawl-runs`, `POST /internal/uploads/presign`, `POST /internal/writing-questions/:id/surfaces`.
2. **Vá đủ 3 bug SSE ở `apps/web/src/routes/_fullscreen/checkout.tsx` (`checkout-order-stream.ts`, `~135 LOC`):**
   - Bug 1: Kiểm tra `!res.ok` trước khi đọc stream — nếu lỗi HTTP (`401`/`502`/`503`) lập tức chuyển fallback polling.
   - Bug 2: Khi stream đóng sớm (`done: true`) nhưng chưa nhận event `completed` → tự động chuyển sang polling `GET /payment/orders/:id/status` thay vì đứng im.
   - Bug 3: Dùng `new TextDecoder().decode(chunk, { stream: true })` kèm line buffer để không làm đứt chunk UTF-8 hoặc dòng SSE `data:`.
   - **Bổ sung cho ca VietQR trễ (Ruling #3 & #5):** Sau khi đồng hồ countdown 15 phút chạm `0`, tiếp tục **fallback polling thêm 5–10 phút** (mỗi 10–15 giây, tự dừng khi nhận `completed` hoặc tab đóng) để bắt kịp trường hợp khách quét mã phút 14:50 và SePay báo về phút 15:30.
3. **Tương thích `200`/`202` & Direct-to-R2 Presigned PUT trên `apps/web/src/app/api-client.ts`:**
   - Tạo `grading-job-poller.ts` (`~130 LOC`): gửi header `Idempotency-Key: crypto.randomUUID()` tại 4 điểm (`POST /grading`, `/grading/from-file`, `/grading/full-test`, `/grading/:submissionId/rewrite`). Nếu server trả `200` (VPS cũ) → trả kết quả ngay; nếu server trả `202` (Hono D1 mới) → poll `GET /grading/jobs/:id` với backoff `1.5s → 3s → 5s` cho đến khi `completed`/`failed`.
   - Tạo `r2-presigned-upload.ts` (`~95 LOC`): gọi `POST /uploads/presign`; nếu trả `200` → PUT trực tiếp file PDF/ảnh `<= 10 MB` lên R2 rồi gửi `{ r2UploadKey }` vào `POST /grading/from-file`; nếu gặp `404` (VPS cũ chưa có endpoint presign) → fallback multipart truyền thống để không gián đoạn trước cutover.

---

## 2. Track P2-B: Grading Workflows, R2 Presign, `fflate`, Hash-Only & Admin

### 2.1. Upload 10 MB, Streaming `fflate.Unzip` & `visual-hash-stream` (Zero-OOM 128 MB)
- **`extraction/r2-presigner.ts` + `routes/uploads/presign.ts` (`< 120 LOC`):**
  - Dùng **`aws4fetch`** (~5 KB, cấm `@aws-sdk/client-s3`) ký Presigned PUT URL tới `tmp/grading-uploads/${userId}/${uuid}.${ext}` với TTL **5 phút**, khóa chặt `Content-Length <= 10_485_760` và allowlist MIME (`application/pdf`, `image/png`, `image/jpeg`, `image/webp`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`).
  - R2 Lifecycle Rule 24h dọn rác tự động nếu client bỏ giữa chừng; `GradingWorkflow` chủ động `env.R2_BUCKET.delete(r2UploadKey)` ngay sau khi trích xuất/chấm xong.
- **`extraction/docx-stream-extractor.ts` (`~145 LOC`):**
  - Đọc stream từ `env.R2_BUCKET.get(key)` (hoặc `file.stream()`), đẩy từng chunk vào **`fflate.Unzip`** với `UnzipInflate`, đăng ký filter chỉ giải nén duy nhất `word/document.xml` (bỏ qua toàn bộ `word/media/*`).
  - Đếm tổng số byte giải nén thực tế ngay trong callback `ondata`: **abort ngay lập tức** và ném `413 Payload Too Large` nếu vượt **`2 * 1024 * 1024` bytes (2 MB)** (triệt tiêu ZIP-bomb 50 KB → 100 MB), strip XML giữ `\n` tại `</w:p>`, giải mã XML entities và cắt **`8000` ký tự**.
- **`extraction/visual-hash-stream.ts` (`~110 LOC`):**
  - Thay phần đọc `Buffer` trong `question-visual-content-identity.ts` bằng streaming SHA-256 trên `ReadableStream` (`crypto.subtle.digest` từng chunk/từ R2 stream), **tuyệt đối không tạo chuỗi base64 trong Worker RAM** khi chấm bài; dùng `extraction/openai-file-bridge.ts` stream trực tiếp `obj.body` từ `env.R2_BUCKET.get(key)` sang OpenAI Files API (hoặc URL ngắn hạn đã kiểm chứng tại PF-6).

### 2.2. `GradingWorkflow` (`workflows/grading-workflow.ts`, `grading-steps.ts`, `grading-compensation.ts`)
- **Trình tự HTTP `POST /grading*` (trên `first-primary`):**
  1. Đọc `Idempotency-Key` (bắt buộc). Nếu đã có dòng trong `grading_jobs` với `(user_id, idempotency_key)` → trả lại `202 { jobId, status }` (không trừ quota lần 2).
  2. Trừ quota nguyên tử trong `user_daily_quotas` (`quota-atomic.ts`, ghi nhận `quotaCost` & `quotaDateKey` theo UTC/VN rule hiện hữu).
  3. Chèn bản ghi `grading_jobs` (`status = 'queued'`, `quota_released = 0`) bằng `.onConflictDoNothing().returning()` (nếu đua tranh → hoàn quota vừa trừ và trả job cũ).
  4. Khởi chạy `await env.GRADING_WORKFLOW.create({ id: jobId, params: { jobId, userId, kind, r2UploadKey } })` (payload `< 4 KB`, xa dưới trần `1 MiB`/step).
- **Quy tắc chạy bên trong `GradingWorkflow` (Binding Ruling #1 & #4):**
  - **Step 1 (`load-input`):** Đọc input tối thiểu từ D1 (`first-primary`) / R2; giải nén DOCX (`fflate <= 2 MB`) hoặc tạo OpenAI File ID nếu là `from_file`. Trả về payload gọn nhẹ (`< 1 MiB`).
  - **Step 2 (`call-openai` — CẤM CHẠM D1):** Khởi tạo `new OpenAI({ apiKey, baseURL, maxRetries: 0 })` để tránh retry kép làm nổ phí `gpt-6-luna`; **tuyệt đối không gọi bất kỳ truy vấn D1 nào trong suốt thời gian chờ OpenAI API** (tránh giữ kết nối / contention trên single-writer D1). Validate + sanitize kết quả bằng `@writebuddy/domain`.
  - **Step 3 (`persist-result`):** Thực thi **1 `db.batch()`** trên `first-primary`:
    - Upsert `essays` theo `job_id` (`ON CONFLICT(job_id) DO UPDATE`, 0 doc mồ côi `overallBand: 0`).
    - Upsert `grading_results` kèm tách sẵn 4 cột scalar **`tr_band`, `cc_band`, `lr_band`, `gr_band`** và cột nhẹ **`error_summary_json` (~300 B)** ngoài `result_json` (hoặc upsert `grading_rewrites` nếu `kind = 'rewrite'`).
    - Ghi `ai_usage_logs` và cập nhật `grading_jobs` → `status = 'completed', essay_id = ...`.
  - **Step 4 (`post-actions`):** Xóa file tạm R2 (`r2_upload_key`) và đẩy 1 message `grading.completed` vào `EVENTS_QUEUE` (consumer chạy `TrackingStats` `< 5 MB` + kiểm tra `grading_email_daily_counters` atomic & `grading_email_sends` `onConflictDoNothing().returning()` + gửi Resend kèm `Idempotency-Key: grading-email:${essayId}`).
  - **Compensation (`grading-compensation.ts`):** Khi Step 1/2 lỗi vĩnh viễn: cập nhật `grading_jobs` (`status = 'failed'`, `error_code`) và chỉ gọi `releaseSlots(userId, quotaDateKey, quotaCost)` **duy nhất 1 lần** nhờ câu điều kiện nguyên tử `UPDATE grading_jobs SET quota_released = 1 WHERE id = ?1 AND quota_released = 0 RETURNING id` (guard `quotaReleased`).

### 2.3. Admin Controllers, `admin-users` `json_each(?1)` 500 IDs & `RemoveWatermarkWorkflow`
- **Gỡ 4 điểm coupling crawler:** Không import bất kỳ module nào từ `writing-question-crawler/` hay `writing-question-importer/` trong `apps/api-worker/src/routes/admin/*`; đọc lịch sử crawl trực tiếp từ bảng `crawl_runs` trên D1 (`services/admin-crawl-run-mapper.ts`).
- **Upload ảnh đề thi (`POST /admin/questions/upload-image`):** Ghi thẳng qua **`env.R2_BUCKET.put()`** (0 `@aws-sdk/client-s3`).
- **`admin-users` (`services/admin-users-sql.ts`, Binding Ruling #4):**
  - Khi lọc theo tối đa 500 Clerk user IDs (`admin-users.service.ts:223`), **CẤM sinh `IN (?, ?, ... 500)`** (nổ trần 100 bound params D1). Bắt buộc dùng **`json_each(?1)` (chỉ 1 bound param)** kèm `ROW_NUMBER()`:
    ```sql
    WITH filtered_ids AS (
      SELECT value AS user_id FROM json_each(?1)
    ),
    latest_grades AS (
      SELECT
        g.user_id,
        g.overall_band,
        g.graded_at AS last_graded_at,
        ROW_NUMBER() OVER (PARTITION BY g.user_id ORDER BY g.graded_at DESC, g.id DESC) AS rn
      FROM grading_results g
      INNER JOIN filtered_ids f ON f.user_id = g.user_id
    )
    SELECT user_id, overall_band, last_graded_at, COUNT(*) OVER() AS total_count
    FROM latest_grades
    WHERE rn = 1
    ORDER BY last_graded_at DESC, user_id ASC
    LIMIT ?2 OFFSET ?3;
    ```
  - Trạng thái gói của user đọc từ `resolveEffectiveSubscription()` trên bảng `subscriptions`.
- **`admin-usage-stats` (`GET /admin/usage-stats`):** Dịch `.aggregate()` số 6 sang `SELECT substr(created_at, 1, 10) AS date, model, COUNT(*) AS requests, SUM(prompt_tokens) AS prompt_tokens, SUM(completion_tokens) AS completion_tokens, SUM(total_tokens) AS total_tokens FROM ai_usage_logs WHERE ... GROUP BY date, model ORDER BY date DESC`.
- **`RemoveWatermarkWorkflow` (`workflows/remove-watermark-workflow.ts`, `~165 LOC`):**
  - Chạy GPT Image 2 HTTP API (`gpt-image-2`, timeout 180s, **0 `magick`**, **0 Container**) với cấu hình Workflow step **`retries: { limit: 0 }`** (chống gọi lặp tốn tiền).
  - Ràng buộc kích thước ảnh đầu vào **`<= 8 MB`** (trả `413` nếu vượt); khi OpenAI trả `b64_json`, giải mã **theo từng chunk 64 KB** sang `Uint8Array` (tránh nhân đỉnh RAM trong 128 MB) rồi ghi thẳng qua `env.R2_BUCKET.put()` và cập nhật `writing_questions.source_image_url`.

---

## 3. Track P2-C: Cổng Nội bộ `/internal/*` cho Offline CLI & `crawl-youpass.yml` (Binding Ruling #6)

> **Quy tắc tuyệt đối:** **CẤM** cấp Cloudflare D1 HTTP API token cho CLI local hay GitHub Actions. Mọi thao tác crawl/import/prewarm đi qua `/internal/*` trên Hono Worker.

1. **Middleware bảo vệ `/internal/*` (`middleware/internal-auth.ts`, `~130 LOC`):**
   - **Tắt hoàn toàn CORS** trên mọi route `/internal/*` (không trả bất kỳ `Access-Control-*` header nào; `OPTIONS` trả `405`/`403`).
   - Xác thực `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>` bằng hash **SHA-256** cả 2 chuỗi rồi so sánh qua **`crypto.subtle.timingSafeEqual`** (fail-closed `401` nếu secret rỗng hoặc sai).
   - Hỗ trợ kiểm tra lớp 2 tùy chọn: nếu biến `CF_ACCESS_AUD` / header Cloudflare Access Service Token được bật thì xác thực bổ sung trước khi vào handler.
   - Bắt buộc header **`x-actor`** (ví dụ `gh-actions:crawl-youpass` hoặc `cli:<username>`) và ghi structured audit log (`actor`, `route`, `itemCount`, `durationMs`) vào Logs & Sentry breadcrumb.
   - Giới hạn tốc độ riêng **`INTERNAL_RATE_LIMITER`: 60 req/phút** (`429` nếu vượt) và giới hạn thân request **`bodyLimit` `<= 1 MB`** (`413` nếu vượt).
   - Toàn bộ `/internal/*` chạy trên **`first-primary`**.
2. **4 Endpoint `/internal/*` (`routes/internal/`, mỗi file `< 160 LOC`):**
   - `POST /internal/writing-questions/batch-upsert`: nhận tối đa **`20 items`/request** (cấm base64 ảnh; chỉ nhận URL R2 sau khi đã upload presigned); ghi bằng `batchInsertD1` chunk `Math.max(1, Math.floor(90 / cols))` trong `db.batch()`, bắt buộc bảo toàn URL ảnh R2 hiện có bằng **`source_image_url = COALESCE(excluded.source_image_url, writing_questions.source_image_url)`** (khớp `writing-question-repository.ts:68-86`).
   - `POST /internal/crawl-runs`: bắt buộc header **`Idempotency-Key`**, insert `crawl_runs` với `.onConflictDoNothing().returning()` để retry CI không nhân bản run.
   - `POST /internal/uploads/presign`: cấp R2 Presigned PUT URL (`aws4fetch`, TTL 5m, max 8 MB) cho CLI crawler tải ảnh đã chạy `magick` trực tiếp lên R2.
   - `POST /internal/writing-questions/:id/surfaces`: ghi kết quả `prewarm:*` vào `writing_question_surfaces` với kiểm tra CAS `(source_hash, generated_at)` + `DELETE` cho `$unset`.
3. **Cập nhật CLI & Tạo `.github/workflows/crawl-youpass.yml`:**
   - Tạo `apps/api/src/commands/internal-api-client.ts` (`~140 LOC`) gọi `/internal/*` kèm `INTERNAL_SERVICE_TOKEN`, `x-actor`, `Idempotency-Key` và upload ảnh qua presigned URL.
   - Cập nhật `import-writing-questions.command.ts`, `crawl-writing-questions.service.ts`, `find-orphan-candidates.ts` đọc/ghi qua `internal-api-client.ts` (bỏ phụ thuộc `MongoClient` cho luồng mới).
   - Tạo `.github/workflows/crawl-youpass.yml` (`~85 LOC`, `workflow_dispatch`) chạy trên **`ubuntu-latest`** (cài `imagemagick`, chạy CLI YouPass crawler → đẩy kết quả qua `/internal/*`, 0 D1 token).

---

## 4. Disjoint File Ownership (Phase 02 — Mọi file mới `< 200 LOC`)

| Track | Chủ sở hữu | File độc quyền | Cấm chạm |
| :--- | :--- | :--- | :--- |
| **P2-Track-A** | `Fullstack Dev` | `packages/contracts/src/{grading-job,upload-presign,internal-api,index}.ts`; `apps/web/src/app/{checkout-order-stream,grading-job-poller,r2-presigned-upload,api-client}.ts`; `apps/web/src/routes/_fullscreen/checkout.tsx`; `apps/web/test/{checkout-order-stream,grading-job-poller,r2-presigned-upload}.test.ts` | `apps/api-worker/*`, `apps/api/*`, `.github/*` |
| **P2-Track-B** | `Fullstack Dev` | `apps/api-worker/src/extraction/*`, `src/routes/uploads/presign.ts`, `src/routes/grading/*`, `src/workflows/*`, `src/queues/{grading-completed-handler,grading-email-service,events-consumer}.ts`, `src/routes/admin/*`, `src/services/{admin-users-sql,admin-r2-upload,admin-crawl-run-mapper}.ts`, `test/{docx-zip-bomb,visual-hash-stream,grading-workflow,admin-users-500-ids,remove-watermark}.test.ts`, cập nhật `src/index.ts` & `wrangler.toml` | `apps/web/*`, `packages/contracts/*`, `routes/internal/*`, `.github/*` |
| **P2-Track-C** | `Fullstack Dev` | `apps/api-worker/src/middleware/internal-auth.ts`, `src/routes/internal/*`, `test/internal-api-security.test.ts`; `apps/api/src/commands/{internal-api-client,import-writing-questions.command}.ts`; `apps/api/src/writing-question-crawler/{crawl-writing-questions.service,find-orphan-candidates}.ts`; `.github/workflows/crawl-youpass.yml` | `apps/web/*`, `src/routes/grading/*`, `src/routes/admin/*` |
| **QA & Review** | `Tester`, `Code Reviewer` | `plans/261219-1531-backend-api-hono-d1-rewrite/reports/{qa,review}-phase-02.md` | Chỉ đọc mã nguồn |

---

## 5. Ma trận Kiểm thử Phase 02 (`@cloudflare/vitest-plugin` + Web Vitest)

| Ca kiểm thử | File test / Lệnh | Điều kiện PASS đo lường được |
| :--- | :--- | :--- |
| **DOCX ZIP-bomb & `visual-hash-stream`** | `docx-zip-bomb.test.ts`, `visual-hash-stream.test.ts` | File DOCX nén 50 KB giải nén ra 100 MB bị abort ngay khi `> 2 MB` (`413`), không OOM; DOCX hợp lệ trích đúng text `<= 8000` chars; `visual-hash-stream` trả đúng SHA-256 mà không dùng base64. |
| **`GradingWorkflow` Idempotency & No D1 during LLM** | `grading-workflow.test.ts` | Replay cùng `Idempotency-Key` không trừ quota lần 2; spy `env.DB` xác nhận **0 lệnh SQL trong Step 2 gọi OpenAI**; OpenAI lỗi 500 ở lần đầu không retry trong SDK (`maxRetries: 0`) và chỉ hoàn quota đúng 1 lần nhờ `quotaReleased`; thành công ghi `essays` + `grading_results` (đủ 4 band scalar + `error_summary_json`) trong 1 `db.batch()`. |
| **`admin-users` 500 IDs `json_each(?1)`** | `admin-users-500-ids.test.ts` | Truyền đúng 500 Clerk user IDs vào query → chạy thành công trong **1 bound param**, không nổ lỗi `too many SQL variables` (100 params), trả đúng bài chấm mới nhất (`rn = 1`) + `total_count`. |
| **`RemoveWatermarkWorkflow` `<= 8 MB`** | `remove-watermark.test.ts` | Ảnh `> 8 MB` bị từ chối `413`; ảnh 7.5 MB chạy với `retries: { limit: 0 }`, giải mã chunked `b64_json` và lưu thẳng `env.R2_BUCKET` (0 OOM). |
| **An toàn Tuyến `/internal/*`** | `internal-api-security.test.ts` | `OPTIONS /internal/*` không trả `Access-Control-Allow-Origin`; sai token → `401`; thiếu `x-actor` → `400`; gửi 21 items → `400`; body `> 1 MB` → `413`; request thứ 61 trong 1 phút → `429`; `batch-upsert` có `sourceImageUrl: null` vẫn **giữ nguyên R2 URL cũ** qua `COALESCE`; `crawl-runs` cùng `Idempotency-Key` không tạo bản ghi trùng. |
| **Web Pre-Cutover Compatibility** | `pnpm --filter @writebuddy/web test` | `checkout.tsx` tự chuyển polling khi `!res.ok`, `done: true`, chunk UTF-8 tách giữa chừng, và tiếp tục poll 5–10p sau khi countdown chạm 0; `submitAndPollJob()` xử lý trơn tru cả `200` (VPS) lẫn `202` (Hono). |

---

## 6. Failure Modes & Kế hoạch Rollback

| Failure Mode | Dấu hiệu nhận diện | Cách khắc phục / Rollback |
| :--- | :--- | :--- |
| **FM-09: `apps/web` deploy trước nhưng làm hỏng upload/grading trên VPS cũ** | Người dùng VPS nhận 404 từ `/uploads/presign` hoặc treo polling. | `r2-presigned-upload.ts` tự fallback multipart khi `/uploads/presign` trả 404, `submitAndPollJob()` nhận thẳng `200`; nếu có hồi quy trên web, rollback ngay deployment `apps/web` trên Cloudflare Workers Assets (`< 30s`). |
| **FM-10: `GradingWorkflow` treo hoặc double-charge khi OpenAI chậm 180s** | Tăng số lần trừ quota hoặc OpenAI bị gọi 2 lần cho 1 bài. | Khóa cứng `maxRetries: 0` trên OpenAI SDK, kiểm tra `grading_jobs.idempotency_key` trước khi reserve, và bảo vệ `releaseSlots()` bằng `UPDATE ... WHERE quota_released = 0`. |
| **FM-11: Rò rỉ `INTERNAL_SERVICE_TOKEN` trên CI/CLI** | Log bất thường với `x-actor` lạ hoặc chạm 60 rpm trên `/internal/*`. | Xoay ngay `INTERNAL_SERVICE_TOKEN` bằng `wrangler secret put` + GitHub Secret (`< 1 phút`), kích hoạt thêm lớp Cloudflare Access Service Token; blast radius chỉ giới hạn trong 4 route nội bộ, không chạm được bảng `users`/`orders`/`subscriptions`. |

---

## 7. Exit Checklist (Gate 1 & Gate 2 Hoàn tất — Bắt buộc PASS Trước Phase 03)

- [ ] Toàn bộ 21 controllers (19 feature + `AppController` + đã xóa `SepayPublicWebhookController`) + `/uploads/presign` + `/internal/*` hoàn thiện và chạy xanh trên Staging D1 (`apac`).
- [ ] Pass 100% ma trận kiểm thử Phase 02 (`docx-zip-bomb`, `visual-hash-stream`, `grading-workflow`, `admin-users-500-ids`, `remove-watermark`, `internal-api-security`).
- [ ] Stress test 128 MB RAM trên Staging (10 concurrent DOCX + 5 presigned 10 MB PDF/Img + 2 `full-test` + 1 `remove-watermark` 8 MB): **`0` OOM (`exceeded memory limit`)**.
- [ ] `crawl-youpass.yml` chạy thử thành công trên `ubuntu-latest` đẩy dữ liệu vào Staging qua `/internal/*` (xác nhận 0 D1 HTTP API token).
- [ ] **`apps/web`** (vá 3 bug `checkout.tsx` + poll 5–10p + `200`/`202` + Presigned PUT) đã deploy xanh trên Production và hoạt động bình thường với VPS cũ.
- [ ] `Tester (WriteBuddy)` ký `reports/qa-phase-02.md` và `Code Reviewer (WriteBuddy)` ký `reports/review-phase-02.md` (0 file mới `>= 200 LOC`).
