---
title: Task 1 overview qualitative plan
date: 2026-08-16
summary: "Plan + red-team + issue 209: Task 1 overview 2-3 câu, không số liệu"
---

# Task 1 overview qualitative plan

## What happened

Owner báo lỗi Overview Task 1 trên bài mẫu (concerts/festivals/opera) nhét `around 54%`, `just over 20%`. Request: không nêu số liệu cụ thể; chỉ max/min/trend/similarities/differences; 2–3 câu; main/important features.

`/ak-plan --github --advice` trên `develop`. Mode hard. 2 researcher + kongming khóa B (2–3 câu + lint hẹp). Red-team 3 reviewer; user apply 12 finding.

## Decision

- Generated overview 2–3 câu qualitative; đảo lock đúng 2 câu (260723#3 / 260815).
- Cấm số cụ thể; lint hẹp (`%`, `per cent`, million, hedge+digit, `N stages`); không hard `\d`.
- Grading IN: (a) không đòi numeral; (c) data ở body; không trừ TA nếu học viên để số.
- 1 PR phase 1+2; GET fail-closed không serve overview còn figure-token.
- Rewrite cache cũ stale.

## Next steps

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/209 (`ready to review`)
Plan: `plans/260816-2012-task-1-overview-qualitative-no-figures/plan.md`
Cook: `/ak:cook` plan path; giữ `--advice`. Validate optional.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
