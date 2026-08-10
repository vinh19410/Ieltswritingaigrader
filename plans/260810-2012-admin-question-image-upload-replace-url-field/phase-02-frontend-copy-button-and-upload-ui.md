---
phase: 2
title: "Frontend copy button and upload UI"
status: pending
priority: P1
effort: "1.5h"
dependencies: [1]
---

# Phase 2: Frontend copy button and upload UI

## Overview

Bỏ `<Input>` text `Image URL` khỏi dialog. Thay bằng nút icon Copy + nút Upload ngay bên cạnh preview. Wire mutation upload qua react-query. `form.imageUrl` vẫn tồn tại trong schema (chỉ ẩn khỏi UI) — dùng làm state trung gian và submit qua flow create/update sẵn có.

**Revert-hazard fix**: sau khi admin upload ảnh manual (bất kỳ branch nào ở edit mode), dialog track cờ `didManualUpload = true`. Khi Save, PATCH body gửi kèm `sourceImageUrl: null` để `$unset` anchor cũ (YouPass) trên DB, ngăn nút "Xóa watermark & upload lại R2" bấm sau đó revert ảnh admin. Cần mở rộng contract `adminWritingQuestionUpdateSchema` để chấp nhận `sourceImageUrl: nullable().optional()`.

## Requirements

- **Contract update** (packages/contracts):
  - Mở rộng `adminWritingQuestionUpdateSchema` để chấp nhận field `sourceImageUrl: z.string().url().nullable().optional()` (song song với `imageUrl` đã có). Type export tự regenerate.
  - Backend admin update() đã có sẵn logic `null → $unset`, không cần đụng service.
  - KHÔNG đụng `HASH_INPUT_FIELDS` (đây là pre-existing quirk — sourceImageUrl không nằm trong hash-input của admin update; giữ nguyên).

- **Functional**:
  - Xóa render `QuestionInputField name="imageUrl"` khỏi `admin-question-form-dialog.tsx`.
  - Track state `didManualUpload: boolean` trong dialog (reset về `false` khi mở dialog); set `true` sau MỖI upload thành công ở edit mode. Khi build `toUpdatePayload`, nếu `didManualUpload === true` → thêm `sourceImageUrl: null` vào body PATCH.
  - Trong `QuestionImagePreview` (hoặc component mới `QuestionImageActions` bên cạnh nó):
    - Nút icon `Copy` (lucide-react `Copy`): `aria-label="Copy Image URL"`, disabled khi `!url`. Click → `navigator.clipboard.writeText(url)` → toast `Đã copy URL`.
    - Nút text `Tải ảnh khác lên` (variant outline size sm): click → trigger hidden `<input type="file" ref accept="image/png,image/jpeg,image/webp">`. Change handler → validate mime + size client-side sớm → gọi mutation upload.
  - Preview refresh sau upload:
    - Nếu server trả URL identical với `form.imageUrl` cũ (reuse-R2 branch) → bump `previewVersion = Date.now()` để cache-bust.
    - Nếu URL khác → `form.setValue('imageUrl', newUrl, { shouldDirty: true })`; preview tự re-render qua watch.
  - Loading state: nút upload disabled + label `Đang tải...` khi mutation.isPending. Cả nút Copy + Remove watermark + Save + Hủy đều disable trong upload để tránh race.

- **Non-functional**:
  - Không add package mới. Reuse `lucide-react` (đã có trong project — `AlertTriangle` được import ở admin-questions-list).
  - `sonner` toast đã có (import `toast`).
  - Không đụng zod schema `questionFormSchema` (giữ `imageUrl: optionalUrl` để invariant còn nguyên; chỉ ẩn khỏi UI).

## Architecture

Component tree:
```
AdminQuestionFormDialog
├─ Form fields (task/type/title/prompt) — không đổi
├─ [BỎ] <QuestionInputField name="imageUrl" />
├─ QuestionImagePreview  ← mở rộng props để nhận onCopy + onUpload
│    ├─ <img> preview (như hiện tại, cache-bust `?v=`)
│    ├─ Actions row: [Copy icon] [Tải ảnh khác lên] [Xóa watermark & upload lại R2 (edit only)]
│    └─ hidden <input type=file ref={fileInputRef}>
└─ Rest of form (sourceUrl, tags, difficulty, sampleAnswer, footer)
```

State:
- `form.imageUrl` — vẫn giữ trong react-hook-form; là source of truth cho URL hiện tại (form dirty tracking cần).
- `previewVersion` (đã có) — bump khi upload trả URL identical.
- `isUploading` (mutation.isPending) — mới.

Mutation:
- Thêm hook `useAdminQuestionUploadImage()` trong `use-admin-question-mutations.ts` HOẶC module riêng nhỏ. Reuse cùng file cho DRY.
- `mutationFn: (params: { file: File; existingImageUrl?: string; questionId?: string }) => uploadAdminQuestionImage(params)` (API client mới).
- `onSuccess`: không invalidate list (chưa đụng DB). Chỉ trả URL cho caller xử lý form state.
- `onError`: toast lỗi từ server message.

API client:
- Thêm `uploadAdminQuestionImage(params): Promise<AdminQuestionUploadImageResponse>` trong `api-client.ts`.
- Body: `FormData` với `file`, `existingImageUrl` (nếu có), `questionId` (nếu edit). **KHÔNG** set `Content-Type` — để browser tự set multipart boundary.
- Reuse `readErrorMessage(res, fallback)` cho error path để hiển thị server message Vietnamese.

## Related Code Files

- Modify:
  - `apps/web/src/app/components/admin-question-form-dialog.tsx`
    - Xóa `<QuestionInputField name="imageUrl" ...>` block (line 258-266).
    - Truyền props mới cho `<QuestionImagePreview>`: `onCopyUrl`, `onUploadFile`, `isUploading`.
    - Thêm `handleCopyUrl` + `handleUploadFile` handlers gọi mutation + `form.setValue('imageUrl', ...)`.
    - Thêm disable điều kiện `isUploading` vào Save/Hủy/Remove-watermark buttons.
  - `apps/web/src/app/components/admin-question-form-fields.tsx`
    - Mở rộng props `QuestionImagePreview`: `onCopyUrl?: () => void; onUploadFile?: (file: File) => void; isUploading?: boolean; canUpload?: boolean`.
    - Render actions row với 2 nút mới + hidden `<input type=file ref>`.
    - Client-side MIME + size validation trong `onChange` file input (early reject với toast).
  - `apps/web/src/app/hooks/use-admin-question-mutations.ts`
    - Thêm `uploadImageMutation` (không add vào return type của existing hook mà tạo hook mới `useAdminQuestionUploadImage()` HOẶC gộp — chọn cách gộp cho consistency).
  - `apps/web/src/app/components/admin-questions-list.tsx`
    - Destructure `uploadImageMutation` từ `useAdminQuestionMutations()`.
    - Pass mutation state + trigger fn xuống `<AdminQuestionFormDialog>`.
  - `apps/web/src/app/api-client.ts`
    - Thêm `uploadAdminQuestionImage(params)`.
    - Import type `AdminQuestionUploadImageResponse` từ `@writebuddy/contracts`.

- Delete: (không có file)

## Implementation Steps

1. `api-client.ts`:
   ```ts
   export async function uploadAdminQuestionImage(params: {
     file: File;
     existingImageUrl?: string;
     questionId?: string;
   }): Promise<AdminQuestionUploadImageResponse> {
     const fd = new FormData();
     fd.append('file', params.file);
     if (params.existingImageUrl) fd.append('existingImageUrl', params.existingImageUrl);
     if (params.questionId) fd.append('questionId', params.questionId);
     const res = await authFetch(`${API_BASE_URL}/admin/questions/upload-image`, {
       method: 'POST',
       headers: await getAuthHeaders(),  // KHÔNG set Content-Type
       body: fd,
     });
     if (!res.ok) {
       const msg = await readErrorMessage(res, `Upload ảnh thất bại: ${res.status}`);
       throw new ApiHttpError(res.status, msg);
     }
     return res.json();
   }
   ```
2. `use-admin-question-mutations.ts`: thêm `uploadImageMutation` với `mutationFn: uploadAdminQuestionImage`, `onError: (err) => toast.error(describeAdminQuestionMutationError(err, 'Upload ảnh thất bại'))`. Return kèm existing mutations.
3. `admin-question-form-fields.tsx`:
   - Thêm import `Copy` từ `lucide-react`, `toast` từ `sonner` (dùng cho MIME/size reject sớm).
   - Const local: `ALLOWED_MIME = ['image/png','image/jpeg','image/webp']`, `MAX_SIZE = 10*1024*1024`.
   - Trong `QuestionImagePreview`:
     - Thêm `useRef<HTMLInputElement>(null)` cho file input.
     - Render actions row (chỉ khi `canUpload`):
       ```tsx
       <div className="flex flex-wrap items-center gap-2">
         <Button type="button" variant="outline" size="icon" aria-label="Copy Image URL"
           disabled={!url} onClick={onCopyUrl}><Copy className="size-4" /></Button>
         <Button type="button" variant="outline" size="sm"
           disabled={isUploading} onClick={() => fileInputRef.current?.click()}>
           {isUploading ? 'Đang tải...' : 'Tải ảnh khác lên'}
         </Button>
         {/* existing remove-watermark button chỉ render khi questionId */}
         <input ref={fileInputRef} type="file" hidden
           accept="image/png,image/jpeg,image/webp"
           onChange={(e) => {
             const f = e.target.files?.[0]; e.target.value = '';
             if (!f) return;
             if (!ALLOWED_MIME.includes(f.type)) { toast.error('Định dạng file không hỗ trợ'); return; }
             if (f.size > MAX_SIZE) { toast.error('File phải nhỏ hơn 10MB'); return; }  // Client-side reject; server multer là backup.
             onUploadFile?.(f);
           }} />
       </div>
       ```
     - Guard render toàn actions row: chỉ hiện khi `canUpload` (mọi mode) — nút remove-watermark vẫn giữ điều kiện `questionId`.
     - Reset `e.target.value = ''` sau khi lấy file để cùng file upload lại lần sau vẫn trigger `onChange`.
4. `admin-question-form-dialog.tsx`:
   - Xóa render `<QuestionInputField name="imageUrl" ...>` (line 258-266); giữ nguyên block wrapper `<div>` bọc `<QuestionImagePreview>`.
   - Truyền:
     ```tsx
     <QuestionImagePreview
       url={imageUrl} showImage={showPreview} failed={imagePreviewFailed}
       onError={() => setImagePreviewFailed(true)}
       previewVersion={previewVersion}
       questionId={editingQuestion?.id}
       canUpload
       isRemovingWatermark={isRemovingWatermark}
       removeWatermarkDisabled={isSubmitting || isUploading}
       onRemoveWatermark={handleRemoveWatermark}
       onCopyUrl={handleCopyUrl}
       onUploadFile={handleUploadFile}
       isUploading={isUploading}
     />
     ```
   - Handlers:
     ```ts
     const handleCopyUrl = async () => {
       if (!imageUrl) return;
       try { await navigator.clipboard.writeText(imageUrl); toast.success('Đã copy URL'); }
       catch { toast.error('Không copy được URL'); }
     };
     const handleUploadFile = async (file: File) => {
       const oldUrl = imageUrl;
       try {
         const { imageUrl: newUrl } = await onUploadImage({
           file,
           existingImageUrl: oldUrl || undefined,
           questionId: editingQuestion?.id,
         });
         form.setValue('imageUrl', newUrl, { shouldDirty: true, shouldValidate: true });
         setImagePreviewFailed(false);
         if (newUrl === oldUrl) setPreviewVersion(Date.now());
         if (editingQuestion) setDidManualUpload(true);  // clear sourceImageUrl khi Save
         toast.success('Đã tải ảnh lên');
       } catch { /* error toast handled by mutation */ }
     };
     ```
   - Props mới cho dialog:
     - `isUploading: boolean`, `onUploadImage: (p) => Promise<AdminQuestionUploadImageResponse>`.
   - Disable Save/Hủy/Remove-watermark khi `isUploading` (thêm vào tất cả `disabled` expr).
5. `admin-questions-list.tsx`:
   - Destructure `uploadImageMutation` từ hook.
   - Pass `isUploading={uploadImageMutation.isPending}` + `onUploadImage={(p) => uploadImageMutation.mutateAsync(p)}` xuống `<AdminQuestionFormDialog>`.

## Success Criteria

- [ ] Popup render không có `<Input>` text `Image URL`.
- [ ] Có 2 nút mới (Copy icon + Upload) + input file ẩn — reachable qua keyboard (tab order hợp lý).
- [ ] Copy button click với URL hợp lệ → clipboard chứa URL + toast success. Không có URL → button disabled.
- [ ] Upload file 10MB PNG → server trả URL → preview cập nhật + toast + form dirty.
- [ ] Upload file `image/gif` → toast lỗi client-side, KHÔNG gọi endpoint.
- [ ] Upload file 15MB PNG → toast lỗi client-side, KHÔNG gọi endpoint.
- [ ] Trong khi upload: Save/Hủy/Copy/Remove-watermark disabled.

## Risk Assessment

- **R1: `navigator.clipboard` unavailable trong iframe/insecure context** — Fallback catch block đã có toast `Không copy được URL`. Không add `document.execCommand('copy')` fallback (đã deprecated + admin dashboard chạy trên HTTPS production).
- **R2: File input `onChange` không fire khi chọn cùng file lần 2** — Đã handle bằng reset `e.target.value = ''` sau khi lấy file.
- **R3: Preview không refresh khi URL identical (reuse-key branch)** — Đã handle bằng bump `previewVersion` khi `newUrl === oldUrl`.
- **R4: Form dirty state khi user Cancel** — Chấp nhận orphan R2 object. Có thể mở rộng phase sau: track uploaded-but-not-saved URL và cleanup, ngoài scope hiện tại.
- **R5: `optionalUrl` zod schema reject empty string thành `.optional()`** — Sau upload URL luôn valid https R2 URL, không hit case này. Test.
