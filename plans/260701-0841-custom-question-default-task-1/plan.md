---
title: "Default custom question setup to Task 1"
description: "Change the custom IELTS question setup initial task from Task 2 to Task 1."
status: pending
priority: P2
effort: 30m
branch: develop
tags: [web, ielts, custom-question]
created: 2026-07-01
---

# Default custom question setup to Task 1

## Goal
Change the custom question setup initial state so new users land on IELTS Writing Task 1 by default, not Task 2.

## Verified context
- Repo is Vite/React web app in a pnpm monorepo; checks are `pnpm run typecheck` and `pnpm run check` per `README.md:45-50`.
- Custom setup component owns local defaults in `apps/web/src/app/components/custom-question-setup.tsx:54-61`.
- Task button UI derives active state from `task`.
- Essay type options derive from `task`.
- Task 1 prompt image input renders when `task === "task1"`.
- Submission payload uses current `task`, `essayType`, and prompt image conditionally.

## Phase dependency graph
1. Phase 01: Update initial custom setup defaults — no blockers.
2. Phase 02: Validate compile and UI side effects — blocked by phase 01.

## File ownership
- Modify only `apps/web/src/app/components/custom-question-setup.tsx` during implementation.

## Success criteria
- Initial task is Task 1.
- Initial essay type is `bar chart`.
- Initial structured sections are Task 1 sections.
- Task 1 prompt image input is visible on first render.
- Task 2 remains selectable and resets essay type/sections through existing handler.
- `pnpm run typecheck` passes; `pnpm run check` passes or known unrelated failures documented.

## Unresolved questions
None.
