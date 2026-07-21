---
title: "Phase 2: Store and live essay draft"
status: todo
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: Store and live essay draft

## Overview

Extend Full Test session persistence so mid-session reload keeps `fullTestViolationCount` and live `task1`/`task2` essay drafts. Session component will hydrate from these fields in phase 3.

## Requirements

- Functional: persist/hydrate `fullTestViolationCount` in `wb_full_test_session`
- Functional: live draft updates via `setFullTestLiveEssay(task, content)` (or dedicated setters) write to store + localStorage without grading results
- Functional: `setFullTestQuestions` / `resetFullTest` reset violation count to 0
- Functional: starting a new Full Test clears old count and empty essays
- Non-functional: keep existing result essay fields compatible

## Architecture

Extend `PersistedFullTestSession`:

```ts
{
  // existing fields...
  fullTestViolationCount?: number;
  // task1EssayContent / task2EssayContent already exist — reuse for live drafts
}
```

Add to `AppFlowState`:

- `fullTestViolationCount: number`
- `setFullTestViolationCount(count: number)`
- `setFullTestLiveEssay(task: FullTestTask, content: string)` — updates content + `persistFullTestSnapshot`

Hydration: `readFullTestSession` parses count as finite number ≥0 (else 0).

## Related Code Files

- Modify: `apps/web/src/app/app-flow-store.ts`
- Modify: `apps/web/test/app-flow-store-full-test-session.test.ts`

## Implementation Steps (TDD)

1. Extend store tests:
   - hydrate violation count from storage
   - live essay setter persists and rehydrates
   - resetFullTest clears count + essays + storage
   - setFullTestQuestions starts count at 0
2. Implement store fields/setters/persist wiring.
3. Run: `node --test apps/web/test/app-flow-store-full-test-session.test.ts`

## Todo

- [ ] Failing store tests for count + live draft
- [ ] Implement store changes
- [ ] Tests green

## Success Criteria

- [ ] Reload simulation (re-import store with seeded localStorage) restores count + essays
- [ ] New session start zeros count
- [ ] No secrets; still client localStorage only

## Risk Assessment

- Zustand module cache in node tests: existing test pattern re-imports with fresh `window.localStorage` — follow same isolation; if module state sticks, reset via `resetFullTest` or dynamic import cache bust pattern already used.
