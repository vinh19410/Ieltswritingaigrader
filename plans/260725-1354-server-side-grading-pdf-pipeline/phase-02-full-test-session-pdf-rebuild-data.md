---
phase: 2
title: "Full Test session + PDF rebuild data"
status: pending
priority: P1
effort: "1d"
dependencies: [1]
---

# Phase 2: Full Test session + PDF rebuild data

## Overview

Persist durable Full Test session linking Task 1 + Task 2 essay/submission ids so server can rebuild the combined PDF. Enrich single-submission reads so `PdfExportDocument` can be built without Zustand.

## Context Links

- Full Test controller: `apps/api/src/grading/grading.controller.ts` (`submitFullTestGrading`)
- Essay persist: `apps/api/src/grading/grading.service.ts`
- Client store: `apps/web/src/app/app-flow-store.ts`
- Email Full Test id pick: `grading-result-email-button.tsx` / `grading-auto-email-visibility.ts`

## Requirements

- Functional: after Full Test grading, server stores session with `task1SubmissionId?`, `task2SubmissionId?`, `userId`, timestamps; API can load both results for PDF
- Functional: single essay path already mostly enough; add optional title snapshot if cheap
- Non-functional: no_response tasks remain without essay id; combined PDF marks unavailable section

## Architecture

```text
POST /grading/full-test
  → grade task1 / task2
  → insert full_test_sessions { userId, task1EssayId?, task2EssayId?, overallBand? }
  → response includes fullTestSessionId
Web Full Test results store session id for email/download
PDF builder: scopeType=full-test → load both essays + grading_results
```

## Related Code Files

- Create: `apps/api/src/grading/full-test-session.service.ts` (+ test)
- Modify: `apps/api/src/grading/grading.controller.ts`, `grading.module.ts`
- Modify: `packages/contracts` Full Test response schema (add `fullTestSessionId`)
- Modify: `apps/web` full-test flow store + results/email/auto-email to prefer session id
- Modify: `apps/api/src/submissions/submissions.service.ts` if needed for rebuild reads

## Implementation Steps

1. Design Mongo `full_test_sessions` indexes: `{userId, createdAt}`, unique `_id`.
2. Persist session at end of successful/partial Full Test grading; include whichever essay ids exist.
3. Extend Full Test response contract with `fullTestSessionId`.
4. Add server helper `loadPdfSource(scope)` returning data for `PdfExportDocument` builders (ported/shared).
5. Update web Full Test email/download callers to send `fullTestSessionId` once phases 4–5 land (wire types now).
6. Tests: persistence, ownership, partial no_response, missing peer.

## Success Criteria

- [ ] Combined PDF source reconstructible from Mongo alone for a completed Full Test.
- [ ] Partial Full Test still yields session id when ≥1 graded task.
- [ ] Ownership checks reject other users' session ids.

## Risk Assessment

- Historical Full Tests in localStorage only cannot rebuild — acceptable; only new sessions after deploy.
- Response contract change requires web deploy together.

## Security Considerations

- Session fetch always filter by `userId` from AuthGuard.
