---
phase: 2
title: "Image Handling"
status: pending
priority: P2
dependencies: [1]
---

# Phase 2: Image Handling

## Overview

Add an image upload zone inside `CustomQuestionSetup`. The selected image is converted to a base64 data URL and stored on the synthetic `WritingQuestion.imageUrl`. On the submission screen, the image is displayed in the existing question-prompt area (Task 1 questions already show `imageUrl` via the `<img>` in `EssaySubmission`).

## Related Code Files

- Modify: `apps/web/src/app/components/custom-question-setup.tsx`
- Modify: `apps/web/src/app/components/EssaySubmission.tsx` (verify image display works for custom id)

## Requirements

- Functional:
  - Drag-and-drop or click-to-browse file input; accept `image/*`.
  - Client-side validation: reject files > 5 MB with an inline error message.
  - Preview thumbnail shown after selection with a remove (×) button.
  - `imageUrl` passed into the synthetic `WritingQuestion` on submit.
  - Image is **not** included in the `EssaySubmission` payload sent to the API (no contract change).
- Non-functional:
  - No new library needed — use native `FileReader` API.
  - Keep image handling logic in a small helper function inside the component (< 30 lines).

## Implementation Steps

1. Replace the `{/* Phase 2: image upload */}` comment in `custom-question-setup.tsx` with:
   - A hidden `<input type="file" accept="image/*" ref={fileInputRef} />`.
   - A drop zone `<div>` with `onDrop`, `onDragOver`, and `onClick` handlers.
   - State: `imageDataUrl: string | null`, `imageError: string | null`.
2. `handleFileSelect(file: File)`:
   ```ts
   if (file.size > 5 * 1024 * 1024) { setImageError(t('customQuestion.imageTooBig')); return; }
   const reader = new FileReader();
   reader.onload = (e) => setImageDataUrl(e.target?.result as string);
   reader.readAsDataURL(file);
   setImageError(null);
   ```
3. Show thumbnail + remove button when `imageDataUrl` is set.
4. Pass `imageDataUrl ?? undefined` as `imageUrl` in the constructed `WritingQuestion`.
5. Verify `EssaySubmission.tsx` already renders `selectedQuestion.imageUrl` — it does for Task 1 charts; the same `<img>` tag will display the custom image automatically. No changes needed there.

## Success Criteria

- [ ] Clicking the drop zone opens a file picker.
- [ ] Dragging an image onto the zone also triggers selection.
- [ ] Files > 5 MB show the error and are not accepted.
- [ ] Selected image shows a thumbnail with a remove button.
- [ ] After "Start Writing", the image is visible on the submission screen.
- [ ] `EssaySubmission` payload logged to console does NOT include image data (confirm `imageUrl` is not in `EssaySubmission` contract).
