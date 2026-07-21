---
phase: 2
title: Test
status: completed
priority: P2
effort: 15m
dependencies:
  - 1
---

# Phase 2: Test

## Overview

Visual verification in the running dev app + typecheck. No unit test framework exists for this component yet.

## Implementation Steps

1. Run `pnpm run typecheck` — must pass with no new errors
2. Run `pnpm run dev`, navigate to `/questions`, select a Task 1 question that has an image
3. Confirm image renders above the prompt textarea on `/submit`
4. Select a Task 1 question without an image — confirm no broken layout
5. Select a Task 2 question — confirm no image shown
6. Resize browser to mobile width — confirm image is responsive

## Success Criteria

- [ ] `pnpm run typecheck` passes
- [ ] Image visible for Task 1 questions with `imageUrl`
- [ ] No layout regression for questions without `imageUrl`
- [ ] No image shown for Task 2 questions
- [ ] Responsive on mobile viewport
