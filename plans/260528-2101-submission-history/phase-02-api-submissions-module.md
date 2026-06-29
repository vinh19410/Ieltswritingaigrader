---
phase: 2
title: "API Submissions Module"
status: pending
priority: P1
effort: "3h"
dependencies: [1]
---

# Phase 2: API Submissions Module

## Overview

Create a NestJS `submissions` module with 3 endpoints: global list, per-question list, and single detail. Add MongoDB indexes for efficient queries. Update grading service to persist `questionId`.

## Requirements

- Functional: `GET /submissions`, `GET /submissions/question/:questionId`, `GET /submissions/:id`
- Non-functional: paginated (default 10), auth-guarded, scoped to userId, sorted by submittedAt desc

## Architecture

```
apps/api/src/submissions/
├── submissions.module.ts
├── submissions.controller.ts
└── submissions.service.ts
```

Query strategy: join `essays` + `grading_results` via aggregation pipeline. Filter by `questionId` only — no legacy text-match fallback. Old submissions without `questionId` won't appear in per-question history.
<!-- Updated: Validation Session 1 - removed legacy text-match fallback per user decision -->

## Related Code Files

- Create: `apps/api/src/submissions/submissions.module.ts`
- Create: `apps/api/src/submissions/submissions.controller.ts`
- Create: `apps/api/src/submissions/submissions.service.ts`
- Modify: `apps/api/src/app.module.ts` (import SubmissionsModule)
- Modify: `apps/api/src/grading/grading.service.ts` (persist `questionId` in essay doc)
- Modify: `apps/api/src/database/ensure-indexes.service.ts` (add questionId compound index)

## Implementation Steps

1. **Update grading service** — in `grading.service.ts`, add `questionId` from `request.essay.questionId` to the `essayDoc` object (line ~36-43)
2. **Add index** — in `ensure-indexes.service.ts`, add:
   ```ts
   this.db.collection('essays').createIndex(
     { userId: 1, questionId: 1, submittedAt: -1 },
     { background: true, sparse: true },
   )
   ```
3. **Create submissions service** with methods:
   - `findAll(userId, page, limit)` — aggregate essays + grading_results, sort by submittedAt desc
   - `findByQuestion(userId, questionId, page, limit)` — filter by `{ userId, questionId }`, no legacy fallback
   - `findOne(userId, submissionId)` — single essay + its grading result
4. **Create submissions controller** with:
   - `GET /submissions` → `@Query() page, limit` → `findAll`
   - `GET /submissions/question/:questionId` → `findByQuestion`
   - `GET /submissions/:id` → `findOne`
   - All guarded by `AuthGuard`, userId from `@UserId()` decorator
5. **Create submissions module** — register controller + service, import DatabaseModule
6. **Register in app.module.ts** — add `SubmissionsModule` to imports
7. **Test manually** — verify endpoints return correct data shape

## Success Criteria

- [ ] `GET /submissions` returns paginated list with correct shape
- [ ] `GET /submissions/question/:questionId` filters correctly
- [ ] `GET /submissions/:id` returns full essay + grading detail
- [ ] New submissions include `questionId` in essay document
- [ ] Compound index on `{ userId, questionId, submittedAt }` created
- [ ] All endpoints return 401 without auth token
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- Legacy data without `questionId`: will not appear in per-question history (user confirmed: skip legacy support entirely). Global history still shows all essays.
- Performance: compound index ensures efficient queries even with many submissions
