---
title: "Phase 03: Wave 4 — Grading Cloudflare Workflows, Direct-to-R2 Presigned PUT & Streaming DOCX Zero-OOM"
phase: 3
status: pending
effort: 7-10d
depends_on: [phase-02-wave3-atomic-payment-webhooks-crons]
gates: [Gate 1 (128 MB RAM: Presigned PUT, fflate ZIP-bomb, hash-only), Gate 3 (Workflows maxRetries=0, quotaReleased, Queue DLQ), Gate 4 (Rollback <10s)]
created: 2026-12-19
---

# Phase 03: Wave 4 — Grading Cloudflare Workflows, Direct-to-R2 Presigned PUT & Zero-OOM File Extraction

- **Mục tiêu:**
  1. Triển khai **Direct-to-R2 Presigned PUT (`Option 4B`)** (`POST /uploads/presign` ký bằng `aws4fetch` ~5 KB, TTL 5 phút, max 10 MB, R2 Lifecycle 24h) cho PDF/Ảnh, kết hợp streaming **`fflate.Unzip`** (`<= 2 MB` uncompressed, chống ZIP-bomb, cắt `8000` chars) cho `.docx` và nhánh **hash-only streaming** trong `question-visual-content-identity.ts` — đảm bảo **0 OOM** dưới trần **128 MB RAM**.
  2. Triển khai **Cloudflare Workflows (`202 Accepted` + `grading_jobs` `Idempotency-Key`)** cho toàn bộ 4 route grading (`single`, `from-file`, `full-test`, `rewrite`): truyền ID nhẹ (`< 1 MiB`/step), reserve quota + upsert `grading_jobs/{jobId}` nguyên tử **TRƯỚC** `GRADING_WORKFLOW.create`, OpenAI SDK **`maxRetries: 0`**, upsert `essays` theo `jobId`, và cờ `quotaReleased` bảo vệ `releaseSlots(..., reservedDateKey)`.
  3. Đưa `grading.completed` lên **`EVENTS_QUEUE` + `EVENTS_DLQ`**: `TrackingStats` bỏ `recomputeInFlight` và **dedupe `userId` theo batch**; `autoSendAfterGrade` dùng **Resend `Idempotency-Key`** và **rethrow lỗi transient**.
  4. Deploy `apps/web` `submitAndPollJob()` (tương thích cả **`200` VPS** và **`202` Hono** + Direct-to-R2 Presigned PUT) **TRƯỚC** khi bật KV Wave 4 để giữ khả năng rollback `< 10 giây`.
- **Thời lượng dự kiến:** 7–10 ngày *(2 track dev chạy song song; bắt buộc deploy P3-Track-A lên web prod trước khi bật KV Wave 4)*.
- **Phụ thuộc:** [phase-02-wave3-atomic-payment-webhooks-crons.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/phase-02-wave3-atomic-payment-webhooks-crons.md) PASS & ổn định.

---

## 1. Phân quyền Sở hữu File Độc quyền (2 Track Song Song, `< 200 LOC`/File Mới)

| Track | Vai trò | Danh sách file ĐỘC QUYỀN | Ràng buộc biên giới |
| :--- | :--- | :--- | :--- |
| **P3-Track-A** *(`packages/contracts` + `apps/web` `200`/`202` Poller & Presigned PUT)* | `Fullstack Dev (WriteBuddy)` | • **TẠO:** `packages/contracts/src/grading-job.ts` *(~95 LOC)*, `packages/contracts/src/upload-presign.ts` *(~65 LOC)*<br>• **SỬA:** `packages/contracts/src/index.ts`<br>• **TẠO:** `apps/web/src/app/grading-job-poller.ts` *(~130 LOC)*, `apps/web/src/app/r2-presigned-upload.ts` *(~95 LOC)*<br>• **TẠO:** `apps/web/test/grading-job-poller.test.ts` *(~155 LOC)*, `apps/web/test/r2-presigned-upload.test.ts` *(~125 LOC)*<br>• **SỬA:** `apps/web/src/app/api-client.ts` *(bọc `submitAndPollJob()` tại 4 điểm grading `:220`, `:255`, `:282`, `:668` + nhánh Presigned PUT)* | Chỉ chạm `packages/contracts/*` & `apps/web/*`. **Bắt buộc deploy `apps/web` TRƯỚC khi bật KV Wave 4.** |
| **P3-Track-B** *(Wave 4 Grading Workflows, Presign R2, `fflate`, Hash-Only, Queue)* | `Fullstack Dev (WriteBuddy)` | • **TẠO (Extraction & R2):** `apps/api-worker/src/extraction/r2-presigner.ts` *(~115 LOC)*, `docx-stream-extractor.ts` *(~145 LOC)*, `visual-hash-stream.ts` *(~120 LOC)*, `openai-file-bridge.ts` *(~150 LOC)*<br>• **TẠO (Routes):** `apps/api-worker/src/routes/uploads/presign.ts` *(~110 LOC)*, `apps/api-worker/src/routes/grading/{submit-routes,job-status}.ts` *(mỗi file `< 180 LOC`)*<br>• **TẠO (Workflows):** `apps/api-worker/src/workflows/{grading-workflow,grading-steps,grading-compensation}.ts` *(mỗi file `< 190 LOC`)*<br>• **TẠO (Queues):** `apps/api-worker/src/queues/{grading-completed-handler,grading-email-service}.ts` *(mỗi file `< 175 LOC`)*<br>• **TẠO (Tests):** `apps/api-worker/test/{docx-zip-bomb,visual-hash-stream,grading-workflow,grading-queue}.test.ts` *(mỗi file `< 190 LOC`)*<br>• **SỬA:** `apps/api-worker/src/index.ts`, `apps/api-worker/wrangler.toml` *(thêm `R2_BUCKET`, `GRADING_WORKFLOW`)*, `apps/api-worker/src/queues/events-consumer.ts` | Mọi file mới `< 200 LOC`. Cấm chạm `apps/web/*`, `packages/contracts/*`, `deploy/*`. |
| **QA & Review** | `Tester` & `Code Reviewer` | `plans/261219-0454-backend-api-hono-workers-rewrite/reports/qa-phase-03.md` & `review-phase-03.md` | **Read-only** với mã nguồn. |

---

## 2. Bước 3.1 — Direct-to-R2 Presigned PUT, Streaming `fflate.Unzip` & Hash-Only Task 1 (Binding Ruling #3)

### 2.1. Direct-to-R2 Presigned PUT (`Option 4B`) cho PDF & Ảnh (`POST /uploads/presign`)
- **Cấu hình R2 Bucket (Ops Pre-step):**
  - Thêm **R2 Lifecycle Rule**: tự động xóa toàn bộ object thuộc prefix `tmp/grading-uploads/` sau **24 giờ** (lưới an toàn chống file mồ côi).
  - Bật **R2 Bucket CORS**: cho phép `PUT` từ `https://writebuddy.io.vn`, `https://app.writebuddy.vn` (và `http://localhost:*` trên staging), `AllowedHeaders: ["Content-Type"]`, `MaxAgeSeconds: 3600`.
- **Endpoint `POST /uploads/presign` (`routes/uploads/presign.ts` + `extraction/r2-presigner.ts`, dùng `aws4fetch` ~5 KB):**
  - Xác thực Clerk JWT; validate `{ fileName, contentType, contentLength }` bằng Zod:
    - Chỉ chấp nhận `application/pdf`, `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`.
    - Chặn cứng `contentLength <= 10 * 1024 * 1024` (**10 MB**).
  - Sinh key an toàn `tmp/grading-uploads/${userId}/${crypto.randomUUID()}.${ext}` và ký Presigned PUT URL với **TTL 5 phút (`X-Amz-Expires=300`)**, khóa `Content-Length` & `Content-Type` trong chữ ký.
  - Trả `{ uploadUrl, r2Key, expiresAt }`.
- **Xác thực khi gọi `POST /grading/from-file` với `{ r2Key, ... }`:**
  - Bắt buộc xác minh `r2Key.startsWith(\`tmp/grading-uploads/${userId}/\`)` (chống IDOR đọc file user khác).
  - Kiểm tra `env.R2_BUCKET.head(r2Key)` tồn tại và `size <= 10 * 1024 * 1024` **trước** khi trừ quota.
  - Bên trong Workflow extraction step (`openai-file-bridge.ts`):
    - **PDF:** Stream `obj.body` từ `R2_BUCKET.get(r2Key)` thẳng lên OpenAI Files API (`POST /v1/files`, `purpose: 'user_data'`) → truyền `{ type: 'file', file: { file_id } }` → xóa OpenAI file & `R2_BUCKET.delete(r2Key)` trong `finally`.
    - **Ảnh:** Cấp short-lived signed R2 GET URL (TTL 5 phút qua `aws4fetch`, hoặc OpenAI Files API theo kết quả G0-6 ở Gate 0) → **tuyệt đối 0 Base64 trong RAM**.

### 2.2. Streaming `fflate.Unzip` Chống ZIP-Bomb cho `.docx` (`extraction/docx-stream-extractor.ts`, ~145 LOC)
- **Cấm tuyệt đối `fflate.unzipSync`** (không bao giờ nạp toàn bộ archive bung vào RAM).
- **Quy trình streaming bắt buộc:**
  1. Đọc stream từ `R2_BUCKET.get(r2Key)` (chỉ stream chunk 64 KB vào `fflate.Unzip`).
  2. Đăng ký `UnzipInflate`, đặt `unzipper.register(AsyncUnzipInflate)` / `UnzipInflate`.
  3. **Giới hạn số entries:** Đếm mọi entry đi qua `onfile`; nếu tổng số entries **`> 200`** → abort ngay (chống ZIP entry flood).
  4. **Lọc duy nhất `file.name === 'word/document.xml'`:** Mọi entry khác (`word/media/*`, v.v.) **không** gọi `file.start()` (0 giải nén ảnh nhúng).
  5. **Đếm byte thực sau giải nén ngay trong callback `file.ondata = (err, chunk, final)`** *(tuyệt đối KHÔNG tin `file.originalSize` trong ZIP header vì kẻ tấn công có thể giả mạo)*:
     - Cộng dồn `uncompressedBytes += chunk.byteLength`.
     - Nếu `uncompressedBytes > 2 * 1024 * 1024` (**2 MB**): hủy stream ngay lập tức (`reader.cancel()`) và ném `HTTPException(413, 'DOCX_UNCOMPRESSED_LIMIT_EXCEEDED')`.
  6. Decode UTF-8 streaming (`TextDecoder({ stream: true })`), chuyển `</w:p>` → `\n`, strip XML tags, decode XML entities (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`, numeric entities) và cắt về **`MAX_EXTRACTED_CONTENT_CHARS = 8000`** (khớp `file-extraction.service.ts:26`).

### 2.3. Nhánh Hash-Only Streaming cho Task 1 Visual Identity (`extraction/visual-hash-stream.ts`, ~120 LOC)
- Trong [question-visual-content-identity.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/question-visual-content-identity.ts), `resolveQuestionVisualContentIdentity` luôn buffer tới `5 MB` để dựng `dataUrl` base64 dù luồng `gradeEssay` (`grading.service.ts:61-66`) **chỉ cần `questionSourceHash`**.
- Tách thành **2 hàm rõ ràng** sử dụng Web Crypto & streaming:
  1. `resolveQuestionVisualHashOnly(imageUrl, policy)`: theo dõi redirect `<= 3`, kiểm tra allowlist host, `Content-Type: image/*`, `totalBytes <= 5 MB`, và chỉ tính SHA-256 hash trên các chunk (hoặc `crypto.subtle.digest` với `DigestStream` của Cloudflare Workers — **0 buffer ảnh, 0 base64**).
  2. `resolveQuestionVisualReference(imageUrl, policy)`: khi prompt thực sự cần gửi ảnh cho Vision model, truyền trực tiếp canonical HTTPS URL (hoặc signed R2 URL) thay vì biến 5 MB thành chuỗi Base64 6.7 MB.

---

## 3. Bước 3.2 — Cloudflare Workflows (`202` + `grading_jobs` + `maxRetries: 0` + `quotaReleased`) (Binding Ruling #4)

### 3.1. Nguyên tắc Payload Nhẹ & Nguyên tử Trước Khi Tạo Workflow
1. **Payload bước Workflow `< 1 MiB`:** Chỉ truyền `{ jobId, userId, type, r2Key?, submissionId?, reservedDateKey, quotaSlots }` — **cấm** nhét bài viết dài, ảnh, hay kết quả `grading_results` vào return value giữa các step (dữ liệu lớn lưu thẳng vào MongoDB / R2).
2. **Trình tự nguyên tử khi nhận `POST /grading`, `/grading/from-file`, `/grading/full-test`, `/grading/:submissionId/rewrite` (`routes/grading/submit-routes.ts`):**
   1. Validate body bằng Zod v4 (`@writebuddy/contracts`) và đọc header bắt buộc `Idempotency-Key` (nếu client cũ chưa gửi, sinh fallback deterministic hoặc yêu cầu từ FE mới).
   2. Upsert `grading_jobs` theo `{ userId, idempotencyKey }` với `$setOnInsert: { _id: jobId, status: 'queued', quotaReserved: false, quotaReleased: false, createdAt: now }` (unique index `{ userId: 1, idempotencyKey: 1 }`, TTL 7 ngày).
      - Nếu job đã tồn tại → trả thẳng **`202 Accepted`** `{ status: existing.status, jobId: existing._id, pollUrl, pollAfterMs: 2000 }` (**0 trừ thêm quota, 0 tạo thêm Workflow**).
   3. Nếu mới tạo: gọi `QuotaService.reserveSlots(userId, slotCount)` (`1` cho single/from-file/rewrite; `2` cho full-test).
      - Hết quota → update `grading_jobs` sang `status: 'rejected'` + trả `429` kèm `X-RateLimit-*`.
      - Thành công → ghi `quotaReserved: true, quotaSlots: slotCount, reservedDateKey: quota.dateKey` vào `grading_jobs` **TRƯỚC** khi tạo Workflow.
   4. Lưu input đề/bài vào `grading_jobs.input` (Atlas) rồi gọi **`env.GRADING_WORKFLOW.create({ id: jobId, params: { jobId, userId, type, r2Key, reservedDateKey, quotaSlots } })`**.
      - Nếu `create()` thất bại (lỗi hệ thống CF) → gọi ngay `releaseQuotaOnce(jobId)` rồi trả `503`.
   5. Trả **`202 Accepted`** kèm đủ 3 header `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.

### 3.2. Thiết kế `GradingWorkflow` (`workflows/grading-workflow.ts`, `grading-steps.ts`, `grading-compensation.ts`)
- **OpenAI SDK `maxRetries: 0` (chống bão `20×` gọi `gpt-6-luna`):**
  - Khởi tạo `new OpenAI({ apiKey, baseURL, maxRetries: 0 })` bên trong mọi Workflow step (triệt tiêu tích số `SDK 2× * app 2× * Workflow 5× = 20×`).
  - Cấu hình `step.do('grade-task', { retries: { limit: 2, delay: '5 seconds', backoff: 'exponential' }, timeout: '4 minutes' }, ...)` — chỉ retry khi lỗi transient (429/5xx/network); lỗi validation/4xx dùng `NonRetryableError`.
- **Upsert `essays` theo `jobId` (triệt tiêu doc mồ côi `overallBand: 0`):**
  - Không insert `essays` rỗng trước khi OpenAI trả kết quả. Sau khi OpenAI trả kết quả hợp lệ qua `@writebuddy/domain/grading` validators, **upsert nguyên tử** `essays` & `grading_results` theo khóa `jobId` (`{ jobId }`, `$setOnInsert` / `$set`) → nếu Workflow retry step lưu DB, không bao giờ tạo 2 bài trùng hay doc `overallBand: 0`.
- **Chế độ `full-test` (`status: 'partial'`):**
  - Chạy Task 1 (`step.do('grade-task-1', ...)`) và Task 2 (`step.do('grade-task-2', ...)`) thành 2 step độc lập; ghi `committedSlots` tăng dần (`1` rồi `2`). Nếu Task 2 fail hoàn toàn sau khi Task 1 xong → lưu `status: 'partial'` và chỉ hoàn trả `quotaSlots - committedSlots = 1` slot!
- **Bù trừ Quota Idempotent với cờ `quotaReleased` (`workflows/grading-compensation.ts`):**
  - Khi job fail (`committedSlots < quotaSlots`): chạy nguyên tử `grading_jobs.findOneAndUpdate({ _id: jobId, quotaReserved: true, quotaReleased: { $ne: true } }, { $set: { quotaReleased: true, releasedAt: now } })`.
  - Chỉ khi lệnh trên khớp (trả về doc), mới gọi **`QuotaService.releaseSlots(userId, quotaSlots - committedSlots, reservedDateKey)`** (truyền đúng `reservedDateKey` để không trừ nhầm ngày sau nửa đêm UTC).
- **Phát event sau chấm bài:** Đẩy `{ type: 'grading.completed', userId, sendKey, deepLinkSubmissionId, mode, overallBand, breakdown }` vào **`env.EVENTS_QUEUE`** (và xóa `tmp/grading-uploads/*` trên R2 trong `step.do('cleanup-r2', ...)`).

---

## 4. Bước 3.3 — Queue `grading.completed` (`TrackingStats` Batch Dedupe & `autoSendAfterGrade`)

1. **`TrackingStats` (`queues/grading-completed-handler.ts`, ~120 LOC):**
   - Bỏ hoàn toàn `recomputeInFlight` Map & `pendingRecompute` Set (vô nghĩa trên isolate stateless).
   - Trong `queue(batch, env)`: gom toàn bộ message `grading.completed`, **dedupe theo `userId` bằng `new Set(msgs.map(m => m.body.userId))`** — nếu 1 user xong 2 bài trong cùng batch, chỉ chạy `recompute(userId)` (bằng bounded aggregation của Phase 01) **đúng 1 lần**.
2. **`autoSendAfterGrade` (`queues/grading-email-service.ts`, ~165 LOC):**
   - Sửa cả 2 bug của [grading-email.service.ts#L104-L115,#L133-L136](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/grading-email.service.ts#L104-L136):
     - Truyền **Resend `Idempotency-Key: grading-report-${input.sendKey}`** → dù crash sau khi gọi Resend và `pending` hết hạn 10 phút, retry cũng **không bao giờ gửi trùng email**.
     - **Rethrow lỗi transient** (HTTP `429`/`5xx`/network) thay vì nuốt bằng `catch` → Queue retry có backoff và đưa vào **`EVENTS_DLQ`** khi quá 5 lần.
   - Dùng typed `{ ok: false, duplicateKey: true }` từ `MongoPoolDO` cho `reserveSendSlot` & `reserveDailySlot`.

---

## 5. Bước 3.4 — P3-Track-A: Deploy `apps/web` (`200`/`202` + Presigned PUT) TRƯỚC KV Wave 4

1. **`packages/contracts`:** Thêm `gradingJobAcceptedSchema`, `gradingJobStatusSchema`, `uploadPresignRequestSchema`, `uploadPresignResponseSchema`.
2. **`apps/web/src/app/grading-job-poller.ts` (~130 LOC):**
   - Sinh `Idempotency-Key: crypto.randomUUID()` cho mỗi lượt submit (giữ nguyên key nếu client tự retry khi rớt mạng).
   - Xử lý **cả 2 mã trạng thái**:
     - **HTTP `200 OK` (VPS NestJS):** Trả ngay payload kết quả (100% tương thích ngược trước khi cắt KV và khi rollback `< 10s` về VPS).
     - **HTTP `202 Accepted` (Hono Workflows):** Poll `GET /grading/jobs/:jobId` mỗi `2000 ms` (backoff dần lên `5000 ms`, dừng khi `completed`/`partial`/`failed`), hiển thị progress step thực tế và lưu `jobId` vào `sessionStorage` để khôi phục nếu user F5 trình duyệt.
3. **`apps/web/src/app/r2-presigned-upload.ts` (~95 LOC):**
   - Gọi `POST /uploads/presign`:
     - Nếu endpoint trả **`200`** (khi Wave 4 đã cắt sang Hono): `PUT` thẳng file lên R2 `uploadUrl` → gửi `{ r2Key, ... }` vào `POST /grading/from-file`.
     - Nếu endpoint trả **`404`** (khi chưa cắt Wave 4 hoặc vừa rollback về VPS): tự động fallback gửi `multipart/form-data` lên VPS `POST /grading/from-file`!
   - **Lợi ích vàng:** Bảo toàn đường **rollback `< 10 giây`** về VPS mà không cần redeploy `apps/web`.
4. **Trình tự cắt Wave 4:**
   - Merge & deploy `apps/web` lên production **TRƯỚC**, xác nhận flow grading trên VPS (`200` + multipart fallback) xanh 100%.
   - Deploy `apps/api-worker` Wave 4 lên Staging → chạy full test suite + Gate 1 RAM soak + Gate 3 idempotency tests.
   - Cập nhật KV `ROUTE_MIGRATION_MAP` chuyển `/uploads/presign`, `/grading`, `/grading/from-file`, `/grading/full-test`, `/grading/:submissionId/rewrite`, `/grading/jobs/:jobId` → `hono`.
   - Verify 4 luồng grading + Presigned PUT 10 MB + `fflate` DOCX + `EVENTS_QUEUE` auto-email + diễn tập **KV rollback `< 10 giây`** về VPS.

---

## 6. Failure Modes & Edge Cases Phase 03

| Failure Mode | Tác động | Cách phòng ngừa & Xử lý |
| :--- | :--- | :--- |
| User tải lên ZIP-bomb DOCX (50 KB nén bung 100 MB XML) | OOM 128 MB isolate | `fflate.Unzip` streaming lọc `word/document.xml`, đếm byte thực trong callback, abort ngay khi **`> 2 MB`** (`docx-zip-bomb.test.ts`). |
| User F5 hoặc mất mạng ngay khi bấm Submit | Tạo 2 Workflow, trừ 2 lần quota | `Idempotency-Key` + unique `{ userId, idempotencyKey }` trên `grading_jobs` + `GRADING_WORKFLOW.create({ id: jobId })`. |
| Job fail sau 00:00 UTC khi quota được reserve lúc 23:59 UTC | Trừ nhầm quota ngày mới | Truyền `reservedDateKey` vào Workflow + guard nguyên tử `quotaReleased: { $ne: true }`. |
| User bỏ giữa chừng sau khi `PUT` file lên R2 | Rác lưu trữ R2 | R2 Lifecycle Rule tự xóa `tmp/grading-uploads/*` sau 24 giờ. |
| **Rollback Wave 4 (`< 10s`)** | Lỗi Workflow / OpenAI bridge | Xóa rule `/uploads/presign` & `/grading*` khỏi KV. Job đã vào Workflow chạy nốt lưu Atlas; request mới tự fallback `200`/multipart về VPS. |

---

## 7. Tiêu chí Hoàn thành Phase 03 (Exit Checklist)

- [ ] `apps/web` (`submitAndPollJob` `200`/`202` + `r2-presigned-upload` fallback) đã deploy live **TRƯỚC** khi bật KV Wave 4.
- [ ] `docx-zip-bomb.test.ts` PASS (ZIP-bomb 100 MB bị abort `<= 2 MB`, 0 OOM); `visual-hash-stream.test.ts` PASS (hash-only không dựng base64).
- [ ] `grading-workflow.test.ts` & `grading-queue.test.ts` PASS trên `@cloudflare/vitest-plugin`: OpenAI `maxRetries: 0`, upsert `essays` theo `jobId` (0 doc `overallBand: 0`), `quotaReleased` chạy tối đa 1 lần, batch dedupe `userId`, Resend `Idempotency-Key` + DLQ.
- [ ] Staging RAM soak (10 DOCX + 5 PDF/Ảnh 10 MB Presigned PUT + 2 `full-test`): **`0` OOM** (**Gate 1** & **Gate 3**).
- [ ] KV Wave 4 live + diễn tập **rollback `< 10 giây`** thành công (**Gate 4**).
