---
date: 2026-07-04
session: inline-errors-criterion-plan
---

# Journal: 2026-07-04 - Inline Errors Criterion Plan

## Context

Created a TDD implementation plan from the approved brainstorm for criterion-aware inline errors in grading results.

## What Happened

- Used `ck plan create` to scaffold `plans/260704-1706-inline-errors-criterion-color-navigation/`.
- Filled `plan.md` plus five phase files.
- Planned contract/prompt first, then backend replay, UI navigator, Full Test essay-content plumbing, and final validation/docs.
- Updated `plans/260628-1940-grading-results-section-grid-redesign/plan.md` so its final verification waits for this new navigator plan.

## Decisions Made

| Decision | Rationale | Impact |
| --- | --- | --- |
| Use TDD phase structure | Shared contract + prompt + Full Test state are regression-prone | Each phase starts with focused tests before refactor |
| Keep new AI criterion required | Avoid frontend guessing and fake precision | New grading output must include criterion per inline error |
| Handle old saved rows defensively | Existing persisted examples may lack criterion | UI/replay fallback must not crash |
| Include Full Test state plumbing | User explicitly approved Full Test scope | Store display-safe essay content per task for result rendering |

## Next Steps

- Review the plan.
- Run `/ck:plan validate` if you want a critical interview before implementation.
- Or run `/ck:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260704-1706-inline-errors-criterion-color-navigation/plan.md --tdd`.

## Unresolved Questions

None.
