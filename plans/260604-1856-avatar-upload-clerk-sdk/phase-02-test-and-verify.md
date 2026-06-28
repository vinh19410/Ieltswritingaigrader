---
phase: 2
title: "Test and Verify"
status: pending
priority: P2
effort: "30m"
dependencies: [1]
---

# Phase 2: Test and Verify

## Overview

Run typecheck, verify the feature works in browser on localhost:9000.

## Implementation Steps

1. Run `pnpm run typecheck` — ensure no type errors
2. Run `pnpm run dev` and navigate to /profile
3. Manual test: click avatar, select valid image, confirm upload + display
4. Manual test: select oversized file, confirm error toast
5. Manual test: remove avatar, confirm fallback initials display
6. Verify avatar updates in sidebar account menu as well

## Success Criteria

- [ ] Typecheck passes
- [ ] Avatar upload works end-to-end in browser
- [ ] Error states handled correctly
- [ ] Sidebar avatar reflects change
