---
title: "Phase 1: Taxonomy COMPARISON_STRUCTURE + doc"
status: todo
---

# Phase 1: Taxonomy COMPARISON_STRUCTURE + doc

## Overview

Add a first-class taxonomy code `COMPARISON_STRUCTURE` so the exam's central error type ("prefer/rather X to Y", "X times as many", "compared with") is classified explicitly instead of falling into `OTHER` (low severity). Because `buildTask1ErrorInstruction()` renders the taxonomy array as the single source of truth (`grading-prompt-builder.ts:163-195`) and `errorType` is a free string in contracts (`grading-contracts.ts:103` → `z.string().optional()`), a single array entry propagates to the prompt, server-side criterion derivation, and severity fill with NO schema/contract change.

## Files

- Modify: `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts` (array `TASK1_ERROR_TAXONOMY`, insert before `OTHER` escape hatch at line ~141)
- Modify: `apps/api/src/ielts-writing-framework/task1-error-taxonomy.test.ts` (add targeted cases)
- Modify: `docs/task1-error-taxonomy.md` (error-types table, line ~52)

Read-only context: `apps/api/src/grading/grading-prompt-builder.ts:2,163-195` (renderer, do NOT edit here — Phase 2 owns this file).

## Tests first (TDD)

Add to `apps/api/src/ielts-writing-framework/task1-error-taxonomy.test.ts`:

1. In `describe('TASK1_ERROR_TAXONOMY')`, add:
   - `it('includes COMPARISON_STRUCTURE mapped to grammaticalRange with major severity')` — find entry by code, assert `criterion === 'grammaticalRange'` and `defaultSeverity === 'major'`, and `descriptorAnchor.includes('Band')`.
2. In `describe('deriveErrorCriterion')`, extend the `testCases` array (line ~118) with `{ code: 'COMPARISON_STRUCTURE', expectedCriterion: 'grammaticalRange' }`.
3. In `describe('getDefaultSeverity')`, add `it('returns major for COMPARISON_STRUCTURE')` → `assert.equal(getDefaultSeverity('COMPARISON_STRUCTURE'), 'major')`.

Prompt-render assertion lives in Phase 2's file but is Phase-1-caused; to keep file ownership clean, add it to the **taxonomy** test via the renderer import instead:
4. Add `it('renders COMPARISON_STRUCTURE into the Task 1 error instruction')` — import `buildGradingPrompt` from `../grading/grading-prompt-builder`, build a `task1` prompt, assert `system.includes('COMPARISON_STRUCTURE')` and that it appears under the `## grammaticalRange` heading (mirror the existing `grading-prompt-builder.test.ts` heading-locality check).

Existing generic tests already cover the new entry for free (unique codes, SCREAMING_SNAKE_CASE `/^[A-Z_]+$/`, valid criterion, valid severity, non-empty fields, `descriptorAnchor` contains "Band") — run them to confirm the entry is well-formed.

Run (expect new cases RED): `pnpm --filter @writebuddy/api test`

## Implementation steps

1. In `task1-error-taxonomy.ts`, under the `// Grammatical Range errors` group (after `WORD_ORDER`, before the `// Lexical Resource errors` comment at line ~68), insert:
   ```ts
   {
     code: 'COMPARISON_STRUCTURE',
     criterion: 'grammaticalRange',
     defaultSeverity: 'major',
     descriptorAnchor: 'Band 6: "makes some errors in grammar and punctuation but they rarely reduce communication"',
     viLabel: 'Lỗi cấu trúc so sánh',
   },
   ```
   Descriptor text: instruct classification of faulty comparative/superlative and preference structures — "prefer/rather X to Y", "X times as many", "compared with", "the same as". (Keep the anchor as a real band-descriptor quote so `descriptorAnchor.includes('Band')` passes; put the coverage hint in `viLabel`/doc, not the anchor, to match existing entries' shape.)
2. Update `docs/task1-error-taxonomy.md` error-types table (line ~52, insert row after `WORD_ORDER`):
   `| COMPARISON_STRUCTURE | grammaticalRange | major | Lỗi cấu trúc so sánh | Band 6 grammar accuracy (comparative/preference structures) |`
3. Do NOT touch the prompt builder, contracts, or normalization — they consume the array automatically.

## Success criteria (verifiable)

- [ ] `TASK1_ERROR_TAXONOMY.find(e => e.code === 'COMPARISON_STRUCTURE')` → `{criterion:'grammaticalRange', defaultSeverity:'major'}`.
- [ ] `deriveErrorCriterion('COMPARISON_STRUCTURE') === 'grammaticalRange'`; `getDefaultSeverity('COMPARISON_STRUCTURE') === 'major'`.
- [ ] `buildGradingPrompt('task1',...).system` contains `COMPARISON_STRUCTURE` under `## grammaticalRange`; `buildGradingPrompt('task2',...).system` does NOT contain it (existing `grading-prompt-builder.test.ts` "task 2 isolation" stays green).
- [ ] Taxonomy count 18 + OTHER (was 17 + OTHER); all existing taxonomy tests + `grading-prompt-builder.test.ts` "carries every taxonomy entry" pass unchanged (that test iterates the array, so it auto-covers the new code).
- [ ] `docs/task1-error-taxonomy.md` table has the new row.
- [ ] `pnpm --filter @writebuddy/api test` + `pnpm --filter @writebuddy/api typecheck` pass.

## Risk & rollback

- Risk (Low×Med): severity distribution shift changes band-adaptive filtering (`≤6.0 keeps critical+major`, doc line 27-31). `major` means the new type IS kept at low bands — intended (this is a real, kept error). Mitigation: Phase 4 calibration confirms MAE not worsened.
- Risk (Low×Low): a stored historical result could theoretically carry the string later; `gradingResponseSchema` re-read is unaffected (free string). No migration needed.
- Rollback: remove the single array entry + the doc row + the added test cases. No dependents to unwind (renderer iterates dynamically).
