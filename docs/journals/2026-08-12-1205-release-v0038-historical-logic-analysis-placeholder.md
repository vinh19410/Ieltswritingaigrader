# Release v0.0.38 — Historical Task 2 Logic Analysis Placeholder (develop→main)

**Date**: 2026-08-12 12:05
**Severity**: Medium
**Component**: grading (web `grading-logic-analysis-section`, i18n)
**Status**: Resolved (shipped)
**Ship mode**: official (develop → main), patch 0.0.37 → **0.0.38**, PR [#179](https://github.com/vinh19410/Ieltswritingaigrader/pull/179) (`ffc45354`)

## What Happened

Official promotion of `develop` to `main` as **v0.0.38**. Single patch: the Logic Analysis section in a graded Task 2 result now renders a localized empty-state placeholder when `logicAnalysis` is missing or empty, instead of collapsing to nothing.

Post-v0.0.36 the grading pipeline emits `logicAnalysis` under the redesigned schema (`currentLogic` / `issue` / `shouldWrite` + optional `flawType`). Every Task 2 record graded **before** that redesign has `logicAnalysis: undefined` or `[]`. The section short-circuited on missing data and rendered nothing, so a historical Task 2 timeline card had a blank slot where the logic table should sit — the card looked broken even though the rest of the grading fields were intact.

Fix: keep the section mounted for Task 2 results, but when `logicAnalysis` is missing/empty emit a single-line placeholder message ("Phân tích logic không có sẵn cho bài chấm cũ này." / EN counterpart). Post-redesign records still render the full 3-column table.

## The Brutal Truth

The v0.0.36 logic redesign shipped as an additive contract change ("no schema break, historical records still parse") — technically true, but the UI assumed every Task 2 result would have a non-empty `logicAnalysis`. It didn't. The additive-contract victory lap didn't survive first contact with real historical timelines: users opening a card graded a week earlier saw an empty gap and wondered if the app broke their old feedback. Contract-additive ≠ UI-safe when the UI conditions "render this section" on a field the old records don't have.

Nothing about this fix is clever. It is a rendered empty state that should have shipped in v0.0.36's PR the moment we decided historical Task 2 records were in scope for the redesigned view.

## Technical Details

**What shipped:**
1. `grading-logic-analysis-section.tsx`: keep the section rendered for Task 2 when `logicAnalysis` is missing/empty; emit i18n empty-state message instead of nothing.
2. `GradingResults.tsx`: call-site aligned so Task 2 always mounts the section (Task 1 unchanged).
3. `i18n/locales/{vi,en}/common.json`: new empty-state string.
4. Web test suite: 3 new test cases in `grading-logic-analysis-section.test.tsx` cover (a) post-redesign render, (b) historical `undefined`, (c) historical `[]`.

**Non-goals (kept out of scope):**
- No DB backfill / migration for historical `logicAnalysis`. The section is presentational-only; historical records stay untouched.
- No contract change. `logicAnalysis` remains optional.
- No Task 1 changes.

**Ship gates:**
- `pnpm test`: **873/873 pass** (659 API + 128 web + 86 contracts)
- `pnpm run check` (typecheck): **5/5 green**
- Pre-landing review: **0 critical** issues

## What We Tried

- Considered a DB backfill to synthesize `logicAnalysis` for historical Task 2 records — rejected: synthesizing feedback the model never produced would fabricate teaching content. A placeholder is honest.
- Considered hiding the section entirely on historical records — rejected: the card then loses a labeled row it has for every other Task 2 card, which reads as inconsistent.
- Considered a "regrade" CTA in the placeholder — deferred: out of scope for a UX-hotfix, worth its own plan.

## Root Cause Analysis

**Contract-additive did not cover UI-side existence assumptions.** The redesign shipped in v0.0.36 flipped the shape of `logicAnalysis` and the UI was written against the new shape. Because the field is *optional* on the contract, historical records without it parse cleanly — but the render path branched "have logic → table / else → return null" and there was no test for the else branch on Task 2.

**The fix belongs on the render side, not the contract side.** Historical records are what they are; the presentation layer owns "what to show when the field is empty."

## Validation

- 873/873 tests green.
- Web tests for the new empty-state path added and passing.
- Manual reasoning against pre-redesign records: section now emits a localized single-line message; post-redesign records unaffected.
- PR #179 merged with 0 critical review issues; kongming post-PR review gate cleared.

## Follow-ups

- None required for this ship. A future plan may consider a "regrade" CTA on historical Task 2 cards, but that is product scope, not a hotfix.
