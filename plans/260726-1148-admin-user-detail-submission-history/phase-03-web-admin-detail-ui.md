---
phase: 3
title: "Web admin detail UI"
status: pending
priority: P1
effort: "4h"
dependencies: [2]
---

# Phase 3: Web admin detail UI

## Overview

Wire admin list rows to user detail; add history list + read-only submission detail routes. Reuse presentation patterns; strip write CTAs.

## Requirements

- Functional: Link from `AdminUsersList` → `/admin/users/$userId`
- Functional: Header shows name, email, plan, overall, last graded
- Functional: Paginated history; click → `/admin/users/$userId/submissions/$submissionId`
- Functional: Detail shows essay + grading; no share/comment/email/rewrite/export CTAs
- Non-functional: Users nav stays active on nested routes (already prefix-matched)

## Architecture

```text
admin/users.$userId.tsx
  → fetchAdminUser + fetchAdminUserSubmissions
  → header + SubmissionHistoryList (parametrized linkTo)

admin/users.$userId.submissions.$submissionId.tsx
  → fetchAdminUserSubmissionDetail
  → read-only detail (GradingResults readOnly, showExport=false, no submissionId, strip rewrite cache fields)
```

## Related Code Files

- Modify: `apps/web/src/app/components/admin-users-list.tsx` (row Link)
- Modify: `apps/web/src/app/components/submission-history-list.tsx` (**required** link builder / `to`+`params`; student default preserved)
- Modify: `apps/web/src/app/api-client.ts` (3 fetch helpers)
- Modify: `apps/web/src/app/server-state-query-options.ts` (query options)
- Create: `apps/web/src/routes/admin/users.$userId.tsx`
- Create: `apps/web/src/routes/admin/users.$userId.submissions.$submissionId.tsx`
- Create/adapt: admin header component and/or admin submission detail wrapper
- Modify: `apps/web/src/routeTree.gen.ts` (regen via build/dev)
- Modify/extend: `apps/web/test/admin-nav-active.test.ts` if nested submission path needs assert

## Tests Before

1. Extend nav-active test for `/admin/users/$id/submissions/$sid` if not already covered by Users prefix
2. If extracting link builder from history list, unit-test link target generation
3. Rely on existing `shouldShowResultShareActions({ readOnly: true })` → false

## Refactor

1. Parametrize `SubmissionHistoryList` link target (**required** prop or callback; student default preserved) + test
2. Add API client + query options
3. Build routes/pages; list row links
4. Detail: `readOnly` + `showExport={false}` + omit `submissionId` + **strip** `fullEssayRewrite` / collocations / upgraded band fields from grading passed to UI so cached rewrite cannot render
<!-- Updated: Red Team RT-A1/RT-A2/RT-S3 -->

## Tests After

1. Web admin nav tests pass
2. Typecheck web package
3. Manual smoke checklist in phase 4

## Implementation Steps

1. Write/adjust nav + list-link tests
2. Implement API client + query options
3. Implement routes/components
4. Link rows on list
5. Regen route tree; run gate

## Todo

- [x] API client + query options
- [x] User detail page + history
- [x] Read-only submission detail
- [x] List row navigation

## Success Criteria

- [x] Admin can click list → history → detail without write CTAs
- [x] Student submissions list links unchanged
- [x] Users sidebar item active on nested paths

## Regression Gate

```bash
# Regen TanStack route tree before typecheck (Vite plugin / tsr — not part of tsc alone)
pnpm --filter @writebuddy/web exec vite build --mode development 2>/dev/null || pnpm --filter @writebuddy/web build
pnpm --filter @writebuddy/web test -- admin-nav-active
pnpm --filter @writebuddy/web typecheck
```
<!-- Updated: Red Team RT-F3 -->

## Risk Assessment

`SubmissionHistoryList` hardcodes student route today — must keep default student `to` to avoid regression. Avoid cards-heavy redesign; match existing admin/student patterns.
