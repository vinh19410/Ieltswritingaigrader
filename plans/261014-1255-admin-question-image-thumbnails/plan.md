---
title: "Admin question image thumbnails"
description: "Admin surfaces show a clickable image thumbnail/preview for writing questions instead of a bare URL or nothing."
status: completed
priority: P2
effort: 4h
issue: 272
branch: feat/272-admin-question-image-thumbnails
tags: [frontend, admin, api, contracts]
blockedBy: []
blocks: []
created: 2026-10-14
---

# Admin question image thumbnails

## Overview

Admins need to see a question's image at a glance on every admin surface that shows a question, and enlarge it on click.
Scouting found three gaps:

- `/admin/questions` table (`apps/web/src/app/components/admin-questions-table.tsx`) shows no image at all, although `AdminWritingQuestionResponse.imageUrl` is already in the list payload.
- Admin submission detail (`apps/web/src/app/components/admin-submission-detail-view.tsx`) passes no `imageUrl` to `GradingResults`, because `SubmissionDetail` only carries `essay.questionId`, not the question image.
- Edit form preview (`QuestionImagePreview` in `admin-question-form-fields.tsx`) already renders an `<img>` (commit `32fb495`), but has no enlarge and, on load failure, shows only "Ảnh không tải được" with no way to open the image. The user reports the preview as broken or missing in their environment; the cause is not yet reproduced.

Data facts from the committed `dump/` snapshot: 762/762 questions have `imageUrl`, all on `cms.writebuddy.io.vn` (Cloudflare-fronted R2), all probed URLs return 200. Task 2 images reach ~12 MB. Cloudflare Image Resizing (`/cdn-cgi/image/`) returns 404 on this domain and the API has no `sharp`, so no server-side thumbnail exists today.

## Outcome / Constraints / Non-goals

- **Outcome**: (1) each `/admin/questions` row with an image shows a small thumbnail that opens a zoomable dialog; (2) admin submission detail shows the question image when the essay references a question with an image; (3) the edit form preview can be enlarged and degrades to an "open in new tab" link on load failure, with the reported breakage diagnosed.
- **Constraints**: reuse `ZoomableImageDialog` (`apps/web/src/app/components/essay-submission/zoomable-image-dialog.tsx`); keep `SubmissionDetail` backward compatible (new field optional); learner `/submissions/$id` response unchanged; lazy-load thumbnails so a 20-row page does not eagerly pull multi-MB originals.
- **Non-goals**: no server-side thumbnail generation/backfill, no Cloudflare Image Resizing enablement, no learner-side UI change, no image editing changes (upload / remove-watermark stay as is).

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Thumbnail component + table column](./phase-01-thumbnail-component-and-table-column.md) | Completed |
| 2 | [Edit form preview zoom + failure fallback](./phase-02-edit-form-preview-zoom-and-fallback.md) | Completed |
| 3 | [Admin submission detail question image](./phase-03-admin-submission-detail-question-image.md) | Completed |
| 4 | [Verify in browser + test suites](./phase-04-verify-admin-surfaces.md) | Completed |

Phases 1–3 are independent (completely disjoint files; both Phase 1 and Phase 2 import `ZoomableImageDialog` from `./essay-submission/zoomable-image-dialog`); phase 4 depends on all.

## Key files

- Create: `apps/web/src/app/components/admin-question-image-thumbnail.tsx`
- Modify: `apps/web/src/app/components/admin-questions-table.tsx`
- Modify: `apps/web/src/app/components/admin-question-form-fields.tsx` (`QuestionImagePreview`)
- Modify: `packages/contracts/src/submission-history-contracts.ts` (`submissionDetailSchema`)
- Modify: `apps/api/src/admin/admin-users.service.ts` (`getSubmission`)
- Modify: `apps/web/src/app/components/admin-submission-detail-view.tsx`
- Tests: `apps/api/src/admin/admin-users.service.test.ts`, `apps/web/src/app/components/admin-question-image-upload.test.ts`, new `apps/web/src/app/components/admin-question-image-thumbnail.test.ts`

## Success Criteria

- [x] `/admin/questions` has an image column; rows with `imageUrl` show a ~64×48 `object-contain` thumbnail with `loading="lazy"`; rows without show a muted dash; broken images show an icon fallback, not a broken-image glyph.
- [x] Clicking a thumbnail opens `ZoomableImageDialog` with the full image; it does not trigger row actions or selection.
- [x] Edit form preview is clickable to enlarge; on load failure it shows "Ảnh không tải được" plus a link that opens the URL in a new tab.
- [x] Root cause of the reported edit-form preview breakage is recorded in phase 2 (or noted as not reproducible with evidence).
- [x] `GET /admin/users/:userId/submissions/:submissionId` returns `questionImageUrl` when `essay.questionId` resolves to a question with `imageUrl`, else `null`; learner endpoint output unchanged.
- [x] Admin submission detail renders the image in the question summary card.
- [x] `pnpm --filter @writebuddy/api test`, `pnpm --filter @writebuddy/web test`, `pnpm run typecheck` pass.

## Risks

- **Bandwidth**: thumbnails load the original file (up to ~12 MB for Task 2). Mitigated by `loading="lazy"` + `decoding="async"` and admin-only usage; a real fix needs server-side thumbnails (out of scope, see open questions).
- **Snapshot drift**: admin submission detail shows the question's *current* image; if an admin replaced the image after the submission, it will not match what the learner saw. Acceptable for an admin view; documented in UI via alt text only.

## Open questions

- Should a follow-up generate real thumbnails (e.g. `sharp` at upload + one-off backfill of 762 images, or enable Cloudflare Image Resizing on `cms.writebuddy.io.vn`) to avoid loading multi-MB originals in the table?
- What exactly did the edit-form breakage look like (blank box, "Ảnh không tải được", or no preview block)? Phase 2 diagnoses it, but a screenshot would shorten that.


## Validation Log

### Verification Results
- **Tier:** Standard (4 phases — Fact Checker + Contract Verifier)
- **Claims checked:** 40 (10 per phase)
- **Verified:** 40 | **Failed:** 0 | **Unverified:** 0

#### Verified Claims & Contract Consumers
- `apps/web/src/app/components/admin-questions-table.tsx:82-152` — renders table header/body; `question.imageUrl` available on `AdminWritingQuestionResponse`.
- `apps/web/src/app/components/essay-submission/zoomable-image-dialog.tsx:61` — exports `ZoomableImageDialog({ open, onOpenChange, src, alt })`; safe in `renderToStaticMarkup` (`apps/web/test/writing-guide-panel-zoom-dialog.test.tsx:67`).
- `apps/web/src/app/components/admin-question-form-fields.tsx:144` — exports `QuestionImagePreview`; consumed by `apps/web/src/app/components/admin-question-form.tsx:358` and `apps/web/src/app/components/admin-question-image-upload.test.ts:18`.
- `packages/contracts/src/submission-history-contracts.ts:39` — exports `submissionDetailSchema` and `SubmissionDetail`; consumed by `apps/api/src/submissions/submission-query-helpers.ts:75`, `apps/api/src/submissions/submissions.service.ts:35`, `apps/api/src/admin/admin-users.service.ts:143`, `apps/api/src/admin/admin.controller.ts:135`, `apps/web/src/app/api-client.ts:314,767`, `apps/web/src/app/components/submission-detail-view.tsx:9`, `apps/web/src/app/components/admin-submission-detail-view.tsx:10`, `apps/web/src/app/components/admin-grading-result-helpers.ts:11`.
- `apps/api/src/admin/admin-writing-questions.service.ts:54` — uses `COLLECTION_NAME = 'writing_questions'`.
- `apps/web/src/app/components/grading-results-feedback-sections.tsx:46` — `QuestionSummarySection` already renders `question.imageUrl` when truthy.

## Red Team Review

### Session — 2026-10-14
**Findings:** 4 (4 accepted, 0 rejected)
**Severity breakdown:** 0 Critical, 1 High, 3 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | `@writebuddy/contracts` exports compiled `./dist/index.d.ts` (`packages/contracts/package.json:6-13`); Phase 3 verification must build contracts before running API/web tests and typecheck | High | Accept | Phase 3 |
| 2 | `AdminQuestionImageThumbnail` retains stale `failed=true` when `question.imageUrl` changes on a mounted `<TableRow key={question.id}>` (`admin-questions-table.tsx:99`); also guard non-`http(s)` URLs | Medium | Accept | Phase 1 |
| 3 | `AdminQuestionForm` (`admin-question-form.tsx:167,261`) initializes `useForm` with empty defaults before effect reset on edit mount and does not clear `imagePreviewFailed` when `previewVersion` bumps in `handleRemoveWatermark` catch; `QuestionImagePreview` fallback link should also verify `http(s)` scheme | Medium | Accept | Phase 2 |
| 4 | `detail.essay.questionId` in `AdminUsersService.getSubmission` (`grading-contracts.ts:55`) can be a non-ObjectId string (e.g. `"custom"`); test non-ObjectId `questionId` alongside missing/present `questionId` | Medium | Accept | Phase 3 |

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-thumbnail-component-and-table-column.md`, `phase-02-edit-form-preview-zoom-and-fallback.md`, `phase-03-admin-submission-detail-question-image.md`, `phase-04-verify-admin-surfaces.md`
- Decision deltas checked: 4
- Reconciled stale references: 2 (`branch` frontmatter updated to `feat/272-admin-question-image-thumbnails`; Phase 1–3 independence note clarified)
- Unresolved contradictions: 0
<!-- slug: admin-question-image-thumbnails -->
