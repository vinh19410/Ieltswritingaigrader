---
phase: 1
title: "Taxonomy + Schema Foundation"
status: pending
priority: P1
effort: "6h"
dependencies: []
---

# Phase 1: Taxonomy + Schema Foundation

## Overview

Create the Task 1 error taxonomy module with severity enum + errorType choices. Add optional `severity` and `errorType` fields to `grammarErrorExampleSchema`. Implement server-side `criterion` derivation from `errorType` and upgrade `dedupeAlignedGrammarErrors` to prefer highest-severity errors per span. Add band-adaptive coverage filter. No model calls, no enforcement yet — pure unit tests.

**Goal**: Build the immutable taxonomy and schema foundation for all downstream phases.

## Requirements

- [ ] Create `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts` with entries: `{ code, criterion, defaultSeverity, descriptorAnchor, viLabel }`
- [ ] Add `severity` (ordered enum: critical > major > minor > low) to contracts
- [ ] Add `errorType` (optional string) to `grammarErrorExampleSchema` in `packages/contracts/src/grading-contracts.ts`
- [ ] Export `deriveErrorCriterion(errorType: string): InlineErrorCriterion` from taxonomy
- [ ] Upgrade `dedupeAlignedGrammarErrors` to keep highest-severity per span (need read `grading-error-normalization.ts` and `.test.ts` first to understand current behavior)
- [ ] Implement `filterErrorsByBand(errors, overallBand)` helper that filters to critical+major only when `overallBand <= 6.0`
- [ ] Unit tests: taxonomy coverage, derivation, deduplication, filtering — all edge cases

## Architecture

### Data Model
```
Taxonomy entry:
{
  code: "SVA" | "TENSE" | ... (errorType key)
  criterion: "grammaticalRange" | "lexicalResource" | ...
  defaultSeverity: "critical" | "major" | "minor" | "low"
  descriptorAnchor: "Band X: [descriptor phrase]"
  viLabel: "Vietnamese explanation"
}

Severity ordering: critical (0) > major (1) > minor (2) > low (3)
```

### Derivation Logic
- Each `errorType` in AI response maps to exactly one criterion (no ambiguity)
- Server derives `criterion` from `errorType` via taxonomy lookup
- AI `criterion` field is ignored (defensive; trust taxonomy only)
- Missing `errorType` in AI output → error is rejected by schema validation in Phase 2

### Band-Adaptive Filter
- Runs in `grading.service.ts` after schema validation, before persistence
- Input: `errors[]` + `overallBand` (already computed)
- Output: filtered `errors[]`
- Rule: `overallBand <= 6.0` → keep only `critical` + `major`; else → keep all 4 levels

## Related Code Files

**Read (understand current state):**
- `packages/contracts/src/grading-contracts.ts:92-99` — `grammarErrorExampleSchema` current fields
- `apps/api/src/grading/grading-error-normalization.ts` — `dedupeAlignedGrammarErrors` current implementation
- `apps/api/src/grading/grading-error-normalization.test.ts` — existing tests
- `packages/contracts/src/grading-contracts.ts:83-88` — `inlineErrorCriterionSchema` enum values
- `apps/api/src/grading/grading.service.ts:175-215` — error processing pipeline (alignment, dedupe, build result)

**Create:**
- `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts` — new taxonomy module

**Modify:**
- `packages/contracts/src/grading-contracts.ts` — add `severity` enum + `errorType` optional field
- `apps/api/src/grading/grading-error-normalization.ts` — upgrade dedupe logic + add filter
- `apps/api/src/grading/grading-error-normalization.test.ts` — add test coverage

## Implementation Steps (TDD)

### Step 1: Unit tests for taxonomy module (no code yet)
Create `apps/api/src/ielts-writing-framework/task1-error-taxonomy.test.ts`:
- [ ] Test taxonomy exports all required entries (code, criterion, defaultSeverity, descriptorAnchor, viLabel)
- [ ] Test taxonomy has entries for ~8-12 error types (e.g., SVA, TENSE, ARTICLE, WORD_ORDER, PREPOSITION, SPELLING, WORD_CHOICE, COLLOCATION)
- [ ] Test each criterion appears (gramm Range, lexicalResource, coherenceCohesion, taskResponse)
- [ ] Test severity ordering: critical (0) < major (1) < minor (2) < low (3)
- [ ] Test `deriveErrorCriterion("SVA")` returns "grammaticalRange" (or specific criterion per taxonomy)
- [ ] Test `deriveErrorCriterion("UNKNOWN")` throws/returns null (defensive)

### Step 2: Unit tests for derivation + dedupe upgrade + band filter
Edit `apps/api/src/grading/grading-error-normalization.test.ts`:
- [ ] **BAND FILTER** (Important #4): Specify exact call sequence in grading.service.ts: schema validation → alignment → [**filter by band**] → dedupe → build result
- [ ] Test dedupe still removes duplicate spans within a category
- [ ] Test dedupe now prefers highest-severity when multiple examples of same span exist
- [ ] **SEVERITY OPTIONAL** (Important #7): Test dedupe handles `severity` field optional (legacy, because old results lack it). For dedupe ranking only, a missing severity ranks LAST (an entry that has a severity wins the span). Missing severity is NEVER coerced to `low` for the band filter — see the band-filter rule below.
- [ ] Test `filterErrorsByBand(errors, 5.5)` returns only critical+major
- [ ] Test `filterErrorsByBand(errors, 6.5)` returns all 4 levels
- [ ] Test `filterErrorsByBand(errors, 6.0)` returns only critical+major (boundary: <= 6.0)
- [ ] Test `filterErrorsByBand(errors, 6.1)` returns all 4 levels (boundary: > 6.0)
- [ ] Test filter with empty errors → empty
- [ ] **BAND FILTER WITH NO KEEPERS** (Important #4): Test filter with no critical/major at band 5.5 → empty array (learning: errors may all be filtered out)
- [ ] **LEGACY BACKWARD-COMPAT** (Important #7): Test parse of legacy error JSON (no severity, no errorType fields) through `gradingResponseSchema` AND through `sharedGradingResultSchema.strict()` → both succeed
- [ ] **NO SEVERITY ALWAYS KEPT** (Important #4): Test error with NO `severity` field at band 5.5 → MUST be KEPT. Rationale: the band filter drops only errors *known* to be `minor`/`low`. Absent severity is unknown, not low. Coercing absent → `low` would delete every error for band ≤6.0 learners in Phase 1, where `severity` is optional and the prompt does not yet emit it — a total loss of feedback. Same reasoning protects any legacy result that reaches the filter.
- [ ] **ERROR CRITERION DERIVATION** (Important #5): Test `deriveErrorCriterion("TENSE")` → returns mapped criterion; Test missing `errorType` → `criterion` stays from model-provided value (not overwritten with default); Test `errorType` present → derives criterion from taxonomy (overrides model-provided)

### Step 3: Implement taxonomy module
Create `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts`:
- Hardcode the 8-12 core error types (research from IELTS grading rubric + common LLM mistakes)
- Export `TASK1_ERROR_TAXONOMY` as readonly array
- Export `deriveErrorCriterion(errorType: string)` function
- Export `getDefaultSeverity(errorType: string)` function

### Step 4: Add schema fields
Edit `packages/contracts/src/grading-contracts.ts`:
- Add `severity` ordered enum (critical, major, minor, low) before line 92
- Add `errorType` optional string field to `grammarErrorExampleSchema` (line 92-99)
- Verify schema changes don't break existing exports

### Step 5: Upgrade dedupe + add filter
Edit `apps/api/src/grading/grading-error-normalization.ts`:
- Upgrade `dedupeAlignedGrammarErrors` to track severity per span
- If span seen before with lower severity, replace; else filter out
- Export `filterErrorsByBand(errors: GrammarError[], overallBand: number)` function
- Handle `severity` field gracefully (optional, default to "low" if absent)

### Step 6: Run tests
```bash
# Run unit tests for taxonomy + dedupe
pnpm --filter @writebuddy/api test -- apps/api/src/ielts-writing-framework/task1-error-taxonomy.test.ts

pnpm --filter @writebuddy/api test -- apps/api/src/grading/grading-error-normalization.test.ts

# Run all API unit tests to ensure no regression
pnpm --filter @writebuddy/api test
```

### Step 7: Export from index
Edit `packages/contracts/src/index.ts`:
- Export severity enum
- Export `deriveErrorCriterion` (or equivalent function from api module)

## Success Criteria

- [ ] `pnpm --filter @writebuddy/api test` passes for taxonomy + dedupe tests
- [ ] Taxonomy module exports all entries with required fields
- [ ] `deriveErrorCriterion` maps all registered error types correctly
- [ ] Dedupe prefers highest severity per span (verified in test)
- [ ] Band filter correctly splits at 6.0 / 6.1 boundary
- [ ] Schema validation allows new `severity` + `errorType` optional fields
- [ ] No type errors: `pnpm run typecheck` passes
- [ ] Backward-compat verified: old results without severity/errorType still parse via schema

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|-----------|
| Taxonomy incomplete (missing error types) | Medium | Medium | Scout IELTS rubric + prior LLM outputs; expand post-merge if needed |
| Schema change breaks read of old results | Low | High | Make new fields `.optional()` on read schema; test with sample old data |
| Dedupe logic becomes complex | Medium | Medium | Keep it simple: flat scan, track severity per span, highest wins |
| Filter edge case at 6.0 / 6.1 boundary | Low | Low | Unit tests cover both sides of boundary |

## Rollback Plan

1. Revert `packages/contracts/src/grading-contracts.ts` to before severity/errorType addition
2. Revert `apps/api/src/grading/grading-error-normalization.ts` to original dedupe
3. Delete `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts`
4. Restart grading service
5. Old results continue to render (no schema breaking changes were made to read schema)

---

**Phase 1 is complete when**: All tests pass, no new warnings, schema validates both old and new results, and Phase 2 can assume taxonomy + derivation are correct.