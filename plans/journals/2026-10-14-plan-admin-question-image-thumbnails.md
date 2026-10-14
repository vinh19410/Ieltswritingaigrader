---
title: Plan admin question image thumbnails
date: 2026-10-14
summary: "Planned thumbnails/preview for question images on three admin surfaces (issue #272)"
---

# Plan admin question image thumbnails

## What happened
Planned thumbnails/preview for question images on admin surfaces: `plans/261014-1255-admin-question-image-thumbnails/` (GitHub issue #272).
Scouting showed the edit form already renders a preview (commit 32fb495). The real gaps are the `/admin/questions` table, which shows no image, and the admin submission detail, which never receives the question image because `SubmissionDetail` only carries `essay.questionId`.

## Findings
- 762/762 questions in `dump/` have `imageUrl` on `cms.writebuddy.io.vn`, and every probed URL returns 200.
- Task 2 images reach about 12 MB. `/cdn-cgi/image/` returns 404 on this domain and the API has no `sharp`, so no server-side thumbnail exists.
- None of the 21 essays in `dump/` has a `questionId`, so the admin detail image only appears for newer submissions.

## Decision
- Lazy-load the original images inside a fixed 64×48 box and reuse `ZoomableImageDialog`. Server-side thumbnails are deferred.
- Add `questionImageUrl` to `submissionDetailSchema` as an optional field filled only by the admin service. The learner endpoint stays unchanged.

## Next steps
- `/ak:cook` the plan. Phase 2 must first diagnose the edit-form preview breakage the user reported.
- Decide whether to generate thumbnails server-side as a follow-up.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
