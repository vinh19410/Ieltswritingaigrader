---
date: 2026-07-04
session: inline-errors-criterion-navigation
---

# Journal: 2026-07-04 - Inline Errors Criterion Navigation

## Context

Brainstormed a result feedback UI change: inline errors must show which IELTS criterion they affect, each criterion needs its own color, and the four criteria should move into the current inline error panel position.

## What Happened

- Scouted the repo before design, per brainstorm workflow.
- Confirmed current inline error schema lacks criterion data; UI only has free-form `category`.
- Confirmed prior inline-error plan filters to matched essay annotations only.
- User approved full scope: normal results, saved submission history, and Full Test.
- User approved schema-source criterion data, not frontend guessing.
- Wrote brainstorm report: `plans/reports/brainstorm-260704-1653-inline-errors-criterion-color-navigation-report.md`.

## Decisions Made

| Decision | Rationale | Impact |
| --- | --- | --- |
| Add `criterion` to inline error examples | Avoid fake precision from category heuristics | Shared contract, prompt, persistence, UI all change |
| Replace inline error panel with criterion navigator | Matches requested layout and makes criteria first-class | Web result grid changes |
| Include Full Test | User explicitly requested it | Need pass/store each task essay content for result rendering |
| Use `/ck:plan --tdd` next | Contract plus Full Test state changes need regression coverage | Plan should start with tests/contract validation |

## Next Steps

- Create implementation plan from the brainstorm report.
- Keep quote alignment strict and matched-only inline display.
- Verify old saved results degrade safely when criterion is missing.

## Unresolved Questions

None.
