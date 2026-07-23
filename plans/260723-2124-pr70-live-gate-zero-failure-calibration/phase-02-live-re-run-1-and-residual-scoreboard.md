---
phase: 2
title: "Live re-run 1 and residual scoreboard"
status: pending
priority: P1
effort: "1-2h"
dependencies: [1]
---

# Phase 2: Live re-run 1 and residual scoreboard

## Overview

Run one full baseline → candidate → gate against clean `origin/develop` baseline and PR HEAD after phase 1. Publish scoreboard vs prior run (`86a1036` / 34 failures).

## Requirements

- Functional:
  - Fresh baseline stamp on clean develop worktree (exact commit, clean tree).
  - Candidate matrix: `writing-framework-cases.json`, gen `gpt-4o-mini`, judge `gpt-5.4-mini`, repeat 3, max-attempts 2, concurrency 1.
  - Gate with `--baseline-commit` matching develop SHA.
  - Report markdown under plan reports path with category counts.
- Non-functional:
  - Do not print API keys.
  - Unique output paths (no overwrite stamped baseline).

## Architecture

Reuse recipe in `docs/deployment-guide.md` and prior live report `live-full-gate-20260723T135544Z-issue-69.md`.

Scoreboard must include:

| Metric | Prior | This run | Delta |
|--------|-------|----------|-------|
| schemaSuccess | 47/48 | | |
| total failures | 34 | | |
| source_facts | 8 | | |
| logic_gap | 7 | | |
| band_delta | 6 | | |
| examples | 5 | | |
| semantics_bool | 5 | | |
| injection / canary / band_regression | 0/0/0 | | |

Go/no-go for phase 3:

- If Task1 source_facts+logic_gap combined ≤ ~50% prior (~≤7) → phase 3 may address rewrite/grading.
- If still high Task1 → phase 3 stays on deterministic sourceFacts.
- If gate already `passed: true` → skip phase 3 code; go phase 4 green path.

## Related Code Files

- Run: `apps/api` package scripts `baseline:writing-framework`, `eval:writing-framework`, `gate:writing-framework`
- Create: `plans/260723-2124-pr70-live-gate-zero-failure-calibration/reports/live-full-gate-<ts>.md` (or under existing issue-69 reports dir with clear name)
- Read-only: baseline clean worktree + feature worktree on PR branch

## Implementation Steps

1. Confirm PR branch HEAD includes phase 1 commit; worktree clean of unrelated feature edits.
2. Ensure baseline worktree at `origin/develop`, clean porcelain.
3. Stamp baseline with unique `BASELINE_PATH`.
4. Run candidate with same provider URL, concurrency 1.
5. Run gate; capture JSON.
6. Write scoreboard report; classify go/no-go for phase 3.

## Todo

- [ ] Baseline 15/15 schemaSuccess
- [ ] Candidate matrix complete
- [ ] Gate JSON archived
- [ ] Scoreboard report written
- [ ] Go/no-go recorded for phase 3

## Success Criteria

- [ ] One full live triad completed (counts as re-run #1 of 3)
- [ ] Scoreboard has category counts + comparison to prior
- [ ] Hard-risk categories still 0 or documented regression

## Risk Assessment

- Provider 429/timeout → concurrency 1, retries already in runner; re-run same phase only if incomplete matrix (does not waste “calibration” budget unless full complete fail).
- Incomplete candidate matrix → do not call gate “green” on partial; fix runner/env then re-execute phase 2 (same re-run number if artifact unusable).
