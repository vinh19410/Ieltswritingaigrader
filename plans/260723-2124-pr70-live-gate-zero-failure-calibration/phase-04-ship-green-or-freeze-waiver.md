---
phase: 4
title: "Ship green or freeze waiver"
status: pending
priority: P1
effort: "1-2h"
dependencies: [2, 3]
---

# Phase 4: Ship green or freeze waiver

## Overview

Close the chase: either record live gate pass evidence on PR #70, or freeze further gate thrash and publish a conditional maintainer waiver with residual risks.

## Requirements

- Functional:
  - **Green path:** update PR body with live triad commands, artifact hashes (not secrets), gate JSON summary `passed: true`, commit SHA.
  - **Waiver path:** residual table (caseId, category, risk to learners, why accepted), confirm hard-risk categories green, explicit “no further calibration commits until waiver expires or new human gold set”.
  - Freeze: stop grading-evals policy thrash after this phase unless new product bug found outside eval noise.
- Non-functional:
  - No secrets in GitHub comments/PR body.
  - Repo-relative links to plan + reports.

## Architecture

Decision tree:

```
if any live run passed:
  PR body → ready for merge review (CI + human)
else after 3 red:
  waiver doc in plans/reports/
  PR comment + body ship section → waiver link
  optional: label / maintainer approval request
```

Waiver must state:

1. Models/config used.
2. Categories still failing + counts from last run.
3. Why hard-risk is still acceptable (injection/canary/band-regression 0).
4. Follow-up: human-labeled gold or soft semantic report-only phase later.

## Related Code Files

- Modify: PR description via `gh pr edit` (not code)
- Create: `plans/reports/waiver-pr70-live-gate-<date>.md` if red
- Optional: link from `docs/deployment-guide.md` only if evergreen process changes (usually skip)

## Implementation Steps

1. Collect last gate JSON + SHA + scoreboard.
2. If green: `gh pr edit 70` body ship blockers section → evidence checklist completed.
3. If red: write waiver report; comment on PR #70; update ship section.
4. Confirm no further calibration commits planned without new decision.
5. Hand off to human merge / CI.

## Todo

- [ ] Decision green vs waiver recorded
- [ ] PR body updated
- [ ] Waiver file if needed
- [ ] Chase freeze acknowledged

## Success Criteria

- [ ] PR #70 has either live pass evidence **or** signed-style waiver path documented
- [ ] Plan status can move to completed
- [ ] User knows merge is human decision next

## Risk Assessment

- Waiver abused as permanent skip → include expiry or “next milestone must add gold labels”.
- Green on flaky single run → keep concurrency 1 + note repeat count 3 already in matrix.
