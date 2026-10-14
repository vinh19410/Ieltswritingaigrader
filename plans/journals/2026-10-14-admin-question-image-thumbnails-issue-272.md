# Journal — 2026-10-14: Admin question image thumbnails (Issue #272)

## Context
Admins managing questions on `/admin/questions`, `/admin/questions/$questionId`, and `/admin/users/$userId/submissions/$submissionId` lacked a quick visual thumbnail in the list table, could not zoom into the edit-form preview (or open a failed image in a new tab), and could not see the question image on admin submission details.

## What Shipped
- Created `AdminQuestionImageThumbnail` (`apps/web/src/app/components/admin-question-image-thumbnail.tsx`) with `loading="lazy"`, `decoding="async"`, `ImageOff` fallback, `event.stopPropagation()`, and `ZoomableImageDialog` integration; wired into `AdminQuestionsTable` (`apps/web/src/app/components/admin-questions-table.tsx`).
- Updated `QuestionImagePreview` (`apps/web/src/app/components/admin-question-form-fields.tsx`) and `AdminQuestionForm` (`apps/web/src/app/components/admin-question-form.tsx`) to wrap the preview in a click-to-zoom trigger, render a safe `"Mở ảnh trong tab mới"` link on load failure, initialize edit-mode `defaultValues` from `question`, and reset `imagePreviewFailed` whenever `imageUrl` or `previewVersion` changes.
- Extended `submissionDetailSchema` (`packages/contracts/src/submission-history-contracts.ts`) with optional `questionImageUrl`, resolved it from `writing_questions` in `AdminUsersService.getSubmission` (`apps/api/src/admin/admin-users.service.ts`), and passed it through `AdminSubmissionDetailView` (`apps/web/src/app/components/admin-submission-detail-view.tsx`).

## Technical Notes
- Probing `cms.writebuddy.io.vn` URLs from `dump/writing_questions.bson` showed Task 2 PNGs up to 27.2 MB (`6a16a00148e1713b2ca37801.png`), explaining slow initial render and transient load timeouts that previously left `imagePreviewFailed` stuck `true`.
