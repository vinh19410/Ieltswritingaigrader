---
title: "Admin question image: replace URL field with copy button + upload"
description: "Popup 'Sửa câu hỏi' bỏ field text Image URL, thay bằng button Copy Image URL + upload file mới trực tiếp lên R2"
status: pending
priority: P2
effort: 4h
tags: [admin, r2, upload, ux, dialog]
created: 2026-08-10
---

# Admin question image: replace URL field with copy button + upload

## Kongming Advisory (2026-08-10) — MUST APPLY IN COOK

Verdict: GO_CONDITIONAL. Áp dụng 4 nhóm chỉnh sửa:

1. **sourceImageUrl revert hazard (P1)**. Sau khi admin upload ảnh manual, `doc.sourceImageUrl` cũ (YouPass) vẫn còn. Bấm "Xóa watermark & upload lại R2" (endpoint đã ship) sẽ tải lại ảnh YouPass CŨ + ghi đè lên ảnh admin vừa upload — silent data loss.
   - Fix: mở rộng `adminWritingQuestionUpdateSchema` để chấp nhận `sourceImageUrl: z.string().url().nullable().optional()` (tương tự `imageUrl`); admin update() đã support `null → $unset`.
   - FE: track `didManualUpload` state trong dialog; khi Save gửi kèm `sourceImageUrl: null` để clear anchor cũ.
   - Không đụng `HASH_INPUT_FIELDS` (hiện chưa chứa sourceImageUrl — giữ nguyên; đây là pre-existing quirk, không fix trong plan này).
2. **R2 key hardening branch 1 (reuse-key)**. Sau strip prefix từ `existingImageUrl`:
   - Reject key rỗng, chứa `?` hoặc `#` (chống dính cache-bust `?v=` hoặc fragment).
   - Reject key không bắt đầu bằng `writing-questions/` (chống overwrite object tùy ý ngoài prefix — dù bucket hiện chỉ dùng cho writing-questions, hardening là an toàn nếu tương lai share bucket).
   - Nếu fail sanitize → fallback sang branch 2 (`manual/{id}.{ext}`) hoặc branch 3, KHÔNG throw (admin không phải là người tấn công, nhưng key xấu do dữ liệu cũ có thể có).
3. **R2 key hardening branch 2 (questionId)**. Nếu `questionId` có mặt nhưng KHÔNG hợp lệ ObjectId → trả 400 (`BadRequestException('questionId không hợp lệ')`), KHÔNG silent fall-through xuống tmp-uuid (che bug FE).
4. **AC wording fixes**:
   - Sửa dòng "chỉ đổi khi admin bấm Lưu" cho branch reuse-key: **R2 object bị ghi đè NGAY khi upload thành công** (không đợi Save). Student-facing sẽ thấy ảnh mới sau CDN TTL. Chỉ DB record `imageUrl` là chờ Save (giá trị không đổi ở branch này nên bản chất Save không cần).
   - Thống nhất message size: dùng **`File phải nhỏ hơn 10MB`** (tiếng Việt) khắp plan + implementation.
   - Test không kỳ vọng server trả Vietnamese message cho oversize — multer limit reject trước với message multer mặc định; client-side validation mới là nơi hiển thị message tiếng Việt.

Ghi chú không blocking:
- Route flat `upload-image` giữ nguyên (create mode không có id; controller không có `@Post(':id')` swallow).
- Multer memory storage default OK — `grading.controller.ts` đã dùng y hệt.
- MIME sniffing bypass admin surface acceptable (không cần `file-type` npm).
- `authFetch` không force Content-Type → FormData multipart hoạt động.

## Context

- Popup admin: [admin-question-form-dialog.tsx](apps/web/src/app/components/admin-question-form-dialog.tsx) render field text `Image URL` (line 258-266) qua [admin-question-form-fields.tsx](apps/web/src/app/components/admin-question-form-fields.tsx) `QuestionInputField` + `QuestionImagePreview`.
- Consumer: [admin-questions-list.tsx](apps/web/src/app/components/admin-questions-list.tsx) mở dialog cho cả create + edit mode.
- Backend admin: [admin-writing-questions.controller.ts](apps/api/src/admin/admin-writing-questions.controller.ts) `AuthGuard + AdminGuard` class-level; service [admin-writing-questions.service.ts](apps/api/src/admin/admin-writing-questions.service.ts) partial `$set`/`$unset`, auto recompute `contentHash` khi hash-input fields đổi.
- R2 pipeline reuse: [image-watermark-pipeline.ts](apps/api/src/writing-question-crawler/image-watermark-pipeline.ts) đã export `uploadR2(key, buffer, contentType?)`, `createImagePipeline`, `resolveImagePipelineConfig`. Endpoint `POST /admin/questions/:id/remove-watermark` (đã ship #159/#160) dùng cùng pipeline → reuse toàn bộ nhân R2.
- Multipart precedent: [grading.controller.ts:148](apps/api/src/grading/grading.controller.ts) dùng `@UseInterceptors(FileInterceptor('file', { limits: FILE_UPLOAD_LIMITS }))` với `MAX_UPLOAD_SIZE_BYTES = 10MB`. Áp dụng lại y hệt.
- FE api-client hiện có: [api-client.ts:821](apps/web/src/app/api-client.ts) `removeAdminQuestionWatermark` — pattern authFetch trả `AdminWritingQuestionResponse` trần (không wrap).
- **User pain**: admin muốn dán URL riêng ít dùng, nhưng khi crawler bắt sai/ảnh mờ/watermark không sạch (đã có remove-watermark button rồi) HOẶC ảnh gốc bị site đổi, admin cần replace bằng ảnh khác (chụp lại, tự crop, upload từ máy). Field text `Image URL` hiện tại chỉ hỗ trợ URL public — admin không có host cá nhân → phải mở tab R2 dashboard tự upload. Popup chỉ cần cho phép upload trực tiếp.

## Desired Outcome

- Trong popup `Thêm câu hỏi` + `Sửa câu hỏi`:
  - **Bỏ field text `Image URL`** hoàn toàn khỏi form (không còn `<Input>` nhập URL thủ công).
  - Có **button `Copy Image URL`** (icon `Copy` từ lucide-react + toast `Đã copy URL`) ngay dưới preview, disabled khi chưa có URL.
  - Có **button `Tải ảnh khác lên`** kèm hidden `<input type="file" accept="image/png,image/jpeg,image/webp">`. Click → chọn file → auto upload lên R2 → set `form.imageUrl` với URL trả về → preview refresh (cache-bust `?v=Date.now()` nếu URL không đổi).
- **Backend endpoint mới**: `POST /admin/questions/upload-image` (multipart `file`, optional form field `existingImageUrl`, optional form field `questionId`), guard `AuthGuard + AdminGuard` (class-level).
  - Limit: 10MB, MIME `image/png|image/jpeg|image/webp`. Reject ngoài whitelist.
  - Không convert format — upload raw buffer với ContentType đúng từ `file.mimetype`.
  - R2 key selection theo thứ tự:
    1. Nếu `existingImageUrl` bắt đầu bằng `R2_PUBLIC_URL` → strip prefix → **reuse key hiện có**, giữ nguyên extension trong key (không đổi `.png` → `.jpg`, dù mime khác). Force overwrite.
    2. Có `questionId` (edit mode, ảnh gốc không phải R2) → key `writing-questions/manual/{questionId}.{ext}` với `ext` từ mime.
    3. Không có id (create mode) → key `writing-questions/manual/tmp-{uuidv4}.{ext}`.
  - Response trần: `{ imageUrl: string }` (URL R2 public). **KHÔNG** touch DB — client tự set `form.imageUrl` và submit form (create/update) như bình thường. Update flow hiện tại đã auto recompute `contentHash` khi imageUrl đổi.
- **FE behavior**:
  - Sau upload success: form dirty (isDirty=true), preview hiển thị ảnh mới, toast `Đã tải ảnh lên`. Admin bấm `Lưu thay đổi` / `Tạo câu hỏi` như bình thường để persist DB.
  - Nếu admin bấm Hủy sau khi upload nhưng chưa save → ảnh vẫn ở R2 (orphan). Chấp nhận (rare edge case, không hurt user).
  - Upload thất bại → toast lỗi từ server message, form không đổi.

## Constraints

- Reuse `AuthGuard + AdminGuard` class-level của `AdminWritingQuestionsController`. Endpoint mới phải nằm trong controller này để tự inherit guards + route prefix.
- Reuse `createImagePipeline` — không tạo S3 client riêng. Config qua `resolveImagePipelineConfig(process.env)` như service hiện tại.
- Không đụng `contentHash` logic — dùng lại `update()` hiện có (recompute tự động khi imageUrl thay đổi qua PATCH).
- Không tạo module/service mới nếu không cần — thêm 1 method `uploadImage()` vào `AdminWritingQuestionsService`.
- FE: tuân đúng shadcn button + hidden input pattern (không add package upload widget riêng).
- Không bump `NestJS` platform-express hay multer version.

## Non-Goals

- KHÔNG image resize/crop client-side (admin tự chuẩn bị).
- KHÔNG watermark check trên ảnh admin upload (endpoint remove-watermark riêng đã có).
- KHÔNG cleanup R2 orphans khi admin cancel form.
- KHÔNG CDN cache purge — cache-bust `?v=` chỉ áp dụng cho preview trong popup; student-facing sẽ thấy bản mới sau TTL edge cache.
- KHÔNG image gallery / picker từ ảnh đã upload trước đó.
- KHÔNG multiple images per question — vẫn giữ 1 `imageUrl` field trên schema.
- KHÔNG bọc endpoint trong write throttle riêng — admin surface thấp traffic.
- KHÔNG audit log riêng (đã có `updatedAt` + Mongo change history).
- KHÔNG hỗ trợ drag & drop trong phase này (chỉ click-to-upload); có thể thêm sau nếu admin request.

## Acceptance Criteria

- [ ] Popup edit + create: KHÔNG còn `<Input>` text label `Image URL`.
- [ ] Có button copy URL (icon `Copy`, disabled khi không có URL, aria-label `Copy Image URL`); click → clipboard chứa URL hiện tại → toast `Đã copy URL`.
- [ ] Có button `Tải ảnh khác lên`; click → hiện file picker; chọn file ≤10MB PNG/JPEG/WEBP → upload thành công → preview đổi ảnh + toast `Đã tải ảnh lên`.
- [ ] File > 10MB → client-side reject với toast `File phải nhỏ hơn 10MB`, KHÔNG gọi endpoint. (Server multer limit là backup — không cần assert message tiếng Việt từ server ở test.)
- [ ] File MIME ngoài whitelist (VD `image/gif`, `application/pdf`) → toast lỗi `Định dạng file không hỗ trợ`, form không đổi.
- [ ] Endpoint `POST /admin/questions/upload-image` yêu cầu auth admin (401/403 nếu không auth).
- [ ] Trong edit mode với ảnh R2 hiện có: upload → R2 object bị **ghi đè ngay** (student-facing sẽ thấy sau CDN TTL), `imageUrl` string không đổi → DB record `imageUrl` không cần thay đổi khi Save (giá trị identical).
- [ ] Trong edit mode với ảnh không phải R2 (YouPass hoặc empty): upload → key mới `writing-questions/manual/{questionId}.{ext}`, `form.imageUrl` cập nhật; khi Save → PATCH gửi `imageUrl` mới + `sourceImageUrl: null` (clear anchor cũ tránh revert).
- [ ] Sau bất kỳ upload thành công nào ở edit mode, dialog track cờ `didManualUpload = true`; khi Save gửi kèm `sourceImageUrl: null` bất kể URL có đổi hay không. (Ngăn "Xóa watermark & upload lại R2" bấm sau đó revert ảnh admin.)
- [ ] Trong create mode: upload → key mới `writing-questions/manual/tmp-{uuid}.{ext}`, `form.imageUrl` cập nhật, admin bấm `Tạo câu hỏi` → question mới có imageUrl trỏ đến file đã upload.
- [ ] **R2 key sanitization (reuse-key branch)**: existingImageUrl kèm `?v=`/fragment/prefix ngoài `writing-questions/` → fallback sang branch 2 hoặc 3, KHÔNG overwrite object ngoài prefix.
- [ ] **Invalid questionId**: `questionId` có mặt nhưng không phải ObjectId hợp lệ → trả 400 `questionId không hợp lệ`, KHÔNG fall-through tmp-uuid.
- [ ] `adminWritingQuestionUpdateSchema` chấp nhận `sourceImageUrl: nullable().optional()`; PATCH với `sourceImageUrl: null` → `$unset` field trên doc.
- [ ] Unit test service happy path (3 branches key) + 3 failure paths (bad mime, R2 upload fail, invalid questionId) + 3 sanitization cases (empty key, `?` in key, non-writing-questions prefix).
- [ ] Frontend test: copy button click → clipboard.writeText được gọi + toast success; upload button click → mock endpoint trả URL → form.imageUrl update; MIME reject → toast lỗi không gọi endpoint; sau upload → khi submit form → PATCH body chứa `sourceImageUrl: null`.
- [ ] Preview cache-bust: sau upload success, ảnh preview refetch (append `?v={ts}` khi URL không đổi).
- [ ] Existing endpoint `POST /admin/questions/:id/remove-watermark` vẫn hoạt động không regress (test hiện có pass).

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Backend upload endpoint](./phase-01-backend-upload-image-endpoint.md) | Pending |
| 2 | [Frontend copy button and upload UI](./phase-02-frontend-copy-button-and-upload-ui.md) | Pending |
| 3 | [Tests and verification](./phase-03-tests-and-verification.md) | Pending |

## Success Criteria

- [ ] Toàn bộ acceptance criteria pass trên local (admin dashboard qua http://localhost:9000 → Questions → Sửa 1 câu hỏi có ảnh YouPass/R2).
- [ ] `pnpm --filter @writebuddy/api test`, `pnpm --filter @writebuddy/web test` xanh cho toàn bộ suite (không chỉ file mới).
- [ ] `pnpm run typecheck` + `pnpm run lint` xanh.
- [ ] Kongming advisory review đã áp dụng các điều chỉnh (nếu có) trước khi ship.

## Open Questions

- Có cần cleanup orphan R2 objects (upload xong nhưng cancel form) không? Hiện tại chấp nhận. Nếu tương lai admin dùng nhiều → cân nhắc TTL lifecycle rule trong R2 bucket.
- Có cần rename tmp-{uuid} thành {questionId} sau khi create mode submit thành công không? Hiện tại chấp nhận key `tmp-*` cố định — URL vẫn hoạt động, chỉ khác naming. Nếu muốn nice → phase-2 add rename step trong `create()` service.

<!-- slug: admin-question-image-upload-replace-url-field -->

## Validation Log

### Verification Results (vibe --ship --advice, 2026-08-10)
- Claims checked: 12
- Verified: 12 | Failed: 0 | Unverified: 0
- Tier: Standard
- Failures: none
- Evidence: controller guards class-level; removeWatermark + uploadR2 + FileInterceptor patterns present; update() null→$unset; plan AC locked by issue #161 + Kongming advisory.

### User decisions (from issue #161 + Kongming GO_CONDITIONAL)
- Apply sourceImageUrl clear after manual upload
- R2 key sanitize + invalid questionId 400
- Orphan R2 + tmp-* keys accepted as non-goals

### Whole-Plan Consistency Sweep
- No unresolved contradictions across plan.md + 3 phases.

## Red Team Review

| Finding | Severity | Disposition | Rationale |
|---------|----------|-------------|-----------|
| Multipart without MIME magic | Medium | Reject | Admin-only surface; plan + Kongming accept mimetype gate |
| Orphan R2 on cancel | Low | Reject | Explicit non-goal; TTL later if needed |
| Route swallow by :id | High | Reject | Flat upload-image + no Post(:id) swallow; verified controller |

### Whole-Plan Consistency Sweep
- Zero unresolved contradictions after adjudication.
