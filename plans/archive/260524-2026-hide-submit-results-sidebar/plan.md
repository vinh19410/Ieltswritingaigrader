---
title: "Hide Submit and Results from sidebar"
description: "Remove Submit and Results from sidebar navigation while keeping them as internal essay-flow routes."
status: completed
priority: P2
effort: 3h
branch: "main"
tags: [frontend, router, navigation]
blockedBy: []
blocks: []
created: "2026-05-24T13:38:39.876Z"
createdBy: "ck:plan"
source: skill
---

# Hide Submit and Results from sidebar

## Overview

Adjust the web app navigation model so `Submit` and `Results` are no longer top-level sidebar menu items. Keep `/submit` and `/results` as internal flow screens reached by redirects after selecting a question and submitting an essay.

## Context Links

- [Scout report](./reports/navigation-flow-scout-report.md)
- [README](../../README.md)
- [Codebase summary](../../docs/codebase-summary.md)
- [Code standards](../../docs/code-standards.md)
- [System architecture](../../docs/system-architecture.md)

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Audit current flow navigation](./phase-01-audit-current-flow-navigation.md) | Complete |
| 2 | [Update sidebar route model](./phase-02-update-sidebar-route-model.md) | Complete |
| 3 | [Verify redirected essay flow](./phase-03-verify-redirected-essay-flow.md) | Complete |

## Dependencies

- No unfinished overlapping plan found. Related sidebar and router plans are complete/done.
- Keep TanStack Router routes for `/submit` and `/results`.
- Keep grading state transient in `app-shell.tsx`; no persistence or backend work.

## Success Criteria

- Sidebar shows only `Questions`, `Progress`, `Drills`, and `Plans`.
- Selecting a question navigates to `/submit`.
- Submitting an essay navigates to `/results`.
- Direct route guards stay clear for missing selected question or missing grading result.

## Handoff

Implement with `/ck:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260524-2026-hide-submit-results-sidebar/plan.md`.
