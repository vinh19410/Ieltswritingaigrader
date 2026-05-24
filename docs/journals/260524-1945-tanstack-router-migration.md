---
topic: tanstack-router-migration
date: 2026-05-24
---

# TanStack Router Migration

## Context

Executed `plans/260524-1831-apply-tanstack-router/plan.md`. Goal: replace app-level section tab state with URL-backed TanStack Router routes while preserving the existing IELTS writing demo flow.

## What Changed

- Added `@tanstack/react-router` and `@tanstack/router-plugin` to `apps/web`.
- Added file-based routes for `/questions`, `/submit`, `/results`, `/tracking`, `/drills`, and `/plans`.
- Added `/` redirect to `/questions` and a root not-found section.
- Moved sidebar shell and transient essay/grading state into `app-shell.tsx`.
- Added `app-flow-context.tsx` so route components can use existing flow actions.
- Enabled `strictNullChecks` for `apps/web` because TanStack Router requires it.
- Documented Node `>=20.19` after the new router packages raised the effective engine floor.

## Verification

- `pnpm run typecheck`: pass.
- `pnpm run build`: pass.
- `pnpm run check`: pass.
- `git diff --check`: pass.
- HTTP fallback smoke on `localhost:9000`: `/`, `/questions`, `/submit`, `/results`, `/tracking`, `/drills`, `/plans`, and `/unknown-route` returned `200`.

## Decisions

- Kept essay selection and grading result state transient for this pass; routes identify sections, not persisted workflow data.
- Kept current TanStack Router versions from the plan and made the Node requirement explicit instead of downgrading packages.
- Re-exported moved sidebar types to avoid breaking old module-level imports.

## Follow-Up

- Add browser-based route smoke tests when a browser runner is available.
- Decide whether route state should become persisted essay history.

## Open Questions

None.
