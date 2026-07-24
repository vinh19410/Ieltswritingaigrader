---
phase: 1
title: "API under-only warning + tests"
status: pending
priority: P1
effort: "45m"
dependencies: []
---

# Phase 1: API under-only warning + tests

## Overview

TDD: đổi unit tests trước, rồi sửa `buildWordCountWarning` để chỉ emit warning khi `wordCount < min`. Không tạo `status: 'over'` cho grading mới.

## Requirements

- Functional: under min → warning under; at/above min → undefined
- Non-functional: no breaking change to callers of `buildWordCountWarning`
- Keep `messageVi` for under cases

## Related Code Files

- Modify: `apps/api/src/grading/word-count-warning.ts`
- Modify: `apps/api/src/grading/word-count-warning.test.ts`
- Read-only: `apps/api/src/grading/grading.service.ts` (already spreads optional warning)

## TDD Steps

1. **Red** — Update tests:
   - Task 1: 149 → under; 150 → undefined; 220 → undefined; **221 → undefined** (was over)
   - Task 2: 249 → under; 250 → undefined; 340 → undefined; **341 → undefined** (was over)
   - Optionally assert exact min at boundary still no warning
2. Run focused test; expect failures on over cases
3. **Green** — In `buildWordCountWarning`, remove the `wordCount > max` branch; return only under or undefined
4. Keep `WORD_COUNT_THRESHOLDS` shape with `max` for now (unused) OR drop max if TypeScript allows without broad churn — prefer keep shape
5. Re-run focused test → pass

## Implementation Steps

1. Rewrite `word-count-warning.test.ts` expectations per acceptance criteria
2. Simplify `buildWordCountWarning` to under-only
3. Confirm `grading.service.ts` needs no logic change (already optional attach)

## Success Criteria

- [ ] `pnpm --filter @writebuddy/api exec node --import tsx --test src/grading/word-count-warning.test.ts` (or project-equivalent) passes
- [ ] No code path creates `status: 'over'` for new results
- [ ] Under messages still Vietnamese and include count/min

## Risk Assessment

- Low: isolated pure function; grading.service already optional
