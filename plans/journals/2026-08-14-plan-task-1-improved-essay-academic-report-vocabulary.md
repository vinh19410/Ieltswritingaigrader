---
title: "Plan: Task 1 improved-essay academic report vocabulary"
date: 2026-08-14
summary: Prompt-only plan steering Task 1 topicCollocations to selective academic comparison/report language
---

# Plan: Task 1 improved-essay academic report vocabulary

## What happened
- Owner request: Task 1 improved-essay suggested vocabulary must be selective, academic, comparison/report language.
- Root cause: `buildFullEssayRewritePrompt()` (apps/api/src/grading/grading-rewrite-prompt-builder.ts:249 + user rules ~line 313) uses one UNIFIED collocation instruction for both tasks that prioritizes "topic-specific (not just general academic)" — actively pushing Task 1 away from academic report language.
- Plan created: plans/260814-1338-task-1-improved-essay-academic-report-vocabulary/ (2 phases, prompt-only; GitHub issue #188, label ready to review).
- Kongming advisory (--advice): GO x2 checkpoints. Accepted: unified Task 1 block with type-aware hint lines (chart/map/process, mirroring buildGenerationRules) + mandatory lexicon-consistency line. Rejected as out-of-scope: semantic/loose-match fallback for verbatim validation (contract behavior change not requested).

## Decision
- Because each of 10 collocations must appear verbatim in returned paragraphs (improved-essay-collocation-alignment.ts), collocation guidance alone would force verbatim-mismatch repair loops — the Task 1 rewrite body itself must be told to use the academic report language.
- Task 2 output asserted byte-identical; contracts/validation/UI untouched.
- Planner corrected 2 controller premises: repo test runner is node:test via tsx (not vitest); in-progress plan 260728-1435 edits disjoint regions of the same file (re-run grading tests after whichever merges second).

## Next steps
- Human review of issue #188, then /ak:cook plans/260814-1338-task-1-improved-essay-academic-report-vocabulary/plan.md
- Post-deploy: monitor collocation-mismatch repair rate; >~10-15% → iterate prompt wording (not validation)

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
