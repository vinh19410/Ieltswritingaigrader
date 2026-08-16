## Branch

`develop`

## Plan

[plans/260816-2012-task-1-overview-qualitative-no-figures/plan.md](plans/260816-2012-task-1-overview-qualitative-no-figures/plan.md)

Brainstorm report: None found

Open questions: None

## Summary

Task 1 overview qualitative 2–3 câu (max/min/trend/similarities/differences), cấm số liệu cụ thể — số chỉ ở body; đồng bộ sample/guide/rewrite/grading/teaching; 1 PR phase 1+2; GET fail-closed không serve overview còn figure-token (kể cả framework version cũ).

Screenshot bài mẫu (concerts / festivals / opera) đang nhét `around 54%`, `just over 20%` vào ô Overview. Official TA không cấm số, nhưng IDP + teaching + owner yêu cầu overview không nêu số liệu.

## Scope

- Sample essay, writing guide, improved-essay rewrite, grading sweep (a)/(c), FE placeholder
- Validator: 2–3 câu + lint hẹp (`%`, `per cent`, million, hedge+digit, `N stages`)
- Bump `IELTS_WRITING_FRAMEWORK_VERSION` + `GUIDE_SCHEMA_VERSION` → `2026-08-16-v1`

## Out of scope

- Trừ TA khi học viên để số trong overview
- Force-invalidate rewrite cache cũ
- Hard digit-ban / auth GET public / prod prewarm job

## Acceptance criteria

- Sample concert/festival Overview sau gen version mới: 2–3 câu, không `%` / `just over 20`; body vẫn có số
- 1 câu fail; `around 54%` và `5 stages` fail lint; `six stages` / `1990` / `15-24` pass
- Grader không raise `INCOMPLETE_OVERVIEW` / `WEAK_OVERVIEW` chỉ vì overview thiếu numeral khi body đủ số
- Rewrite mới: overview generalize số học viên; body giữ số
- Rewrite cũ: stale — chấp nhận
- Task 2 rewrite snapshot chỉ mất dòng Task 1 shared
- GET fail gen Task 1: không serve overview còn figure-token; dirty → 503
- Focused API + web tests + typecheck xanh

## Cook note

Phase 1+2 **một PR**. Thứ tự: tách `isTask1` rewrite → guide → GUIDE bump → sample/validator → framework bump. Phase 3 sau GUIDE bump. `--advice` giữ sang cook.

## Research

- [plans/reports/researcher-2026-08-16-task1-overview-ielts-conventions.md](plans/reports/researcher-2026-08-16-task1-overview-ielts-conventions.md)
- [plans/reports/researcher-2026-08-16-task1-overview-generation-surfaces.md](plans/reports/researcher-2026-08-16-task1-overview-generation-surfaces.md)
