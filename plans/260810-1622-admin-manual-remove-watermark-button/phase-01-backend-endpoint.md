---
title: "Phase 1: Backend endpoint + service (admin manual dewatermark)"
status: todo
priority: P2
effort: 1.5h
dependencies: []
---

# Phase 1: Backend endpoint + service

## Overview

Thêm endpoint admin `POST /admin/questions/:id/remove-watermark` chạy đồng bộ pipeline dewatermark (download → magick → R2 upload) và cập nhật doc.

## Requirements

- Endpoint mới, guard đã có ở class-level trong controller → **không** thêm `@UseGuards` per-handler.
- Service method compose 3 primitives từ `image-watermark-pipeline.ts` (không gọi `processYoupassImage` để né HEAD short-circuit và bắt-buộc-YouPass).
- **R2 key routing** (thứ tự ưu tiên):
  1. Nếu `doc.imageUrl` bắt đầu bằng `R2_PUBLIC_URL` → **reuse key hiện có** = imageUrl.replace(`R2_PUBLIC_URL + '/'`, ''). Giữ URL bất biến.
  2. Parse `sourceUrl` bằng `parseYoupassAssetId` → key `writing-questions/{assetId}.png`.
  3. Fallback → key `writing-questions/manual/{questionId}.png`.
- Force overwrite luôn (không gọi `headR2`).
- Nguồn download: `doc.sourceImageUrl ?? doc.imageUrl` (throw nếu cả hai empty).
- Validate SSRF-lite: `sourceUrl.startsWith('http://') || 'https://'` — else BadRequest.
- Atomic: chỉ `updateOne` sau khi upload R2 success. Any failure → không đổi DB, throw `InternalServerErrorException` với message tiếng Việt.
- Response: **trả `toResponse(doc)` trần** (mirror PATCH `/admin/questions/:id`), KHÔNG wrap `{ question }`.
- **KHÔNG recompute `contentHash`** trong endpoint này — không đụng field `sourceImageUrl` / `imageUrl` value (khi reuse R2 key thì `imageUrl` value identical trước/sau).
- **Self-heal `sourceImageUrl`**: nếu doc chưa có sourceImageUrl VÀ `imageUrl` hiện tại chưa phải R2 URL → set `sourceImageUrl = old imageUrl` trong cùng `$set` với `imageUrl` mới. Đúng cho cả YouPass gốc và non-YouPass gốc — giữ nguồn cho lần bấm sau.
- **Log**: cả success (duration_ms, key, questionId) và failure (error stack, questionId).

## Architecture

```
POST /admin/questions/:id/remove-watermark  (guard class-level)
  ↓
AdminWritingQuestionsController.removeWatermark(id)
  ↓
AdminWritingQuestionsService.removeWatermark(id)
  ├─ findOne(id) → doc (404 nếu không có)
  ├─ sourceUrl = doc.sourceImageUrl?.trim() || doc.imageUrl?.trim()  (400 nếu empty)
  ├─ validate: sourceUrl.startsWith('http://' | 'https://')  (400 nếu không)
  ├─ r2Key resolution (thứ tự):
  │     1) doc.imageUrl bắt đầu R2_PUBLIC_URL → stripKeyFromUrl(doc.imageUrl)
  │     2) parseYoupassAssetId(sourceUrl) → `writing-questions/{assetId}.png`
  │     3) fallback → `writing-questions/manual/{id}.png`
  ├─ shouldSelfHealSource = !doc.sourceImageUrl && !isR2Url(doc.imageUrl)
  ├─ t0 = Date.now()
  ├─ buffer = pipeline.downloadImage(sourceUrl, retries=1)   ← có thể throw
  ├─ cleaned = pipeline.removeWatermark(buffer)              ← có thể throw
  ├─ newUrl = pipeline.uploadR2(r2Key, cleaned)              ← có thể throw
  ├─ setFields = { imageUrl: newUrl, updatedAt: now }
  ├─ if (shouldSelfHealSource) setFields.sourceImageUrl = doc.imageUrl
  ├─ updateOne({ _id }, { $set: setFields })
  ├─ log.info(`[admin-remove-watermark] ok id=${id} key=${r2Key} ms=${Date.now()-t0}`)
  └─ return toResponse(await findOne(id))
```

Pipeline provider: inject `ImagePipeline` token qua Nest DI. Nếu module admin chưa có provider — chuyển provider từ crawler module lên `ImagePipelineModule` (shared) và import ở cả 2 module. Nếu crawler đã export → import trực tiếp.

## Related Code Files

- Modify: `apps/api/src/admin/admin-writing-questions.controller.ts` — thêm `@Post(':id/remove-watermark') removeWatermark(@Param('id')` handler.
- Modify: `apps/api/src/admin/admin-writing-questions.service.ts` — thêm `removeWatermark(id: string): Promise<AdminQuestionDto>`.
- Modify: `apps/api/src/admin/admin-writing-questions.module.ts` — inject `ImagePipeline` (import shared module hoặc providers).
- Read/Modify (nếu cần chuyển provider ra shared): `apps/api/src/writing-question-crawler/*.module.ts` + tạo `apps/api/src/image-pipeline/image-pipeline.module.ts` (chỉ nếu chưa share được).
- Read (reuse): `apps/api/src/writing-question-crawler/image-watermark-pipeline.ts` — dùng `downloadImage`, `removeWatermark`, `uploadR2`.
- Read (reuse): `apps/api/src/writing-question-crawler/parse-youpass-asset-id.ts` — để routing key.
- Contracts (nếu convention có): `packages/contracts/src/admin-writing-questions.ts` — thêm response schema (nếu shared với web) hoặc reuse `adminQuestionSchema` hiện có.

## Implementation Steps

1. **Verify pipeline provider sharing**: đọc `admin-writing-questions.module.ts` và crawler module. Nếu `ImagePipeline` provider chưa được export → tạo module chung `ImagePipelineModule` (providers: `ImagePipeline` factory dựa trên `resolveImagePipelineConfig(ConfigService.get.bind(ConfigService))` + `createImagePipeline`; exports: `ImagePipeline`) và import từ 2 nơi. Nếu đã có → import trực tiếp.
2. **Service method** `removeWatermark(id)`:
   - Load doc; nếu không có → throw `NotFoundException`.
   - `sourceUrl = doc.sourceImageUrl?.trim() || doc.imageUrl?.trim()`; nếu falsy → throw `BadRequestException('Câu hỏi không có ảnh để xử lý')`.
   - Validate `sourceUrl.startsWith('http://')` hoặc `'https://'`; else → `BadRequestException('URL ảnh không hợp lệ')`.
   - Xác định `r2Key` theo thứ tự ưu tiên:
     - Nếu `doc.imageUrl.startsWith(R2_PUBLIC_URL + '/')` → `key = doc.imageUrl.slice(R2_PUBLIC_URL.length + 1)`.
     - Else, `assetId = parseYoupassAssetId(sourceUrl)` → nếu có → `key = writing-questions/{assetId}.png`.
     - Else → `key = writing-questions/manual/{id}.png`.
   - `shouldSelfHealSource = !doc.sourceImageUrl && !doc.imageUrl.startsWith(R2_PUBLIC_URL + '/')`.
   - Try/catch bao download+magick+upload:
     - `t0 = Date.now()`.
     - `buffer = await pipeline.downloadImage(sourceUrl, 1)`.
     - `cleaned = await pipeline.removeWatermark(buffer)`.
     - `newUrl = await pipeline.uploadR2(r2Key, cleaned)`.
   - Catch: log `[admin-remove-watermark] fail id=${id} key=${r2Key}: ${err.message}` với stack, rethrow `InternalServerErrorException('Xử lý ảnh thất bại: ' + err.message)`.
   - Build `$set = { imageUrl: newUrl, updatedAt: new Date() }`; nếu `shouldSelfHealSource` → `$set.sourceImageUrl = doc.imageUrl`.
   - `updateOne({ _id }, { $set })`.
   - Log success: `[admin-remove-watermark] ok id=${id} key=${r2Key} ms=${Date.now() - t0}`.
   - **KHÔNG** gọi lại logic re-compute contentHash — endpoint này bảo toàn `sourceImageUrl` (self-heal chỉ set khi thiếu) và `imageUrl` value (identical khi reuse R2 key).
   - Return `toResponse(await findOne(id))` — trần, không wrap.
3. **Controller handler**:
   - `@Post(':id/remove-watermark')` — KHÔNG cần `@UseGuards` per-handler vì controller đã có class-level `AuthGuard + AdminGuard`.
   - `async removeWatermark(@Param('id') id: string) { return this.service.removeWatermark(id); }` (không body, `@HttpCode(200)` nếu convention dự án đòi).
   - Verify route prefix khớp với PATCH hiện có (controller-level `@Controller('admin/questions')`).
4. **Contract**: response chung với `AdminQuestionDto` hiện có — không cần schema mới. Nếu contract shared package có `adminQuestionResponseSchema` — reuse; nếu không — trả plain Nest DTO.
5. **Env guard**: khi khởi tạo `ImagePipeline` provider ở prod, phải throw sớm nếu thiếu env — reuse `resolveImagePipelineConfig`. Ở dev thiếu env → provider factory throw khi endpoint chạm, giữ API bootable (mirror crawler pattern trong plan `260810-0850`).

## Success Criteria

- [x] `curl -X POST /admin/questions/{id-with-r2-imageurl}/remove-watermark` → 200 + `imageUrl` **identical** (reuse key); `updatedAt` mới. *(verified via unit test `admin-writing-questions.remove-watermark.test.ts`, not a live curl call)*
- [x] Call trên doc YouPass chưa migrate (imageUrl=cms.youpass.vn/...) → 200 + `imageUrl = {R2_PUBLIC_URL}/writing-questions/{assetId}.png`; `sourceImageUrl = cms.youpass.vn/...` được self-heal. *(unit test)*
- [x] Call trên doc non-YouPass chưa migrate → 200 + `imageUrl = {R2_PUBLIC_URL}/writing-questions/manual/{id}.png`; `sourceImageUrl = <old imageUrl>` self-heal. *(unit test)*
- [x] Call trên doc không tồn tại → 404. *(unit test)*
- [x] Call trên doc có `imageUrl=''` và `sourceImageUrl=''` → 400. *(unit test)*
- [x] Call trên doc có URL không phải http(s) → 400. *(unit test)*
- [x] Guard class-level cover: không auth / không admin → 401/403. *(verified at guard-metadata level via `admin-writing-questions.controller.guard-wiring.test.ts`, which already includes `removeWatermark`; not a live 401/403 HTTP call)*
- [x] Simulate download / magick / R2 upload fail (mock throw) → 500, doc không đổi. *(unit test, 3 failure paths)*
- [x] `contentHash` không thay đổi giữa trước/sau khi bấm với bất kỳ doc nào đã migrate (imageUrl và sourceImageUrl không bị đổi value). *(unit test asserts `$set` never contains `contentHash`)*
- [x] Log success có duration_ms + key + questionId; log failure có stack. *(observed in test stdout: `[admin-remove-watermark] ok id=... key=... ms=...` / `fail id=... key=...: <message>` with stack arg)*
- [ ] Không leak temp file (verify `/tmp` không tăng file sau 10 call — magick pipeline đã có finally rm). *(manual verification, không chạy)*

## Risk Assessment

- **Provider sharing refactor** có thể lan ra crawler module. Nếu risk cao → giữ provider inline trong admin module (duplicate `createImagePipeline` factory) trước, refactor sau. Signal: nếu crawler module chỉ export service (không export pipeline) → giữ inline. Response: adjust — tạo `ImagePipelineModule` shared trong phase riêng nếu cần.
- **`contentHash` behavior**: nếu logic hash phụ thuộc thứ tự / undefined vs missing — có thể re-compute khi không cần. Signal: unit test `contentHash` trước/sau. Response: adjust — tách logic re-compute thành pure function và test riêng.
- **Route conflict**: `POST /:id/remove-watermark` có thể va với existing routes. Signal: kiểm tra controller có `@Post()` nào bắt `:id/*` khác không. Response: đổi thành `POST /admin/questions/:id/actions/remove-watermark` nếu conflict.
