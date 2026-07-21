---
phase: 2
title: "Update contracts with Task 2 type labels"
status: pending
priority: P2
effort: "10min"
dependencies: []
---

# Phase 2: Update contracts with Task 2 type labels

## Overview

Add Task 2 essay type entries to `TYPE_LABEL_MAP` in contracts so the UI can display human-readable labels for type filter buttons and badges.

## Related Code Files

- Modify: `packages/contracts/src/writing-question-contracts.ts`

## Implementation Steps

1. Add Task 2 essay types to `TYPE_LABEL_MAP`:
   ```typescript
   // Task 2 essay types
   'agree or disagree': 'Agree/Disagree',
   'discussion': 'Discussion',
   'causes, problems and solutions': 'Causes & Solutions',
   'advantages and disadvantages': 'Advantages/Disadvantages',
   'two-part question': 'Two-Part Question',
   'positive or negative development': 'Positive/Negative',
   ```

2. Run typecheck to confirm no breakage:
   ```bash
   pnpm run typecheck
   ```

## Success Criteria

- [ ] `getTypeLabel()` returns readable labels for all 6 Task 2 essay types
- [ ] Existing Task 1 type labels unchanged
- [ ] Typecheck passes

## Risk Assessment

- Minimal: additive change to a lookup map, no breaking changes
