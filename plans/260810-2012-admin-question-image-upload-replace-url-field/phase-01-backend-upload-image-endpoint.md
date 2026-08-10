---
phase: 1
title: "Backend upload image endpoint"
status: pending
priority: P1
effort: "1.5h"
dependencies: []
---

# Phase 1: Backend upload image endpoint

## Overview

Thêm endpoint `POST /admin/questions/upload-image` nhận multipart file, upload thẳng lên R2 bằng pipeline hiện có, trả về public URL. Không đụng DB — client tự dùng URL đó set vào form và submit qua flow create/update sẵn có.

## Requirements

- **Functional**:
  - Multipart field `file` bắt buộc; optional text field `existingImageUrl`, `questionId`.
  - Validate: `file.size <= 10MB`, `file.mimetype ∈ {image/png, image/jpeg, image/webp}`.
  - R2 key theo thứ tự (chỉ giữ nhánh đầu tiên match):
    1. `existingImageUrl` bắt đầu bằng `R2_PUBLIC_URL` (normalize trailing slash) → strip prefix → **sanitize key**:
       - Reject nếu key rỗng, chứa `?` hoặc `#` (chống dính `?v=...` / fragment).
       - Reject nếu KHÔNG bắt đầu bằng `writing-questions/` (chống overwrite object ngoài prefix trong bucket).
       - Sanitize OK → reuse key, giữ nguyên extension (URL bất biến).
       - Sanitize fail → fallback xuống branch 2 hoặc 3 (không throw; dữ liệu cũ có thể chứa URL kỳ lạ).
    2. Có `questionId` — phải là ObjectId hợp lệ → key `writing-questions/manual/{questionId}.{ext}` với `ext = png|jpg|webp` từ mimetype.
       - `questionId` có mặt nhưng invalid ObjectId → throw `BadRequestException('questionId không hợp lệ')`. KHÔNG silent fall-through tmp-uuid.
    3. Ngược lại (create mode, không có questionId) → key `writing-questions/manual/tmp-{uuidv4}.{ext}`.
  - Upload buffer với `ContentType = file.mimetype` (raw, không convert).
  - Response: `{ imageUrl: string }` (public R2 URL từ pipeline.uploadR2).
  - Failure atomic — chỉ trả 500 khi upload R2 fail, không có DB state để rollback.

- **Non-functional**:
  - Guard `AuthGuard + AdminGuard` (class-level đã có, không cần khai báo lại per-handler).
  - Log success (`duration_ms`, `key`, `sizeBytes`) + failure (message).
  - Không tăng timeout multer; dùng `FILE_UPLOAD_LIMITS` clone từ grading.controller pattern.

## Architecture

Data flow:
```
Admin dialog (upload button click)
  → POST /admin/questions/upload-image (multipart)
      ├─ NestJS FileInterceptor('file', {limits:{fileSize:10MB}})
      ├─ Controller.uploadImage(file, body)
      │   ├─ validate mime + size (extra guard bên trên multer limit)
      │   ├─ compute R2 key (existingImageUrl → questionId → tmp-uuid)
      │   └─ Service.uploadImage(key, file.buffer, file.mimetype)
      │       └─ createImagePipeline().uploadR2(key, buffer, contentType)
      └─ return { imageUrl }
```

- **Key format helper**: nhỏ, inline trong service — không tạo helper file riêng vì logic không dùng lại nơi khác.
- **Extension resolution**: `image/png→png`, `image/jpeg→jpg`, `image/webp→webp`. Reject sớm nếu mime không match.

## Related Code Files

- Create: (không có file mới cần thiết)
- Modify:
  - `apps/api/src/admin/admin-writing-questions.controller.ts` — thêm route `@Post('upload-image')` với `FileInterceptor`.
  - `apps/api/src/admin/admin-writing-questions.service.ts` — thêm method `uploadImage(input)` gọi `imagePipelineFactory().uploadR2()`. Reuse `R2_KEY_PREFIX` constant.
  - `apps/api/src/admin/admin.module.ts` — kiểm tra đã có `MulterModule` / `FileInterceptor` support. Nếu chưa thì import (project đã dùng ở grading.controller nên `@nestjs/platform-express` sẵn có; không cần thay đổi module).
  - `packages/contracts/src/admin-writing-questions-contracts.ts` — thêm `adminQuestionUploadImageResponseSchema = z.object({ imageUrl: z.string().url() })` + type export (để FE type-safe).
- Delete: (không có)

## Implementation Steps

1. Trong `contracts`: thêm schema + type `AdminQuestionUploadImageResponse`. Export qua barrel.
2. Trong `admin-writing-questions.service.ts`:
   - Thêm private helper `resolveUploadKey({ existingImageUrl, questionId, ext })` trả về `string` (áp dụng 3-branch logic ở Requirements).
   - Thêm public method `uploadImage(params: { file: { buffer: Buffer; mimetype: string; size: number }; existingImageUrl?: string; questionId?: string }): Promise<{ imageUrl: string }>`.
     - Validate mime whitelist (reject sớm với `BadRequestException('Định dạng file không hỗ trợ')`).
     - Compute `ext` từ mime.
     - Compute key qua helper (normalize `R2_PUBLIC_URL` trailing slash trước khi so sánh — giống pattern trong `removeWatermark`).
     - Log `t0`, gọi `pipeline.uploadR2(key, file.buffer, file.mimetype)`, log success/failure (`durationMs`, `key`, `sizeBytes`).
     - Catch → `InternalServerErrorException('Upload ảnh thất bại: ...')`.
     - Return `{ imageUrl }`.
3. Trong `admin-writing-questions.controller.ts`:
   - Thêm `import { FileInterceptor } from '@nestjs/platform-express'; import { UploadedFile, UseInterceptors } from '@nestjs/common';`.
   - Thêm const `UPLOAD_LIMITS = { fileSize: 10 * 1024 * 1024 }` (module-scoped hoặc private static).
   - Thêm handler:
     ```ts
     @Post('upload-image')
     @HttpCode(HttpStatus.OK)
     @UseInterceptors(FileInterceptor('file', { limits: UPLOAD_LIMITS }))
     async uploadImage(
       @UploadedFile() file: Express.Multer.File | undefined,
       @Body() body: { existingImageUrl?: string; questionId?: string },
     ): Promise<AdminQuestionUploadImageResponse> {
       if (!file) throw new BadRequestException('Thiếu file');
       if (file.size > 10 * 1024 * 1024) throw new PayloadTooLargeException('File phải nhỏ hơn 10MB');
       return this.service.uploadImage({ file, existingImageUrl: body.existingImageUrl, questionId: body.questionId });
     }
     ```
   - Đặt route TRƯỚC `:id` routes để `upload-image` không bị match nhầm bởi `:id` param (theo convention hiện có với `bulk-status`, `crawl`).
4. Verify module không cần import multer manually (Nest express platform tự include khi có `FileInterceptor`).

## Success Criteria

- [ ] Endpoint trả 200 + `{ imageUrl }` cho happy path với 3 nhánh key khác nhau (test).
- [ ] Reject 401/403 khi non-admin.
- [ ] Reject 400 khi mime không whitelist.
- [ ] Reject 413 (hoặc 400 với `File must be under 10 MB` message) khi > 10MB.
- [ ] Reject 500 khi R2 upload throw.
- [ ] Log line success/failure có `key` + `durationMs`.
- [ ] `pnpm --filter @writebuddy/api test` xanh.

## Risk Assessment

- **R1: MIME sniffing bypass** — Client có thể gửi mime giả. Server tin `file.mimetype` từ multer (parse từ header, không sniff bytes).
  - Signal it broke: admin upload file `.exe` renamed thành `image.png` → R2 vẫn nhận.
  - Response: chấp nhận rủi ro (admin-only surface; R2 content-type là public metadata, không execute); có thể tăng cường sau bằng `file-type` npm package nếu cần.
- **R2: R2 key collision ở tmp-uuid branch** — UUID v4 collision xác suất cực thấp (~2^-122). Không cần HEAD check trước upload.
- **R3: Reuse-key với extension mismatch** — Doc có `imageUrl = ....png` nhưng admin upload JPEG. Ta giữ key `.png` (không đổi), ContentType set thành `image/jpeg`. R2 lưu OK, browser vẫn render (dựa ContentType), nhưng extension trong URL misleading.
  - Signal: nếu tương lai add file-based dispatch (VD extension routing), có thể broken.
  - Response: chấp nhận — extension trong R2 key chỉ là label, không dùng cho routing. Log warning nếu mime khác ext ban đầu.
- **R4: Multer memory buffer 10MB × concurrent uploads** — Với admin surface (1-2 người, low traffic) không đáng lo. Không cần disk storage.
