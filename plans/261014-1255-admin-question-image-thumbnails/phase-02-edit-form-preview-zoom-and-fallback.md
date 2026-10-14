---
phase: 2
title: "Edit form preview zoom + failure fallback"
status: completed
priority: P2
effort: "1h"
dependencies: []
---

# Phase 2: Edit form preview zoom + failure fallback

## Goal
The question edit/create form preview can be enlarged, never leaves the admin with only a dead URL, and the reported breakage is diagnosed.

## Files to Create / Modify
- Modify: `apps/web/src/app/components/admin-question-form-fields.tsx` (`QuestionImagePreview`)
- Modify: `apps/web/src/app/components/admin-question-image-upload.test.ts`
- Possibly modify (only if diagnosis points there): `apps/web/src/app/components/admin-question-form.tsx`

## Tasks & Steps
1. Diagnose first (prove cause before changing behavior):
   - Run `pnpm run dev` (web `:9000`, API `:9001`, dev DB restored from `dump/`), sign in as an admin, open `/admin/questions/<id>` for one Task 1 and one Task 2 question.
   - Check the Network tab for the image request (status, size, timing) and the console for errors; check whether `imagePreviewFailed` is stuck `true` after navigating between questions (the edit page reuses `AdminQuestionForm`; confirm the form is re-keyed or the failed state resets when `question.id` changes).
   - Record the finding in this phase file under "Diagnosis". If the cause is a code bug, fix it in the owning file.
2. Make the preview image a `<button type="button" className="w-full cursor-zoom-in" aria-label="Phóng to ảnh câu hỏi">` that opens `ZoomableImageDialog` with `displayUrl` (keep the `?v=` cache-buster so the dialog shows the fresh image).
3. In the `failed` branch render "Ảnh không tải được" plus (when `/^https?:\/\/.+/i.test(url)`) `<a href={url} target="_blank" rel="noreferrer noopener" className="underline">Mở ảnh trong tab mới</a>`. Ensure `AdminQuestionForm` initializes `defaultValues` from `question` in edit mode and resets `imagePreviewFailed` whenever `imageUrl` or `previewVersion` changes.
   <!-- Updated: Red Team Session 1 - reset imagePreviewFailed on url/previewVersion change and guard http(s) fallback link -->
4. Keep existing actions (copy URL, upload, remove watermark) and their disable rules unchanged.
5. Extend `admin-question-image-upload.test.ts`: failed state markup contains the new-tab link with `rel="noreferrer noopener"`; success state markup contains `cursor-zoom-in`.

## Diagnosis
- **R2 payload size & collapsed preview box during download**: Probing `cms.writebuddy.io.vn` from `dump/writing_questions.bson` confirmed all probed URLs return `HTTP/2 200` (`image/png`), but Task 2 PNGs reach **27.2 MB** (`content-length: 27196579` on `6a16a00148e1713b2ca37801.png`, vs ~63 KB on Task 1 `6a156b2648e1713b2ca370c0.png`). While downloading multi-MB PNGs over slow connections, `<img className="max-h-48 w-full object-contain">` has zero intrinsic height until image metadata/bytes arrive, collapsing the preview border box to a thin line; if the transfer resets or times out, `onError` sets `imagePreviewFailed = true`.
- **Sticky `imagePreviewFailed` state & initial empty form values in `AdminQuestionForm` (`apps/web/src/app/components/admin-question-form.tsx`)**:
  1. `useForm` initialized with `defaultValues: EMPTY_QUESTION_FORM_VALUES` (`imageUrl: ""`), so the first render in edit mode had `showPreview = false` before `useEffect([mode, questionId])` ran `form.reset(...)`. Fixed by initializing `defaultValues` from `toFormValues(question)` when `mode === "edit" && question`.
  2. Once `imagePreviewFailed` became `true`, it was not cleared when `previewVersion` bumped in the `catch` branch of `handleRemoveWatermark` or if `imageUrl` changed outside the happy-path handlers. Fixed by adding `useEffect(() => setImagePreviewFailed(false), [imageUrl, previewVersion])` and resetting `setImagePreviewFailed(false)` in `handleRemoveWatermark`'s `catch` block, plus rendering the `"Mở ảnh trong tab mới"` link (`target="_blank" rel="noreferrer noopener"`) when `failed` is `true`.

## Verification
- `pnpm --filter @writebuddy/web test`
- Manual: edit page preview opens zoom dialog; forcing a bad URL (devtools block request) shows the fallback link.
