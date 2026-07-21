---
title: "TanStack Query And Zustand State Management"
description: "Apply React Query for API server state and Zustand for local writing-flow state."
status: completed
priority: P2
effort: 7h
branch: main
tags: [react-query, zustand, state-management, web]
created: 2026-05-27
---

# Plan - TanStack Query And Zustand State Management

## Goal

Introduce clear state boundaries in the web app: TanStack React Query owns API state; Zustand owns client-local writing-flow state.

## Context

- Research: [TanStack Query](research/researcher-01-tanstack-query-report.md), [Zustand](research/researcher-02-zustand-state-boundaries-report.md)
- Scout: [Current state usage](scout/scout-01-current-state-report.md)
- Decision report: [Query and Zustand split](reports/planner-decision-report.md)

## Phases

| Phase | Status | Progress | Effort | Link |
| --- | --- | ---: | ---: | --- |
| 01 - Install and wire providers | Done | 100% | 1h | [phase-01-install-and-wire-providers.md](phase-01-install-and-wire-providers.md) |
| 02 - Convert API reads to React Query | Done | 100% | 2h | [phase-02-convert-api-reads-to-react-query.md](phase-02-convert-api-reads-to-react-query.md) |
| 03 - Convert grading submit to mutation | Done | 100% | 1.5h | [phase-03-convert-grading-submit-to-mutation.md](phase-03-convert-grading-submit-to-mutation.md) |
| 04 - Move flow state to Zustand | Done | 100% | 1.5h | [phase-04-move-flow-state-to-zustand.md](phase-04-move-flow-state-to-zustand.md) |
| 05 - Verify and update docs | Done | 100% | 1h | [phase-05-verify-and-update-docs.md](phase-05-verify-and-update-docs.md) |

## Key Dependencies

- Add `@tanstack/react-query` to `apps/web`.
- Add `zustand` to `apps/web`.
- React Query Devtools skipped for now; no current debugging need.

## State Boundary

- React Query: writing questions, writing guide, grading mutation lifecycle.
- Zustand: selected question, displayable latest grading result, flow reset actions.
- Component state: filters, pagination offset, essay sections, timer, modal, vocabulary search.

## Review Gates

- No API response cached in Zustand.
- No essay content persisted in localStorage by default.
- Web typecheck and build pass.
- Docs reflect actual NestJS/API state and new state-management boundary.

## Open Questions

None.
