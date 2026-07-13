---
phase: 1
title: "Dependency Realignment And Baseline"
status: completed
priority: P1
effort: "1h"
dependencies: []
externalDependency: github-pr-27@cadf68d2f8c17f56a5bc1ea1c28c47f793624131
---

# Phase 1: Dependency Realignment And Baseline

## Context Links

- [Plan](./plan.md)
- [Epic #22](https://github.com/vinh19410/Ieltswritingaigrader/issues/22)
- [Dependency #23](https://github.com/vinh19410/Ieltswritingaigrader/issues/23)
- [Issue #25](https://github.com/vinh19410/Ieltswritingaigrader/issues/25)

## Overview

Open the implementation gate only after #23 supplies a ready PR head. Realign #25 to that exact commit, inspect overlapping score/rewrite changes, and establish a green baseline before writing failing #25 tests.

## Requirements

- Functional: #25 HEAD contains the exact PR #23 head SHA before source edits.
- Non-functional: never rewrite user changes in the dirty primary checkout; recreate this isolated worktree if safer than rebasing.
- Compatibility: retain #23 integer generated criteria, backend-derived overall scores, and legacy half-band readability.

## Architecture And Dependency Map

```text
PR #23 exact head SHA
  -> #25 isolated branch/worktree
  -> baseline contracts/API/web checks
  -> RED tests for paragraph structure
```

Overlapping files to re-read after realignment: `grading-rewrite-prompt-builder.ts`, `grading-generated-rewrite-response.ts`, `grading-rewrite.service.ts`, `grading-rewrite-score-metadata.ts`, `grading-contracts.ts`, and rewrite score tests.

## Related Code Files

- Read after realignment: `apps/api/src/grading/grading-rewrite-prompt-builder.ts`
- Read after realignment: `apps/api/src/grading/grading-generated-rewrite-response.ts`
- Read after realignment: `apps/api/src/grading/grading-rewrite.service.ts`
- Read after realignment: `apps/api/src/grading/grading-rewrite-score-metadata.ts`
- Read after realignment: `packages/contracts/src/grading-contracts.ts`
- Read after realignment: `apps/api/src/grading/grading-rewrite.service.test.ts`

## Implementation Steps

1. Query issue/PR #23 and capture PR URL, head branch, exact head SHA, base branch, and terminal checks.
2. `git fetch` the exact head; recreate or realign the #25 branch/worktree on that SHA without touching the dirty primary checkout.
3. Prove ancestry with `git merge-base --is-ancestor <pr23-sha> HEAD` and record the SHA in the implementation report.
4. Inspect #23 diff in every overlapping rewrite/score file; update this plan only if file/symbol names changed, never reverse #22 decisions.
5. Run the narrow baseline: contracts build, API grading tests, root typecheck. Stop on dependency-originated failures.

## Tests Before

- No #25 tests before ancestry proof.
- Baseline existing rewrite-score and cache tests on the #23 head.

## Refactor

- None. This phase changes branch/base state only.

## Tests After

- Confirm clean isolated worktree and no implementation diff.

## Regression Gate

```bash
git merge-base --is-ancestor <pr23-sha> HEAD
pnpm --filter @writebuddy/contracts build
pnpm --filter @writebuddy/api test:grading
pnpm run typecheck
```

## Todo

- [x] PR #23 head SHA available and checks terminal.
- [x] #25 realigned/recreated on exact SHA.
- [x] Ancestry proof and green baseline captured.

## Success Criteria

- [x] Implementation gate opens only after exact #23 ancestry is proven.
- [x] No user work or scoring contract is overwritten.

## Risk Assessment

- Wrong base silently restores half-band generated scores. Mitigation: exact SHA plus ancestry proof and diff re-read.
- Rebasing a dirty checkout loses user changes. Mitigation: operate only in isolated worktree; recreate when uncertain.

## Unresolved Questions

None.
