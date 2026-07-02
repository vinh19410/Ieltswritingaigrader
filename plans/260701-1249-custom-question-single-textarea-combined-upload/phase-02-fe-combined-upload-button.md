---
phase: 2
title: "FE: Combined upload button"
status: completed
priority: P2
dependencies: [phase-01, phase-03]
---

# Phase 2: FE: Combined upload button

## Overview

Remove the 3-button `CustomQuestionEssaySourceSelector` (text / handwriting / document). Add a single combined file-upload button that accepts both handwriting images and document files. When a file is uploaded it replaces the essay textarea as the submission source. If no file is uploaded, the textarea path is used (unchanged).

## Requirements

- Accept: `image/*` (JPG, PNG, WEBP, HEIC — handwriting) and `.pdf`, `.docx`
- Max file size: 10 MB
- Show uploaded filename + remove (×) button after selection
- When file is selected: hide essay textarea, show file preview card
- When file is removed: restore textarea
- `canSubmit`: `(wordCount >= 50 && !uploadedFile) || !!uploadedFile`
- **File upload path skips review step** (validated decision): go straight to grading via `POST /grading/from-file`; do NOT navigate through `EssaySubmission.tsx`. Navigate directly to `/full-test/results` or equivalent results route after grading completes.
- On submit with file: call new `submitForGradingWithFile()` instead of `submitForGrading()`
- `disabled` when `isGrading`
- **Task 1 UX** (validated decision): Keep both prompt image upload AND essay file upload visible simultaneously. Differentiate with clear labels: existing prompt image labeled "Ảnh đề bài"; new essay upload labeled "Bài viết (ảnh / PDF / DOCX)". No structural merging needed.

## Related Code Files

- Create: `apps/web/src/app/components/custom-question-essay-upload.tsx`
- Modify: `apps/web/src/app/components/custom-question-setup.tsx`
- Modify: `apps/web/src/app/api-client.ts`
- Delete: `apps/web/src/app/components/custom-question-essay-source-selector.tsx`

## Implementation Steps

1. **New component** `custom-question-essay-upload.tsx`:
   ```tsx
   interface Props {
     value: File | null;
     onChange: (file: File | null) => void;
     disabled?: boolean;
   }
   ```
   - Hidden `<input type="file" accept="image/*,.pdf,.docx" />` triggered by button click
   - Validate size ≤ 10 MB, show `toast.error` on violation
   - Accepted file → show card: file icon (FileImage for image, FileText for doc), filename, size, × button
   - No file → show dashed upload area with "Tải lên bài viết (ảnh / PDF / DOCX)" label

2. **Update `custom-question-setup.tsx`**:
   - Remove: `CustomQuestionEssaySourceSelector` import + usage, `essaySource` state
   - Add state: `uploadedFile: File | null`
   - When `uploadedFile !== null` → hide textarea, show `CustomQuestionEssayUpload` selected state
   - When `uploadedFile === null` → show textarea (phase 1 component)
   - Always show `CustomQuestionEssayUpload` toggle button
   - Update `canSubmit` per requirements
   - Update `handleSubmit`:
     - If `uploadedFile`: call `onSubmitWithFile(essay, uploadedFile)` — new prop
     - Else: existing `onSubmit(essay)` path

3. **Update `api-client.ts`** — add `submitForGradingWithFile()`:
   ```ts
   export async function submitForGradingWithFile(
     essay: Omit<EssaySubmission, 'content'>,
     file: File,
   ): Promise<GradingWithQuota>
   ```
   - Build `FormData`: append `file`, `question`, `task`, `type`, `questionId?`
   - `POST /grading/from-file` (no `Content-Type` header — browser sets multipart boundary)
   - Same quota/error handling as `submitForGrading()`

4. **Update `custom-question-setup.tsx`** — `handleSubmit` with file:
   - Call `submitForGradingWithFile(essayMeta, uploadedFile)` directly (no store navigate via review step)
   - On success: call `setFullTestResult` or equivalent to store result, navigate to results page
   - On error: handle quota/network errors same as existing grading error path

5. **Update `question-selection.tsx`** / submit route to pass `onSubmitWithFile` callback through to `CustomQuestionSetup` if prop threading is needed for the grading hook.

6. **Task 1 label update**: In `CustomQuestionPromptImageInput`, update its section label to "Ảnh đề bài" (if not already clear). The new essay upload component uses "Bài viết (ảnh / PDF / DOCX)".

## Success Criteria

- [x] File-upload button renders; clicking opens file picker with correct accept filter
- [x] Oversized file shows error toast, is not accepted
- [x] Uploaded file shows name/size card with remove button
- [x] Removing file restores essay textarea
- [x] Submit with file calls `submitForGradingWithFile()` with correct FormData
- [x] Submit without file uses existing `submitForGrading()` path
- [x] `typecheck` passes
