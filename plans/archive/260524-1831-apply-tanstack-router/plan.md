---
title: "Apply TanStack Router to web app"
description: "Replace tab-only navigation with TanStack Router file-based routes while preserving current IELTS writing flow."
status: completed
priority: P2
effort: 8h
branch: "main"
tags: [frontend, router, refactor]
blockedBy: []
blocks: []
created: "2026-05-24T11:32:13.399Z"
createdBy: "ck:plan"
source: skill
---

# Apply TanStack Router to web app

## Overview

TanStack Router is now applied in `apps/web`. The web app previously used local `activeTab` state and Radix tabs inside `App.tsx`. This plan documents the migration to file-based URL routes, the preserved sidebar shell and essay flow behavior, and the build/typecheck/docs verification that completed the work.

## Context Links

- [Scout report](./reports/router-adoption-scout-report.md)
- [TanStack Router research](./research/tanstack-router-docs-research.md)
- [README](../../README.md)
- [Code standards](../../docs/code-standards.md)
- [Codebase summary](../../docs/codebase-summary.md)
- [System architecture](../../docs/system-architecture.md)

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Audit current navigation and dependencies](./phase-01-audit-current-navigation-and-dependencies.md) | Done |
| 2 | [Add TanStack Router infrastructure](./phase-02-add-tanstack-router-infrastructure.md) | Done |
| 3 | [Migrate app sections to routes](./phase-03-migrate-app-sections-to-routes.md) | Done |
| 4 | [Update navigation and redirects](./phase-04-update-navigation-and-redirects.md) | Done |
| 5 | [Verify build and docs](./phase-05-verify-build-and-docs.md) | Done |

## Dependencies

- No unfinished overlapping plan found. Existing Turborepo/pnpm/sidebar plans are complete or done.
- Keep pnpm as canonical package manager.
- Keep Vite web dev port `9000`.
- Do not introduce TanStack Start, auth, persistence, or API integration in this pass.

## Target Routes

| URL | Existing section |
| --- | --- |
| `/` | redirect or alias to `/questions` |
| `/questions` | Questions |
| `/submit` | Submit |
| `/results` | Results gated by grading state |
| `/tracking` | Progress |
| `/drills` | Drills |
| `/plans` | Plans |

## Handoff

Implement with `/ck:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260524-1831-apply-tanstack-router/plan.md`.

## Completion Notes

- Implemented TanStack Router file routes and generated `apps/web/src/routeTree.gen.ts`.
- Documented the Node `>=20.19` floor required by the installed TanStack Router packages.
- Verified `pnpm run typecheck`, `pnpm run build`, and `pnpm run check`.
- Smoke checked deep-link HTTP fallback for `/`, `/questions`, `/submit`, `/results`, `/tracking`, `/drills`, `/plans`, and an unknown path on `localhost:9000`.
- Browser plugin was unavailable in this session, so UI smoke coverage is limited to compile/build and HTTP route fallback checks.

## Unresolved Questions

None.
