---
phase: 2
title: "Edit form preview zoom + failure fallback"
status: pending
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
2. Make the preview image a `<button type="button" className="cursor-zoom-in">` that opens `ZoomableImageDialog` with `displayUrl` (keep the `?v=` cache-buster so the dialog shows the fresh image).
3. In the `failed` branch render "Ảnh không tải được" plus `<a href={url} target="_blank" rel="noreferrer noopener" className="underline">Mở ảnh trong tab mới</a>`.
4. Keep existing actions (copy URL, upload, remove watermark) and their disable rules unchanged.
5. Extend `admin-question-image-upload.test.ts`: failed state markup contains the new-tab link with `rel="noreferrer noopener"`; success state markup contains `cursor-zoom-in`.

## Diagnosis
_(fill during implementation)_

## Verification
- `pnpm --filter @writebuddy/web test`
- Manual: edit page preview opens zoom dialog; forcing a bad URL (devtools block request) shows the fallback link.
