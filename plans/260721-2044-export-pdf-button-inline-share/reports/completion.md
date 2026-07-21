# Completion — Export PDF inline with Share

**Date:** 2026-07-21  
**Status:** DONE

## What changed

- `ResultShareTopBar` accepts optional `actions` rendered before Share in one flex group.
- `GradingResults` passes Export PDF into that slot when Share is shown; export-only keeps a right-aligned row.

## Verification

- `tsc --noEmit` (@writebuddy/web): pass
- visibility unit tests (export + share): pass
- code-reviewer: **APPROVE** (0 critical/high/medium)

## Docs impact

None (layout-only, no public contract change).
