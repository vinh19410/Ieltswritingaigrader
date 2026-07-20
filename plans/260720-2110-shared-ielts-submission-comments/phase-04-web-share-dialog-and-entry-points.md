---
phase: 4
title: "Web share dialog and entry points"
status: pending
priority: P1
effort: "0.5d"
dependencies: [2]
---

# Phase 4: Web share dialog and entry points

## Overview

Add share UI to reusable result actions so `/results` and `/submissions/:submissionId` both support enable/disable + copy link.

## Requirements

- Functional:
  - Share control visible when `submissionId` is available
  - Dialog/panel: toggle enable, show link, copy to clipboard, disable
  - API client methods for GET/PUT share state
  - i18n keys EN/VI for share labels
- Non-functional:
  - Match existing shadcn/button/dialog patterns
  - No share control when no submissionId (unsaved edge — rare after grade)

## Architecture

- Extend `ResultActionsSection` props: `submissionId?: string`, optional `shareSlot` or embed `ShareSubmissionDialog`
- `GradingResults` receives `result` that may include `submissionId` (grading response / submission detail sets `gradingResult.submissionId` in `submissions.service.ts`)
- Entry paths:
  - `/results` → `GradingResults` directly (`results.tsx`)
  - `/submissions/:id` → `SubmissionDetailView` → `GradingResults` (`submission-detail-view.tsx`) — share must work here without extra wiring if props come from `result.submissionId`
- Prefer `const submissionId = result.submissionId` inside `GradingResults` when passing to `ResultActionsSection` (do not require separate route param)
- TanStack Query: `shareStateQueryOptions(submissionId)` + mutation for enable toggle; invalidate on success

## Related Code Files

- Create: `apps/web/src/app/components/share-submission-dialog.tsx` (+ test if component test harness exists)
- Create: API client helpers in existing `api-client` module
- Modify: `apps/web/src/app/components/grading-results-feedback-sections.tsx`
- Modify: `apps/web/src/app/components/GradingResults.tsx`
- Modify: submission detail route if it bypasses actions props
- Modify: i18n locale JSON files
- Reference: `apps/web/src/routes/_app/results.tsx`, `submissions.$submissionId.tsx`

## Implementation Steps (TDD)

1. Extract pure helpers (build absolute share URL, enabled-state mapping) + `node:test` in `apps/web/test/`.
2. Wire API client + query keys.
3. Implement dialog UI + copy feedback (no RTL required).
4. Pass `result.submissionId` into `ResultActionsSection` from `GradingResults` (covers results + submission detail).
5. Manual sanity: both entry points render control.

## Success Criteria

- [ ] Share control on both approved entry points
- [ ] Enable returns copyable `/shared/<token>` path (absolute origin+path for clipboard)
- [ ] Disable clears link UI and matches API state
- [ ] No regressions to New Essay action

## Risk Assessment

- Clipboard permissions — fallback select/copy text.
- Stale query after toggle — invalidate + setQueryData.

## Tests / Validation

```bash
node --import tsx --test apps/web/test/*.test.ts
pnpm --filter @writebuddy/web typecheck
```

Web has no package `test` script; unit tests are `apps/web/test/*.test.ts` via `node --import tsx --test`.

<!-- Updated: Validation Session 1 - SubmissionDetailView path + web test commands -->
