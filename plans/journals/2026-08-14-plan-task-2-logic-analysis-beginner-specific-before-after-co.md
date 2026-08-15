---
title: "Plan: Task 2 logic analysis beginner-specific + before/after comparison"
date: 2026-08-14
summary: "Planned essayQuote/whatChanged/whyClearer fields + prompt rewrite + UI comparison strip for Task 2 logicAnalysis (issue #189)"
---

# Plan: Task 2 logic analysis beginner-specific + before/after comparison

## What happened
Owner complained Task 2 "Phân tích chuỗi lập luận" feedback too general for beginners: chains abstract/unanchored, no before/after comparison when correcting student arguments. Ran /ak:plan --github --advice (fast depth + kongming checkpoint).

Scout verified: prompt rules at apps/api/src/grading/grading-prompt-builder.ts:150-172 emit generic English keyword chains with no essay anchor and no delta explanation; contract logicAnalysisItemSchema (packages/contracts/src/grading-contracts.ts:196) has 4 fields; UI 3-column card (grading-logic-analysis-section.tsx) from PR #175; sanitizer deep-walks all string leaves so new fields auto-covered; GRADING_MAX_COMPLETION_TOKENS=12000 (grading.service.ts:41).

## Decision
Kongming GO: Option B — flat VI strings whatChanged + whyClearer for before/after comparison (rejected single micro-format field and structured {before,after,explanation} as redundant with the 2 chain columns); essayQuote REQUIRED at prompt level but optional in schema (backward-compat pattern from flawType landing).

Controller override on kongming suggestion: NO hard max-length in zod (kongming suggested max 150 chars) — problem field has no max today; hard-fail risks repair-loop retries. Length bounded in prompt only (≤35 words/field, quote ≤18 words).

## Next steps
Plan at plans/260814-1418-task-2-logic-analysis-beginner-specific-before-after-comparison/, GitHub issue #189 (ready to review). 3 phases: contract+prompt (1.5h) → UI strip+i18n (1.5h) → regression (1h). Soft caution with active plan 260814-1338 (Task 1 vocabulary, different file grading-rewrite-prompt-builder.ts). Hand off: /ak:cook <plan-path>/plan.md --advice.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
