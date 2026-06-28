---
phase: 3
title: "Cleanup and Typecheck"
status: pending
effort: "10m"
dependencies: [2]
---

# Phase 3: Cleanup and Typecheck

## Overview

Verify no remaining references to Clerk's UserProfile, run typecheck to confirm clean build.

## Implementation Steps

1. Grep for any remaining `UserProfile` imports — should be zero
2. Run `pnpm run typecheck` to confirm no type errors
3. Run `pnpm --filter @writebuddy/web build` to confirm clean build

## Success Criteria

- [ ] No `UserProfile` imports remain in codebase
- [ ] Typecheck passes
- [ ] Build succeeds
