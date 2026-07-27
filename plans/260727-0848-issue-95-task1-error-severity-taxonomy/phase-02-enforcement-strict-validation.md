---
phase: 2
title: "Enforcement + Strict Validation"
status: pending
priority: P1
effort: "8h"
dependencies: [1]
---

# Phase 2: Enforcement + Strict Validation

## Overview

Add standalone validator for `generatedGradingResponseSchema` to require rewrites + guidance for critical/major Task 1 errors. Generate Task 1 prompt error instruction section FROM the taxonomy (single source of truth). Move schema validation + Task 1 enforcement INSIDE the attempt loop for application-level retry on validation failure. Add 3 new eval metrics. Tests use fake AI output (no model calls).

**Goal**: Enforce that fresh Task 1 AI output meets the rewrite/guidance requirement and recover from validation failures via app-level retry (blocker 2 mitigation).

## Requirements

- [ ] Export `validateGeneratedGradingResponse(response, task)` from NEW file `packages/contracts/src/grading-generated-response-enforcement.ts` (NOT `grading-contracts.ts`)
- [ ] **DO NOT add `superRefine` to `generatedGradingResponseSchema`** — schema has no `essay` field; use standalone validator only
- [ ] Generate Task 1 error instruction block in prompt builder FROM taxonomy (no hardcoded second list)
- [ ] **Keep `response_format: { type: 'json_object' }` unchanged** — defer strict mode to separate issue (backward-compat + schema redesign needed)
- [ ] Call `validateGeneratedGradingResponse(response, essay.task)` in `grading.service.ts` INSIDE the attempt loop (line ~179), AFTER parse + schema validation, BEFORE alignment
- [ ] Add 3 eval metrics to `grading-eval-metrics.ts`: rewrite-presence rate, cross-criterion duplicate rate, severity stability
- [ ] Unit tests: fake AI output that passes/fails rewrite validation; Task 2 always passes; legacy errors (no severity/errorType) parse gracefully

## Architecture

### Enforcement Rules (Standalone Validator)
```
validateGeneratedGradingResponse(response, task):
  If task !== 'task1' → always pass (no-op)
  If task === 'task1':
    For each error with severity in ["critical", "major"]:
      - text (normalized) !== correction (normalized) → pass
      - else → error "Rewrite required"
      - explanation non-empty → pass
      - else → error "Guidance required"
```

### Validation Flow (Application-Level Retry)
1. AI returns response string
2. Parse as JSON
3. Schema validation: `generatedGradingResponseSchema.safeParse` (existing)
4. If schema validation fails → skip to step 8 (error handling)
5. If passes → call `validateGeneratedGradingResponse(parsed, essay.task)`
6. If enforcement validation fails → skip to step 8 (error handling)
7. If passes → align, dedupe, filter by band, persist
8. If error on attempt N < MAX_ATTEMPTS → retry (loop back to step 1)
9. If error on attempt MAX_ATTEMPTS → throw InternalServerErrorException, log with full context

**Call site**: `grading.service.ts` inside `for (let attempt = 1; ...)` loop, after schema validation succeeds, BEFORE alignment.

### Prompt Generation from Taxonomy
Old: hardcoded error instruction block in prompt
New: `buildTask1ErrorInstruction(taxonomy)` function that iterates entries and formats as markdown instruction

### Eval Metrics
1. **Rewrite-presence rate**: `(count of critical/major with correction !== text) / count of critical/major`
2. **Cross-criterion duplicate rate**: `(count of spans appearing in 2+ criteria) / total error count`
3. **Severity stability**: For same errorType in N essays, std deviation of assigned severities / total assignments

## Related Code Files

**Read (understand current):**
- `apps/api/src/grading.service.ts:100-115` — AI call + response_format, ~175-215 error processing
- `apps/api/src/grading/grading-prompt-builder.ts:244-260` — current error instruction block
- `packages/contracts/src/grading-contracts.ts:184-210` — `gradingResponseSchema`, `generatedGradingResponseSchema`
- `apps/api/src/grading-evals/grading-eval-metrics.ts` — where to add new metrics

**Modify:**
- `packages/contracts/src/grading-generated-response-enforcement.ts` (NEW file) — standalone validator
- `packages/contracts/src/index.ts` — export validator from new file
- `apps/api/src/grading/grading-prompt-builder.ts` — replace hardcoded error block with taxonomy-driven builder
- `apps/api/src/grading/grading.service.ts` — call validator inside retry loop
- `apps/api/src/grading-evals/grading-eval-metrics.ts` — add 3 new metrics

## Implementation Steps (TDD)

### Step 1: Unit tests for validation (no code yet)
Create `packages/contracts/src/grading-generated-response-enforcement.test.ts`:
- [ ] Test `validateGeneratedGradingResponse(response, 'task2')` → always passes (no enforcement)
- [ ] Test `validateGeneratedGradingResponse(response, 'task1')` with critical error: correction same as text (normalized) → throw error
- [ ] Test task1 with critical error: correction differs, non-empty explanation → pass
- [ ] Test task1 with critical error: empty explanation → throw error
- [ ] Test task1 with major error: same validations as critical
- [ ] Test task1 with minor error: no correction requirement → pass regardless
- [ ] Test task1 with low error: no correction requirement → pass regardless
- [ ] Test task1 with missing severity field → treat as "low", no enforcement needed, pass
- [ ] Test normalization: "  text  " vs "text " → treated as same (whitespace-agnostic)

### Step 2: Unit tests for prompt generation from taxonomy
Edit `apps/api/src/grading/grading-prompt-builder.test.ts`:
- [ ] Test `buildTask1ErrorInstruction(taxonomy)` returns markdown with all error types listed
- [ ] Test includes criterion mapping for each type
- [ ] Test includes default severity + descriptor anchor
- [ ] Test formatting is readable in prompt

### Step 3: Unit tests for eval metrics
Edit `apps/api/src/grading-evals/grading-eval-metrics.test.ts`:
- [ ] Test `rewritePresenceRate` with N errors, M have correction !== text
- [ ] Test `crossCriterionDuplicateRate` with duplicate spans in 2 criteria
- [ ] Test `severityStabilityScore` with multiple essays of same errorType
- [ ] Test metrics with edge cases (0 errors, 1 error, all critical, etc.)

### Step 4: Implement standalone validator module (NO superRefine on schema)
Create `packages/contracts/src/grading-generated-response-enforcement.ts`:
```typescript
export function validateGeneratedGradingResponse(
  response: unknown,
  task: 'task1' | 'task2'
): void {
  // If task === 'task1': check critical/major for rewrite + guidance
  // Else: no-op (task2 has no enforcement)
  // Throw ZodError if validation fails
}
```
- Export from `packages/contracts/src/index.ts`
- **DO NOT add superRefine to `generatedGradingResponseSchema`** (schema has no `essay` field; blocked at compile time)

### Step 5: Implement prompt builder from taxonomy
Edit `apps/api/src/grading/grading-prompt-builder.ts`:
- [ ] Import `TASK1_ERROR_TAXONOMY`
- [ ] Create `buildTask1ErrorInstruction(taxonomy)` function
- [ ] Replace hardcoded error block with function call (only for task1)
- [ ] Verify output in test

### Step 6: Add eval metrics
Edit `apps/api/src/grading-evals/grading-eval-metrics.ts`:
- [ ] Add `rewritePresenceRate(details)` function
- [ ] Add `crossCriterionDuplicateRate(details)` function
- [ ] Add `severityStabilityScore(allResults)` function
- [ ] Export in `GradingEvalModelMetrics` interface

### Step 7: Call validator inside attempt loop (Application-Level Retry)
Edit `apps/api/src/grading/grading.service.ts`:
- [ ] Import `validateGeneratedGradingResponse`
- [ ] INSIDE the retry loop (after JSON parse + schema validation): call `validateGeneratedGradingResponse(validated.data, essay.task)`
- [ ] If validation fails: throw (triggers retry on next iteration)
- [ ] **KEEP `response_format: { type: 'json_object' }` unchanged** (strict mode deferred)

### Step 8: Run tests
```bash
pnpm --filter @writebuddy/contracts test -- grading-generated-response-enforcement.test.ts
pnpm --filter @writebuddy/api test -- grading-prompt-builder.test.ts
pnpm --filter @writebuddy/api test -- grading-eval-metrics.test.ts
pnpm --filter @writebuddy/api test
pnpm run typecheck
```

## Success Criteria

- [ ] `pnpm --filter @writebuddy/api test` passes for all enforcement + prompt + eval metrics tests
- [ ] `validateGeneratedGradingResponse` correctly rejects task1 errors lacking rewrites/guidance
- [ ] `buildTask1ErrorInstruction(taxonomy)` generates markdown from taxonomy (no hardcoded copy)
- [ ] Eval metrics compute without errors on sample results
- [ ] `response_format: { type: 'json_object' }` kept unchanged (strict mode deferred)
- [ ] No type errors: `pnpm run typecheck` passes
- [ ] Backward-compat: validator gracefully handles responses without severity field

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|-----------|
| Rewrite validation too harsh (high rejection rate) | Medium | High | Monitor rejection rate in Phase 3 runtime tests; tune rules if >5% reject |
| Eval metrics computationally expensive | Low | Medium | Cache results; optimize loops for large datasets |
| Task threading into validator breaks existing code paths | Low | High | Unit test all code paths with both task1 + task2 |
| Application-level retry inside loop adds complexity | Medium | Medium | Clear error logs; add integration tests for retry scenarios |

## Rollback Plan

1. Delete `grading-generated-response-enforcement.ts` and remove export from index.ts
2. Remove validator call from `grading.service.ts` error processing
3. Revert `grading-prompt-builder.ts` error block to hardcoded version
4. Restart API
5. No data loss (validator was pre-persistence; stored results unaffected)

---

**Phase 2 is complete when**: All validation tests pass, prompt generation tested, eval metrics working, and Phase 3 can assume enforcement is in place.
