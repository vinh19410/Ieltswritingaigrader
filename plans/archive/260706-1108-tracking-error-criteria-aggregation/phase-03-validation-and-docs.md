---
phase: 3
title: "Validation And Docs"
status: pending
priority: P2
dependencies: [1, 2]
effort: "1-2h"
---

# Phase 3: Validation And Docs

## Overview

Verify the contract/API/UI change end-to-end and update project docs only where the shipped behavior changes. This phase prevents the plan from leaving stale "static progress dashboard" claims behind.

## Context Links

- Phase 1: `./phase-01-contract-and-backend-aggregation.md`
- Phase 2: `./phase-02-tracking-ui-simplification.md`
- Docs likely impacted: `docs/codebase-summary.md`, `docs/system-architecture.md`, `docs/project-changelog.md`

## Requirements

- Functional: focused API tests validate criterion aggregation.
- Functional: typecheck validates shared contract and web consumers.
- Functional: docs reflect `/tracking` criterion-level error analysis after implementation.
- Non-functional: do not update docs with behavior that has not shipped.
- Non-functional: no fake data or demo-only claims.

## Architecture

Validation should run narrow-to-broad:

1. API tracking test file.
2. Workspace typecheck.
3. Optional build if typecheck passes and implementation touched shared contract.
4. Manual smoke of `/tracking` when local API/data is available.

Docs should be updated after code verification, not before.

## Related Code Files

- Modify if behavior ships: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/codebase-summary.md`
- Modify if behavior ships: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/system-architecture.md`
- Modify if repo practice requires changelog entry: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/project-changelog.md`
- Read/use: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/package.json`
- Read/use: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/package.json`
- Read/use: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/package.json`

## Implementation Steps

1. Run focused API tests for tracking:

   ```bash
   pnpm --filter @writebuddy/api exec node --import tsx --test src/tracking/*.test.ts
   ```

   Existing note: `apps/api/package.json` does not currently define `test:tracking`.

2. Run contract/API/web typecheck:

   ```bash
   pnpm run typecheck
   ```

3. Run root check if touched contract changes feel broad enough:

   ```bash
   pnpm run check
   ```

4. Optional UI smoke:
   - start dev server if needed
   - open `/tracking`
   - verify error tab has 4 criteria
   - verify progress and criteria tabs still render

5. Update docs after verification:
   - `docs/codebase-summary.md`: replace stale "static progress dashboard" or category-error summary with criterion-level tracking reality.
   - `docs/system-architecture.md`: update feature-layer tracking description.
   - `docs/project-changelog.md`: add concise changed entry if current changelog is actively maintained.

6. Record any commands that could not run and why.

## Success Criteria

- [ ] Focused tracking tests pass or exact unavailable-command reason is documented.
- [ ] `pnpm run typecheck` passes.
- [ ] `/tracking` smoke confirms 4 error criteria and existing band charts.
- [ ] Docs no longer claim the tracking screen is static/demo-only if this change ships with real API behavior.
- [ ] No unresolved questions remain.

## Risk Assessment

| Risk | Mitigation |
| --- | --- |
| No dedicated tracking test script exists | Use `pnpm --filter @writebuddy/api exec node --import tsx --test src/tracking/*.test.ts`; add a script only if the implementation wants a reusable shortcut. |
| Local DB/API unavailable for smoke | Use typecheck + unit tests as primary gates; document smoke limitation. |
| Docs overstate production readiness | Keep wording precise: API-backed progress exists, broader durable history still incomplete. |

## Rollback Notes

- Contract addition is backward-compatible if `errorBreakdown` remains.
- If UI has issues, temporarily render the old category list under a hidden fallback while keeping backend contract.
- Do not remove persisted stats fields during rollback.
