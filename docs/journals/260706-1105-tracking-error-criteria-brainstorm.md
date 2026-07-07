---
created: 2026-07-06 11:05
topic: tracking error criteria aggregation
type: journal
---

# Tracking Error Criteria Brainstorm

## Context

User reviewed `/tracking` tab `Phân tích lỗi` and flagged that `Phân phối lỗi` plus `Danh mục lỗi` sprawl too much. They asked whether it can be grouped into only 4 criteria, even if it overlaps with `Theo tiêu chí`.

## What Happened

Scouted `/tracking` implementation and found the frontend already uses API-backed progress data from `GET /tracking/progress`. Current backend aggregation groups by free-form `errors.category`, while the grading contract already requires every inline error example to include one of the 4 IELTS criteria.

## Decision

User approved approach 2: backend-first criterion aggregation.

`Phân tích lỗi` should show errors grouped into:

- Task Response
- Coherence & Cohesion
- Lexical Resource
- Grammatical Range & Accuracy

`Theo tiêu chí` should stay focused on band score progress by criterion.

## Impact

This avoids UI-only guessing and reduces dashboard sprawl. Next implementation should update tracking contract/API aggregation and then simplify the `/tracking` error tab UI.

## References

- `plans/reports/brainstorm-260706-1105-tracking-error-criteria-aggregation-report.md`

## Unresolved Questions

None.
