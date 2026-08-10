---
phase: 3
title: "Tests and verification"
status: pending
priority: P1
effort: "1h"
dependencies: [1, 2]
---

# Phase 3: Tests and verification

## Overview

Unit test cho endpoint upload (mimic existing `admin-writing-questions.remove-watermark.test.ts` style) + FE test cho dialog interactions. Manual verification trên local dev cluster.

## Requirements

- **Backend tests** (Node `--test`, `assert/strict`):
  - Happy path: reuse-key branch — existingImageUrl là R2 URL → key strip prefix chính xác, uploadR2 nhận đúng key + buffer + contentType.
  - Happy path: questionId branch — existingImageUrl không phải R2 (empty hoặc YouPass URL), questionId ObjectId → key `writing-questions/manual/{id}.{ext}`.
  - Happy path: tmp-uuid branch — không có existingImageUrl và questionId → key match regex `^writing-questions/manual/tmp-[0-9a-f-]{36}\.(png|jpg|webp)$`.
  - Failure: mime ngoài whitelist → BadRequestException, uploadR2 KHÔNG được gọi.
  - Failure: uploadR2 throw → InternalServerErrorException với message chứa reason.
  - Failure: `questionId` không hợp lệ ObjectId → BadRequestException `questionId không hợp lệ`, uploadR2 KHÔNG gọi, KHÔNG fall-through tmp-uuid.
  - Sanitization branch 1: existingImageUrl = R2 prefix + `?v=123` → strip prefix ra `?v=123` (contains `?`) → fallback branch 2/3.
  - Sanitization branch 1: existingImageUrl = R2 prefix + `admin-secrets/config` → không bắt đầu bằng `writing-questions/` → fallback branch 2/3.
  - Sanitization branch 1: existingImageUrl = R2 prefix + `` (empty sau strip) → fallback branch 2/3.
  - Trailing slash `R2_PUBLIC_URL`: reuse-key branch vẫn strip đúng (như test remove-watermark line 174).
  - Extension mapping: `image/png→png`, `image/jpeg→jpg`, `image/webp→webp`.
  - Contract: `adminWritingQuestionUpdateSchema.safeParse({ sourceImageUrl: null })` → success; PATCH endpoint với body chứa `sourceImageUrl: null` → doc.sourceImageUrl bị `$unset` (integration test qua service.update mock).

- **Frontend tests** (Vitest + React Testing Library, giống existing test pattern):
  - Popup edit mode render: KHÔNG có `<Input>` label `Image URL`; có button `aria-label="Copy Image URL"` + button `Tải ảnh khác lên`.
  - Copy button disabled khi form `imageUrl = ""`, enabled khi có URL. Click enabled → `navigator.clipboard.writeText` được gọi (mock) + toast success.
  - File input onChange với `image/gif` → toast lỗi `Định dạng file không hỗ trợ`, mutation KHÔNG được gọi.
  - File input onChange với file > 10MB → toast `File phải nhỏ hơn 10MB`, mutation KHÔNG được gọi.
  - File input onChange với PNG hợp lệ → mutation `uploadImageMutation.mutateAsync` được gọi với `{file, existingImageUrl, questionId}` đúng.
  - Server trả URL mới (khác cũ) → `form.imageUrl` state update; preview `<img>` src reflect URL mới.
  - Server trả URL identical → `previewVersion` bumped; preview `<img>` src có `?v=...`.
  - **Revert-hazard**: sau upload thành công ở edit mode → submit form → `onUpdate` được gọi với body chứa `sourceImageUrl: null`. Không upload → `onUpdate` body KHÔNG chứa key `sourceImageUrl` (giữ nguyên).

- **Regression**:
  - Existing test `admin-writing-questions.remove-watermark.test.ts` vẫn pass.
  - Existing FE test cho remove-watermark button (nếu có) vẫn pass.

- **Manual verification**:
  - Start dev cluster: `pnpm run dev`.
  - Admin login → `/admin` → Questions → chọn 1 câu hỏi có ảnh R2 → Sửa.
  - Kiểm tra không còn field text Image URL, có 2 nút mới.
  - Copy → paste vào tab mới → mở được ảnh.
  - Upload file PNG mới → thấy toast, preview đổi (nhìn khác), bấm Lưu → refresh list → ảnh mới hiển thị ở table.
  - Repeat với question ảnh YouPass (chưa migrate) — kiểm tra key manual/{id}.{ext} tạo mới.
  - Repeat trong create mode — tạo question mới với ảnh upload.
  - Thử upload file >10MB → toast lỗi.
  - Thử upload PDF → toast lỗi.

## Related Code Files

- Create:
  - `apps/api/src/admin/admin-writing-questions.upload-image.test.ts` — model theo `admin-writing-questions.remove-watermark.test.ts`.
  - `apps/web/src/app/components/admin-question-form-dialog.upload.test.tsx` (hoặc thêm case vào file test có sẵn nếu có).
- Modify:
  - (không có, chỉ thêm test files)

## Implementation Steps

1. **Backend test** — clone structure từ [admin-writing-questions.remove-watermark.test.ts](apps/api/src/admin/admin-writing-questions.remove-watermark.test.ts):
   - Mock `imagePipelineFactory` với `uploadR2` fake trả URL predictable.
   - Mock `db.collection.findOne`/`updateOne` — chú ý endpoint upload-image KHÔNG touch DB nên không cần mock update; nhưng service constructor cần `Db`.
   - Instance service qua `new AdminWritingQuestionsService(dbMock, pipelineFactoryMock)`.
   - Gọi `service.uploadImage(...)` với các input variant → assert `pipelineFactoryMock` gọi với key + contentType đúng, response `{ imageUrl }` khớp.
2. **Frontend test**:
   - Setup: mock `@tanstack/react-query`, `sonner.toast`, `uploadAdminQuestionImage`, `navigator.clipboard`.
   - Render `<AdminQuestionFormDialog>` với `editingQuestion` có `imageUrl`.
   - Query `screen.queryByLabelText('Image URL')` → toBeNull.
   - Query `screen.getByLabelText('Copy Image URL')`, `screen.getByText('Tải ảnh khác lên')` → exist.
   - `fireEvent.change(fileInput, { target: { files: [new File(...)] } })` với các variant.
3. **Run + iterate**:
   - `pnpm --filter @writebuddy/api test`
   - `pnpm --filter @writebuddy/web test`
   - `pnpm run typecheck && pnpm run lint`
4. **Manual verification** theo checklist trên. Ghi kết quả vào commit message hoặc PR body.

## Success Criteria

- [ ] Toàn bộ acceptance criteria của plan.md pass trên local.
- [ ] Test suites xanh: api + web.
- [ ] Typecheck + lint xanh.
- [ ] Không có regression trên `admin-writing-questions.remove-watermark.test.ts` hoặc dialog test hiện có.
- [ ] Manual verification 6/6 checklist items pass.

## Risk Assessment

- **R1: Mock clipboard trong jsdom** — Cần `Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn() } })` trong setup, jsdom mặc định không có clipboard API. Nếu vitest setup file chưa có → thêm inline trong test file.
- **R2: FormData test setup** — jsdom hỗ trợ FormData native; không cần polyfill.
- **R3: Multer FileInterceptor test isolation** — Test service level không đi qua controller/multer nên không cần mock multer. E2E controller test có thể skip trong scope này (đã có coverage happy path qua service test).
