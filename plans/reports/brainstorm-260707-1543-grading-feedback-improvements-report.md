---
name: brainstorm-grading-feedback-improvements
description: Brainstorm for 5 IELTS teacher feedback points on grading UI/AI behavior
metadata:
  type: project
---

# Brainstorm: Grading Feedback Improvements

**Date:** 2026-07-07  
**Branch:** develop  
**Scope:** All 5 teacher feedback points

---

## Problem Statement

IELTS teacher feedback identified 5 gaps in the current AI grading output:

1. AI copies/repeats same error across criteria or within an essay
2. Mistakes per criteria are not diverse — miss many sub-elements
3. Error explanations are brief; missing instructor-style guidance with IELTS academic alternatives
4. Rewrite section shows no per-criterion upgraded band scores or word count
5. Criteria bar color coding doesn't match the colors used in the inline errors panel

---

## Current State (Scouted)

| Layer | File | Status |
|---|---|---|
| Criterion colors | `grading-inline-error-criterion-styles.tsx` | blue=TR, purple=CC, amber=LR, red=GRA — fully built |
| Criteria sub-score bar | `grading-sub-criteria-grid.tsx` | Uses generic green/amber/red score-based colors only |
| Inline errors panel | `grading-results-inline-errors-section.tsx` | Shows: strikethrough, correction, brief explanation, category |
| Rewrite section | `grading-full-essay-rewrite-section.tsx` | Shows: essay text + collocations — no band scores, no word count |
| Rewrite prompt | `grading-rewrite-prompt-builder.ts` | Returns `fullEssayRewrite` + `topicCollocations` only |
| Grading prompt | `grading-prompt-builder.ts` | Full band descriptors present; no dedup/diversity rules |
| Contracts | `packages/contracts/src/grading-contracts.ts` | Error type: `text`, `correction`, `explanation`, `criterion`, `category` |

---

## Agreed Solution — 5 Changes

### 1. Prompt: Error deduplication
**Where:** `grading-prompt-builder.ts`  
**Change:** Add explicit rule — each unique textual span can appear in at most one criterion's error list. If a span is relevant to multiple criteria, assign it to the most dominant criterion.

### 2. Prompt: Per-criterion error diversity
**Where:** `grading-prompt-builder.ts`  
**Change:** Add diversity instruction — for each criterion, find errors that span as many distinct sub-elements as possible.
- GRA: spread across tense, subject-verb agreement, clause structure, articles, punctuation
- LR: spelling, word form, collocation, vocabulary range, register
- CC: transition misuse, paragraph focus, referencing, cohesion mechanics
- TR/TA: task coverage, position clarity, idea development, support relevance

### 3. Prompt + Contracts + UI: Instructor-style error guidance
**Where:**
- `grading-prompt-builder.ts` — add 2 new fields to each error object
- `packages/contracts/src/grading-contracts.ts` — add optional fields to error schema
- `grading-results-inline-errors-section.tsx` — render new fields

**New fields:**
```json
{
  "instructorGuidance": "Why this is wrong: [IELTS principle violated]. [Concise diagnostic]",
  "ieltsSuggestion": "Use: [alt1] / [alt2] — [brief register/style note]"
}
```
**UI display:** After existing `explanation`, add two new lines styled distinctly:
- `instructorGuidance` — amber/warning tone, italic
- `ieltsSuggestion` — green tone, shows alternatives

### 4. Prompt + Contracts + UI: Rewrite upgraded band scores + word count
**Where:**
- `grading-rewrite-prompt-builder.ts` — add to JSON response schema
- `packages/contracts/src/grading-contracts.ts` — extend rewrite response type
- `grading-full-essay-rewrite-section.tsx` — render 2×2 score grid above essay

**New rewrite JSON fields:**
```json
{
  "fullEssayRewrite": "...",
  "topicCollocations": [...],
  "upgradedBands": {
    "taskResponse": 7.0,
    "coherenceCohesion": 7.0,
    "lexicalResource": 7.5,
    "grammaticalRange": 7.0
  },
  "wordCount": 267
}
```
**UI display:** 2×2 grid above essay using same card style as `grading-sub-criteria-grid.tsx`. Score badges use criterion identity colors (blue/purple/amber/red), not score-based colors. Word count shown as subtitle.

### 5. UI: Criteria bar color coding
**Where:** `grading-sub-criteria-grid.tsx`  
**Change:** Replace `getScoreClassName()` score-based background with criterion-identity left-border using `CRITERION_STYLES`. Score badge keeps green/amber/red. Layout: `border-l-4 border-l-{color}` on each row.

**Mapping:**
```
taskResponse      → blue-400 left-border
coherenceCohesion → purple-400 left-border
lexicalResource   → amber-400 left-border
grammaticalRange  → red-400 left-border
```
Score badge retains existing score-based color (green ≥8, amber ≥6, red <6).

---

## Implementation Plan

### Files to modify (7 total)

| # | File | Change |
|---|---|---|
| 1 | `apps/api/src/grading/grading-prompt-builder.ts` | Add dedup rule + diversity rules to system prompt |
| 2 | `apps/api/src/grading/grading-rewrite-prompt-builder.ts` | Add `upgradedBands` + `wordCount` to JSON schema |
| 3 | `packages/contracts/src/grading-contracts.ts` | Add optional `instructorGuidance`, `ieltsSuggestion` to error type; add `upgradedBands`, `wordCount` to rewrite response type |
| 4 | `apps/web/src/app/components/grading-results-inline-errors-section.tsx` | Render `instructorGuidance` + `ieltsSuggestion` in `InlineErrorItem` |
| 5 | `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` | Render `upgradedBands` grid + word count above essay |
| 6 | `apps/web/src/app/components/grading-sub-criteria-grid.tsx` | Replace score-based colors with criterion-identity left-border |

No new files needed. Contracts change is backward-compatible (all new fields optional).

---

## Risks

- Prompt changes add token cost per grading request (larger error objects)
- Rewrite prompt change adds ~5-10 tokens to response schema; negligible
- `instructorGuidance` / `ieltsSuggestion` are optional → old cached results render fine without them
- `upgradedBands` / `wordCount` optional → existing cached rewrites unaffected

---

## Success Criteria

- No duplicate error spans across criteria in the same grading result
- Each criterion shows ≥3 distinct sub-element types
- Each error item in the panel shows instructor guidance + IELTS alternatives
- Rewrite card header shows 4 criterion scores + word count before essay text
- Criteria bar rows have colored left-border matching the 4 criterion tab colors
