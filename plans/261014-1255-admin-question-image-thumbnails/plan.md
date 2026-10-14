---
title: "Admin question image thumbnails"
description: "Admin surfaces show a clickable image thumbnail/preview for writing questions instead of a bare URL or nothing."
status: pending
priority: P2
effort: 4h
issue: 272
branch: develop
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
| 1 | [Thumbnail component + table column](./phase-01-thumbnail-component-and-table-column.md) | Pending |
| 2 | [Edit form preview zoom + failure fallback](./phase-02-edit-form-preview-zoom-and-fallback.md) | Pending |
| 3 | [Admin submission detail question image](./phase-03-admin-submission-detail-question-image.md) | Pending |
| 4 | [Verify in browser + test suites](./phase-04-verify-admin-surfaces.md) | Pending |

Phases 1–3 are independent (disjoint files except phase 2 importing the phase 1 component); phase 4 depends on all.

## Key files

- Create: `apps/web/src/app/components/admin-question-image-thumbnail.tsx`
- Modify: `apps/web/src/app/components/admin-questions-table.tsx`
- Modify: `apps/web/src/app/components/admin-question-form-fields.tsx` (`QuestionImagePreview`)
- Modify: `packages/contracts/src/submission-history-contracts.ts` (`submissionDetailSchema`)
- Modify: `apps/api/src/admin/admin-users.service.ts` (`getSubmission`)
- Modify: `apps/web/src/app/components/admin-submission-detail-view.tsx`
- Tests: `apps/api/src/admin/admin-users.service.test.ts`, `apps/web/src/app/components/admin-question-image-upload.test.ts`, new `apps/web/src/app/components/admin-question-image-thumbnail.test.ts`

## Success Criteria

- [ ] `/admin/questions` has an image column; rows with `imageUrl` show a ~64×48 `object-contain` thumbnail with `loading="lazy"`; rows without show a muted dash; broken images show an icon fallback, not a broken-image glyph.
- [ ] Clicking a thumbnail opens `ZoomableImageDialog` with the full image; it does not trigger row actions or selection.
- [ ] Edit form preview is clickable to enlarge; on load failure it shows "Ảnh không tải được" plus a link that opens the URL in a new tab.
- [ ] Root cause of the reported edit-form preview breakage is recorded in phase 2 (or noted as not reproducible with evidence).
- [ ] `GET /admin/users/:userId/submissions/:submissionId` returns `questionImageUrl` when `essay.questionId` resolves to a question with `imageUrl`, else `null`; learner endpoint output unchanged.
- [ ] Admin submission detail renders the image in the question summary card.
- [ ] `pnpm --filter @writebuddy/api test`, `pnpm --filter @writebuddy/web test`, `pnpm run typecheck` pass.

## Risks

- **Bandwidth**: thumbnails load the original file (up to ~12 MB for Task 2). Mitigated by `loading="lazy"` + `decoding="async"` and admin-only usage; a real fix needs server-side thumbnails (out of scope, see open questions).
- **Snapshot drift**: admin submission detail shows the question's *current* image; if an admin replaced the image after the submission, it will not match what the learner saw. Acceptable for an admin view; documented in UI via alt text only.

## Open questions

- Should a follow-up generate real thumbnails (e.g. `sharp` at upload + one-off backfill of 762 images, or enable Cloudflare Image Resizing on `cms.writebuddy.io.vn`) to avoid loading multi-MB originals in the table?
- What exactly did the edit-form breakage look like (blank box, "Ảnh không tải được", or no preview block)? Phase 2 diagnoses it, but a screenshot would shorten that.

<!-- slug: admin-question-image-thumbnails -->
