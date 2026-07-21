---
phase: 1
title: "TDD pure word-count helper"
status: pending
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: TDD pure word-count helper

## Overview

Tạo pure function `buildWordCountWarning(task, wordCount)` + unit tests trước implementation callers. Deterministic, không phụ thuộc Nest/OpenAI.

## Requirements

- Functional: thresholds T1 150/220, T2 250/340
- Functional: return `undefined` khi in-range (150–220 T1; 250–340 T2 inclusive at boundaries for no-warning: under only when count &lt; min; over when count &gt; max)
- Functional: Vietnamese `messageVi` concise
- Non-functional: pure module, easy unit test

## Architecture

```ts
// apps/api/src/grading/word-count-warning.ts
export type WordCountWarning = {
  status: 'under' | 'over'
  min: number
  count: number
  messageVi: string
}

export function buildWordCountWarning(
  task: 'task1' | 'task2',
  wordCount: number,
): WordCountWarning | undefined
```

Thresholds constants exported for tests/docs.

## Related Code Files

- Create: `apps/api/src/grading/word-count-warning.ts`
- Create: `apps/api/src/grading/word-count-warning.test.ts`

## Implementation Steps (TDD)

1. Write failing tests:
   - T1: 149 → under, min 150
   - T1: 150 → undefined
   - T1: 220 → undefined
   - T1: 221 → over
   - T2: 249 under, 250 ok, 340 ok, 341 over
   - messageVi non-empty for both statuses
2. Implement helper + constants.
3. Run `pnpm --filter @writebuddy/api test -- word-count-warning` (or node:test path used by api).

## Todo

- [ ] Tests first for under/ok/over matrix
- [ ] Implement helper
- [ ] Export types matching future contract

## Success Criteria

- [ ] All threshold matrix tests green
- [ ] No Nest DI required to unit test

## Risk Assessment

Low. Pure function only.
