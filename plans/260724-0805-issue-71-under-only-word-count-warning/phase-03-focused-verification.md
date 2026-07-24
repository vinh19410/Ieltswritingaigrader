---
phase: 3
title: "Focused verification"
status: pending
priority: P1
effort: "20m"
dependencies: [1, 2]
---

# Phase 3: Focused verification

## Overview

Chạy validation hẹp trên packages đã chạm, rồi typecheck/build liên quan trước ship beta.

## Requirements

- All focused tests green
- No type errors in api/web/contracts
- No accidental contract enum narrowing

## Implementation Steps

1. Run API word-count unit test
2. Run web PDF export model test
3. Run contracts grading gap-fields test if present (should still accept over)
4. `pnpm --filter @writebuddy/api typecheck` (or monorepo equivalent)
5. `pnpm --filter @writebuddy/web typecheck` if available
6. Grep residual over-warning creation/display paths:
   - `status: 'over'` / `status: \"over\"` in apps/
   - `overTitle` / `overBody` remaining refs

## Success Criteria

- [ ] Focused tests pass
- [ ] Typecheck pass for touched workspaces
- [ ] Contracts still accept legacy over objects
- [ ] No user-facing over path left in web components

## Risk Assessment

- CI may run broader suite; fix only real regressions from this change
