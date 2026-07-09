---
title: "Grading Feedback UX Enhancement"
description: "Improve grading result UX: smarter improved essay preserving student ideas, 10 topic collocations, merged errors+criteria, deeper per-criterion advice, specific strength callouts"
status: pending
priority: P1
branch: "develop"
tags: ["grading", "feedback", "ux", "prompt"]
blockedBy: [260708-2033-grading-ux-device-guard-rewrite-score]
blocks: []
created: "2026-07-05T11:37:09.540Z"
createdBy: "ck:plan"
source: skill
---

# Grading Feedback UX Enhancement

> Superseded for overlapping grading feedback UX work by `260708-2033-grading-ux-device-guard-rewrite-score`.

## Overview

Six UX improvements to the grading result experience targeting Vietnamese IELTS learners. Changes span AI prompt → contract → frontend UI and must be implemented in phase order.

## Problem Statement

1. **Improved essay** ignores student's original ideas — rewrites can switch the student's position/arguments entirely.
2. **Collocations** (10 items) come from the rewrite but aren't framed as topic vocabulary; no phonetic shown at a glance.
3. **Errors section** and **4-criteria feedback** are separate cards — students must cross-reference.
4. **Per-criterion feedback** (`strengths`, `weaknesses`, `suggestions`) is generic with no concrete sentence-level evidence.
5. No "strength highlight" — students don't see which exact sentences are strong or how to upgrade them.
6. Suggestions don't link back to the essay → students can't act on them.

## Acceptance Criteria

- [ ] Improved essay preserves student's original idea direction; corrects only flawed reasoning, not position
- [ ] 10 collocations are topic-related vocabulary, each with Vietnamese meaning + phonetic
- [ ] Inline errors rendered inside each criterion tab, not as a separate standalone card
- [ ] Each criterion tab: band score + description + strengths WITH exact essay quotes + upgrade hint + weaknesses WITH quotes + concrete suggestions with rewrite examples + errors for that criterion
- [ ] Strengths identify specific good sentences and state whether/how to upgrade further
- [ ] No vague suggestions — all must reference essay-specific patterns

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Prompt Enhancement](./phase-01-prompt-enhancement.md) | Pending |
| 2 | [Contract & API](./phase-02-contract-api.md) | Pending |
| 3 | [Frontend Feedback UI](./phase-03-frontend-feedback-ui.md) | Pending |

## Dependencies

Phases run sequentially. Phase 2 depends on Phase 1 prompt output shape. Phase 3 depends on Phase 2 contract shape.

## Validation Log

### Verification Results
- Claims checked: 8
- Verified: 7 | Failed: 0 | Unverified: 1
- Tier: Standard (3 phases)
- Verified: `InlineErrorsSection` exists at `GradingResults.tsx:78` ✓; `grading-results-inline-errors-section.tsx` exports `InlineErrorsSection` with `EssayAnnotationItem`/`EssayAnnotationModel` props ✓; `grading-rewrite.service.ts` uses `collocations` key (rename target confirmed) ✓; `api-client.ts` `collocations` usage is collocation-suggestions endpoint (different feature, no clash) ✓; `CriteriaTabsSection` in `grading-results-score-sections.tsx` takes only `result` prop (new props needed) ✓; `criteriaScoreSchema.strengths` is `z.array(z.string())` (change target confirmed) ✓; `gradingRewriteResponseSchema` uses `collocations` key ✓
- Unverified: whether `grading.service.ts` does any post-parse mapping of `strengths`/`suggestions` arrays (needs check during implementation)

### Validation Decisions

| # | Question | Decision |
|---|----------|----------|
| 1 | Old persisted records backward compat | Use `z.union([strengthItemSchema, z.string()])` arrays during rollout; type guard in frontend renders old strings as-is. Tighten after old results expire. |
| 2 | Error discoverability after removing standalone InlineErrorsSection | Add error count badge on each tab trigger (e.g. "Task Response (3)"). Only show when count > 0. |
| 3 | 4-paragraph enforcement in rewrite | Validate at runtime in `grading-rewrite.service.ts`: count blank-line paragraphs, retry once if count ≠ 4, log warning if retry also fails. |

### Whole-Plan Consistency Sweep

- Phase 1 risk note updated: 4-para enforcement now validated at runtime in `grading-rewrite.service.ts` ✓
- Phase 2 risk note updated: backward compat strategy changed from `.optional()` to `z.union([..., z.string()])` ✓
- Phase 3 risk note updated: error count badge on tab triggers now required (not optional) ✓
- No stale field names, contradictions, or orphaned references found across plan files ✓
