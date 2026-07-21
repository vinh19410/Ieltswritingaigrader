---
title: "Phase 1: Pure violation reducer + TDD tests"
status: todo
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Pure violation reducer + TDD tests

## Overview

TDD pure compliance/violation reducer (no DOM). Encodes falling-edge counting, teardown ignore, fullscreen-not-required, and multi-signal coalesce semantics used by the proctor hook.

## Requirements

- Functional: reducer accepts discrete events and returns next state + whether a new violation just occurred
- Functional: only increments on `isCompliant: true → false`
- Functional: teardown transitions never increment
- Non-functional: pure module, ≤200 LOC, unit-testable with `node:test`

## Architecture

State shape (suggested):

```ts
type ProctorSignalState = {
  isVisible: boolean;
  isFocused: boolean;
  isFullscreen: boolean;
  fullscreenNotRequired: boolean;
  isTearingDown: boolean;
  violationCount: number;
};

type ProctorEvent =
  | { type: "visibility"; value: boolean }
  | { type: "focus"; value: boolean }
  | { type: "fullscreen"; value: boolean }
  | { type: "fullscreenNotRequired"; value: boolean }
  | { type: "teardown"; value: boolean }
  | { type: "setViolationCount"; value: number }
  | { type: "reloadPenalty" }; // +1 once on remount mid-session (hook may also call setViolationCount)

type ProctorReduceResult = {
  state: ProctorSignalState;
  isCompliant: boolean;
  justViolated: boolean;
};
```

Compliance:

```text
isCompliant =
  !isTearingDown &&
  isVisible &&
  isFocused &&
  (isFullscreen || fullscreenNotRequired)
```

`justViolated` = previous compliant && !next compliant && !teardown path.

Optional: debounce lives in the hook, not the reducer (reducer stays pure per event). Tests cover both sequential multi-signal leaves (no double count if already non-compliant) and single-signal leaves.

## Related Code Files

- Create: `apps/web/src/app/components/full-test-proctor-violation-reducer.ts`
- Create: `apps/web/src/app/components/full-test-proctor-violation-reducer.test.ts`

## Implementation Steps (TDD)

1. Write failing tests for sequences:
   - visibility false alone → +1
   - focus false alone → +1
   - fullscreen false when required → +1
   - visibility false then focus false while still non-compliant → still +1 total
   - return to compliant then leave again → +2
   - teardown true then fullscreen false → +0
   - fullscreenNotRequired true + fullscreen false → no violation from fullscreen alone
   - setViolationCount hydrate
   - three leaves → count 3
2. Implement reducer + helpers (`createInitialProctorState`, `isProctorCompliant`, `reduceProctorEvent`).
3. Run until green: `node --test apps/web/src/app/components/full-test-proctor-violation-reducer.test.ts`

## Todo

- [ ] Failing unit tests for all sequences above
- [ ] Implement pure reducer
- [ ] Tests green

## Success Criteria

- [ ] All listed sequences assert expected `violationCount` / `justViolated`
- [ ] No DOM / window usage in reducer module
- [ ] File ≤200 LOC

## Risk Assessment

- Overloading reload penalty into reducer vs hook: prefer `setViolationCount(count+1)` from hook on remount for clarity; if `reloadPenalty` event is cleaner, keep pure.
