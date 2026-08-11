---
title: "Phase 2: Frontend button + mutation + cache-bust preview"
status: todo
priority: P2
effort: 1h
dependencies: [1]
---

# Phase 2: Frontend button + mutation

## Overview

Thêm nút "Xóa watermark & upload lại R2" trong popup Sửa câu hỏi (edit mode) ngay dưới ảnh preview; wire TanStack Query mutation gọi endpoint mới; refetch + cache-bust ảnh preview.

## Requirements

- Nút chỉ hiện ở **edit mode** (khi có `question.id`); tuyệt đối không hiện ở create mode.
- Nút disable khi:
  - Đang pending mutation (spinner + label "Đang xử lý...").
  - Không có ảnh nào (`!imageUrl && !sourceImageUrl`).
  - Form đang submit patch chính (tránh 2 mutation chồng).
- Success → toast tiếng Việt "Đã xóa watermark & upload lại"; invalidate query `['admin-questions', id]` (hoặc key hiện tại); preview reload với `?v={updatedAt.getTime()}`.
- Failure → toast lỗi tiếng Việt theo message server ("Xử lý ảnh thất bại: ..."); form/img không đổi.
- Không tự động close popup sau khi bấm.

## Architecture

```
QuestionImagePreview (form-fields.tsx)
  ├─ <img src={imageUrl + cacheBustQuery} />
  └─ [Nếu editMode] <Button onClick={mutate.mutate({id})} disabled={...}>
                      Xóa watermark & upload lại R2
                    </Button>

useRemoveAdminQuestionWatermark(id)  ← TanStack useMutation
  ↓
apiClient.removeAdminQuestionWatermark(id)  ← POST /admin/questions/:id/remove-watermark
  ↓
onSuccess: queryClient.invalidateQueries(['admin-questions', id]) → refetch
         → local state: bump ?v query param cho <img>
onError: toast(describe(error))
```

**Cache-bust chi tiết**: `QuestionImagePreview` giữ local state `previewVersion` (number, default `Date.parse(question.updatedAt)`). Khi mutation success → set `previewVersion = Date.now()`. Render `<img src={`${imageUrl}?v=${previewVersion}`}>`. Không mutate `question.imageUrl`.

## Related Code Files

- Modify: `apps/web/src/app/api-client.ts` — thêm `removeAdminQuestionWatermark(id: string): Promise<AdminQuestion>` gọi `POST` (mirror `updateAdminQuestion`).
- Modify: `apps/web/src/app/components/admin-question-form-fields.tsx` — thêm nút + cache-bust logic trong `QuestionImagePreview`.
- Modify: `apps/web/src/app/components/admin-question-form-dialog.tsx` — truyền `questionId` xuống fields nếu chưa có; wire mutation ở đây rồi pass callback xuống, hoặc gọi hook trong fields component (chọn cách phù hợp với pattern hiện có).
- Modify (nếu có): `apps/web/src/app/hooks/use-admin-question-mutations.ts` — thêm `useRemoveAdminQuestionWatermark` (mirror pattern `useUpdateAdminQuestion` hiện có).
- Read (reuse): pattern toast + error describer từ `describeAdminQuestionMutationError`.

## Implementation Steps

1. **API client**: thêm function `removeAdminQuestionWatermark(id: string)` gọi `POST /admin/questions/${id}/remove-watermark` (không body), parse response `AdminQuestion` (dùng schema hiện có).
2. **Mutation hook** `useRemoveAdminQuestionWatermark(id)` trong file mutations:
   - `useMutation({ mutationFn: () => apiClient.removeAdminQuestionWatermark(id) })`.
   - `onSuccess(updated)`: `queryClient.setQueryData(['admin-questions', id], updated)` + `queryClient.invalidateQueries(['admin-questions'])` (list).
   - Trả về mutation + describe error qua describer hiện có.
3. **UI trong `QuestionImagePreview`**:
   - Nhận thêm prop `questionId?: string` (undefined ở create mode).
   - Local state `previewVersion` init từ `Date.parse(updatedAt ?? Date.now())`.
   - Render `<img src={imageUrl ? `${imageUrl}?v=${previewVersion}` : imageUrl}` — chỉ append khi có `imageUrl`.
   - Dưới `<img>` (khi `questionId` truthy): render nút.
     - Button component + spinner khi `pending`.
     - Label idle: "Xóa watermark & upload lại R2".
     - Label pending: "Đang xử lý...".
     - Disable khi `!imageUrl && !sourceImageUrl`.
   - `onClick`: gọi `mutation.mutate()`; trong `onSuccess` local: `setPreviewVersion(Date.now())`, toast.success. `onError`: toast.error.
4. **Dialog wire**: đảm bảo `questionId` được truyền vào fields component ở edit mode. Ở create mode, `questionId=undefined` → button không render.
5. **Types**: nếu contracts package có `AdminQuestion` schema — reuse; nếu web tự định nghĩa — mirror shape với response server (không thêm field mới).
6. **Accessibility**: `<button type="button">` (tránh submit form), `aria-busy` khi pending, disable khi conditions.

## Success Criteria

- [ ] Mở popup "Thêm câu hỏi" (create mode): không thấy nút "Xóa watermark".
- [ ] Mở popup "Sửa câu hỏi" bất kỳ question nào: nút hiển thị dưới ảnh preview.
- [ ] Click nút với YouPass URL: spinner ~5-10s → toast success → ảnh preview reload (URL query `?v=` đổi) → hình mới hiển thị.
- [ ] Click nút khi backend trả 500: toast error hiện message tiếng Việt; ảnh không đổi.
- [ ] Click nút khi backend trả 404 (doc bị xóa concurrent): toast error rõ ràng.
- [ ] Không thể bấm nút 2 lần liên tiếp khi đang pending (button disabled).
- [ ] Không thể submit form patch chính khi đang dewatermark (hoặc: 2 mutation không xung đột do khác endpoint — chấp nhận nếu race không phá state).

## Risk Assessment

- **`updatedAt` timezone**: `Date.parse(question.updatedAt)` phải parse được ISO 8601 string trả từ server. Signal: preview không reload. Response: dùng `Date.now()` trực tiếp cho `previewVersion` sau success — không dựa vào server timestamp.
- **Query invalidation key mismatch**: nếu key thực tế khác `['admin-questions', id]` → cache không refresh. Signal: xem hook `useAdminQuestion` hoặc `useAdminQuestions` để lấy key chính xác. Response: adjust key theo pattern có sẵn.
- **Prop drilling questionId**: nếu `admin-question-form-fields.tsx` không nhận `question` prop hiện tại → phải thêm. Kiểm tra file trước khi implement để tránh refactor rộng.
- **Toast library**: dùng đúng library web hiện có (sonner / radix / react-hot-toast) — không import mới.
