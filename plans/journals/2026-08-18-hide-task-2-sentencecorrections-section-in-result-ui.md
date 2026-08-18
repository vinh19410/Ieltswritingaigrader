---
title: Hide Task 2 sentenceCorrections section in result UI
date: 2026-08-18
summary: "Gate GradingSentenceCorrectionsSection behind question task !== task2 (1-file UI change); data still generated and feeds fullEssayRewrite"
---

# Hide Task 2 sentenceCorrections section in result UI

## What happened
- User request: hide the "Sửa lỗi theo câu" (sentenceCorrections) block on Task 2 grading results.
- Scout facts: sentenceCorrections is Task-2-only data (apps/api/src/grading/grading-prompt-builder.ts ~594); the section renders in exactly one place — apps/web/src/app/components/GradingResults.tsx — shared by live results, submission detail, admin detail, shared view, Full Test panels; all call sites pass question.task; the persisted data feeds fullEssayRewrite generation (grading-rewrite.service.ts), which already realizes the sentence rewrites.
- Change: wrapped the render in `{question?.task !== "task2" && ...}` — the same fail-open idiom already used for the paragraphFeedback gate directly below — and updated both adjacent comments; added one sentence to docs/system-architecture.md noting the Task 2 UI now renders only logicAnalysis of the two tables.
- Verification: web typecheck PASS; apps/web unit tests 202/202 PASS; code-reviewer verified all 5 call sites, no public-contract change, no layout regression (flex column, col-span inert); kongming advisory checkpoint returned GO.

## Decision
- Display suppression at the single shared render point, not deletion: component + i18n keys (grading.sentenceCorrections.*) stay so re-enabling is trivial, and the data keeps flowing to the full-essay rewrite — the standalone table is redundant noise on Task 2 because the rewrite already realizes its rewrites.

## Next steps
- Optional, separate scope only: if the hide becomes permanent, delete GradingSentenceCorrectionsSection + its i18n keys; add a small render test for GradingResults (none exists today — pre-existing coverage gap).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
