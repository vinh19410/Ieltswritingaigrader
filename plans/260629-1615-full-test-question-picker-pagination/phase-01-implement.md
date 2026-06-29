---
phase: 1
title: "Implement"
status: pending
priority: P2
dependencies: []
---

# Phase 1: Implement

## Overview

Add pagination state and UI to `QuestionPicker` in `full-test-setup-parts.tsx`. Export `PaginationControls` from `question-selection.tsx` so it can be reused here.

## Related Code Files

- Modify: `apps/web/src/app/components/full-test-setup-parts.tsx`
- Modify: `apps/web/src/app/components/question-selection.tsx` (export `PaginationControls`)

## Architecture

`QuestionPicker` is a self-contained component — it owns all its query state. Adding `offset` state here is the right boundary; no changes needed up the tree.

```
QuestionPicker
  useState(offset = 0)
  useQuery({ task, limit: PAGE_SIZE, offset })  ← add offset
  render: QuestionGrid
          PaginationControls (when total > PAGE_SIZE)
```

`PaginationControls` already exists and works for task1/task2 tabs. Just export it.

## Implementation Steps

1. **Export `PaginationControls`** in `question-selection.tsx`
   - Change `function PaginationControls` → `export function PaginationControls`

2. **Update `QuestionPicker`** in `full-test-setup-parts.tsx`
   - Add `import { PaginationControls } from "./question-selection"`
   - Add `const PAGE_SIZE = 12` constant (same as in question-selection)
   - Add `const [offset, setOffset] = useState(0)` local state
   - Pass `offset` to `writingQuestionsQueryOptions({ task, limit: PAGE_SIZE, offset })`
   - Read `total` from `questionsQuery.data.total`
   - Compute `showPagination = total > PAGE_SIZE`, `currentPage`, `totalPages`
   - Render `PaginationControls` below `QuestionGrid` when `showPagination`
   - Reset offset to 0 if `task` prop changes (add `useEffect([task])`)

3. **Compile check**: run `pnpm --filter @writebuddy/web tsc --noEmit`

## Success Criteria

- [ ] `PaginationControls` is exported from `question-selection.tsx`
- [ ] `QuestionPicker` shows prev/next buttons and "Page X of Y" when total > 12
- [ ] Clicking next/prev fetches the correct offset
- [ ] TypeScript compiles without errors

## Risk Assessment

Low risk — isolated to one component, no shared state changes. `PaginationControls` is already proven in production for task tabs.
