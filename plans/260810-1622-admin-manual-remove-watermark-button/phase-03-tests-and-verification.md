---
title: "Phase 3: Tests and verification"
status: todo
priority: P2
effort: 1h
dependencies: [1, 2]
---

# Phase 3: Tests and verification

## Overview

Cover endpoint mới bằng unit test (service happy + failure paths), thêm test cho button visibility/loading nếu convention frontend hiện có, và chạy verification thủ công đầu cuối trong dev.

## Requirements

- Unit test service `removeWatermark`:
  - Happy doc đã migrate (imageUrl là R2 URL, có sourceImageUrl) → R2 key **reuse** = stripped key từ imageUrl; imageUrl value **identical** trước/sau.
  - Happy doc YouPass chưa migrate (imageUrl=cms.youpass.vn/..., sourceImageUrl empty) → R2 key = `writing-questions/{assetId}.png`; self-heal `sourceImageUrl = old imageUrl`.
  - Happy doc non-YouPass chưa migrate → R2 key = `writing-questions/manual/{id}.png`; self-heal `sourceImageUrl = old imageUrl`.
  - 404 khi doc không tồn tại.
  - 400 khi cả sourceImageUrl & imageUrl empty.
  - 400 khi URL không phải http/https.
  - 500 khi download throw.
  - 500 khi magick throw.
  - 500 khi R2 upload throw.
  - DB không đổi ở tất cả failure paths.
  - `contentHash` không đổi cho doc đã migrate (assert value trước/sau).
- Unit test controller: chỉ smoke test guard chain (mirror test controller hiện có nếu có; nếu không có test cho PATCH → skip controller test).
- Frontend test (nếu có Vitest + RTL sẵn):
  - Button không render ở create mode.
  - Button render ở edit mode.
  - Button disable khi mutation pending.
  - Toast success khi mock 200; toast error khi mock 500.
- Manual verification checklist chạy trong dev.

## Related Code Files

- Create: `apps/api/src/admin/admin-writing-questions.remove-watermark.spec.ts` (or extend `admin-writing-questions.service.spec.ts` nếu convention repo là 1 file spec per service).
- Modify (nếu có test hiện có): `apps/api/src/admin/admin-writing-questions.service.spec.ts` — thêm `describe('removeWatermark')`.
- Modify (frontend, nếu có): `apps/web/src/app/components/admin-question-form-dialog.test.tsx` (or `admin-question-form-fields.test.tsx`).
- Read: `apps/api/src/scripts/remove-youpass-watermarks-batch.test.ts` — reuse mock pattern cho `ImagePipeline`.

## Implementation Steps

1. **Service unit test**:
   - Mock `ImagePipeline` object với các method `downloadImage`, `removeWatermark`, `uploadR2` — vi.fn().
   - Mock Mongo model (findOne / updateOne) — dùng pattern hiện có trong repo test.
   - 8 test cases theo Requirements. Assert:
     - Happy: `updateOne` gọi với đúng `$set.imageUrl` = R2 URL, `updatedAt` là Date.
     - Failure: `updateOne` **không** được gọi (assert `expect(updateOne).not.toHaveBeenCalled()`).
     - R2 key chọn đúng cho YouPass vs non-YouPass (assert `uploadR2` args).
     - `sourceImageUrl` set-once logic (mock doc pre-migration + YouPass imageUrl → assert set).
2. **Frontend test** (skip nếu chưa có RTL setup):
   - Render form dialog với `question=undefined` → query button not in doc.
   - Render với `question={ id: '...', imageUrl: '...' }` → button visible.
   - Mock TanStack mutation pending state → button disabled + spinner.
   - Mock mutation onSuccess → assert toast + preview img src có `?v=` mới.
3. **Manual verification** (record kết quả vào phase report):
   - Start dev API + web (`pnpm run dev`).
   - Login admin.
   - Mở question có ảnh YouPass còn watermark → bấm nút → verify ảnh mới không watermark; R2 object đã overwrite (check bucket via `aws s3 ls` hoặc R2 dashboard).
   - Test doc không có `sourceImageUrl` (giả lập bằng update mongo) → verify fallback về `imageUrl`.
   - Test doc empty image → button disable.
   - Test disconnect network mid-request → toast error, doc không đổi.
4. **Regression check**: chạy `pnpm --filter @writebuddy/api test` + `pnpm --filter @writebuddy/web test` (nếu có) + `pnpm typecheck` + `pnpm check`.

## Success Criteria

- [x] Tất cả (10, superset của 8 dự kiến — thêm case trailing-slash R2_PUBLIC_URL) test cases service pass. File: `apps/api/src/admin/admin-writing-questions.remove-watermark.test.ts` (đặt `.test.ts` thay vì `.spec.ts` để khớp glob `src/admin/*.test.ts` trong `apps/api/package.json` test script — nếu đặt `.spec.ts` sẽ không được `pnpm test` chạy).
- [x] `pnpm --filter @writebuddy/api test` xanh, không có test bị skip mới. (581 pass / 0 fail / 0 skip mới)
- [ ] Frontend test (nếu implement) xanh; ít nhất "button hidden in create mode" pass. *(chưa implement — không nằm trong scope được giao lần này; web workspace không có RTL/vitest, chỉ có `node --test` cho `test/*.test.tsx`)*
- [ ] Manual verification checklist tick full (record trong phase report). *(chưa chạy — cần dev server + R2 bucket thật)*
- [x] `pnpm typecheck` + `pnpm check` xanh (no new lint/type errors).

## Risk Assessment

- **ImageMagick không có trong CI**: chỉ ảnh hưởng nếu test thật gọi `magick` binary. Đã cover bằng mock `ImagePipeline` — no real magick call trong unit test. Signal: CI fail với "magick: command not found". Response: verify test 100% mock, không import pipeline factory thật.
- **Mongo test setup**: nếu repo có in-memory MongoDB cho service test — dùng. Nếu không (repo dùng mock model): mirror pattern spec hiện có. Không giới thiệu test infra mới.
- **Frontend test infra chưa có**: nếu web workspace không có `test` script với RTL → downgrade phase 3 xuống chỉ manual verification cho frontend; ghi rõ trong report.
