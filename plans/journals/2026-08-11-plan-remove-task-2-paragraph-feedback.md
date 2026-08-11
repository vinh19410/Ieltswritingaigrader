---
title: "Plan: remove Task 2 paragraph feedback"
date: 2026-08-11
summary: "Planned 3-layer removal of Task 2 paragraphFeedback; issue #171"
---

# Plan: remove Task 2 paragraph feedback

## Context
Planned removal of Task 2 paragraph-by-paragraph analysis (paragraphFeedback / Phân tích từng đoạn văn).

## Decision
3-layer defense: prompt omit + API strip + UI gate. Keep Task 1 PF. Keep Task 2 logicAnalysis + sentenceCorrections. No Mongo migration / schema delete.

## Artifacts
- Plan: plans/260811-2024-b-phn-tch-tng-on-vn-cho-task-2/
- Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/171 (ready to review)
- Kongming advice: GO

## Next
Cook after human review of the plan.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
