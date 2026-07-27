---
phase: 3
title: "Runtime Hardening + Model Hook"
status: pending
priority: P1
effort: "3h"
dependencies: [2]
---

# Phase 3: Runtime Hardening + Model Hook

## Overview

Add `OPENAI_MODEL_TASK1` env hook defaulting to `OPENAI_MODEL`. Raise timeout 60s → 120s and max-retries 0 → 1 in `grading-openai-runtime.ts`. Thread task into model selection in `grading.service.ts`. Update test expectations. No model calls — integration test with mocked OpenAI client.

**Goal**: Harden Task 1 runtime with increased timeout and recovery margin; allow ops to swap models via env.

## Requirements

- [ ] Add `OPENAI_MODEL_TASK1` env var hook (optional) that defaults to resolved `OPENAI_MODEL`
- [ ] Raise `GRADING_OPENAI_TIMEOUT_MS` from 60000ms to 120000ms (line 3, `grading-openai-runtime.ts`)
- [ ] Raise `GRADING_OPENAI_MAX_RETRIES` from 0 to 1 (line 4, `grading-openai-runtime.ts`) — scope: transport errors only (verified: OpenAI SDK docs; schema rejections return HTTP 200)
- [ ] Raise `GRADING_OPENAI_MAX_ATTEMPTS` from 1 to 2 (1 initial + 1 retry on validation failure)
- [ ] **CRITICAL**: Move schema validation + Task 1 enforcement INSIDE the attempt loop (grading.service.ts line ~102-136), so validation failure triggers one more model call before final throw
- [ ] Thread task into model selection: `resolveModelForTask(task, configService)` function (grading.service.ts line ~105, where `model: this.model`)
- [ ] Update `grading-result-persistence.spec.ts` test expectations to verify new constants
- [ ] **UPSTREAM TIMEOUT CHECK** (blocker 2 mitigation): Verify no server-level timeout exists in `apps/api/src/main.ts`, Dockerfile, docker-compose.yml, or deploy workflow that would interrupt a 240s max (2 × 120s) request. If found, reduce per-attempt timeout to fit. **Finding: No upstream limit identified; 120s per attempt is safe.**
- [ ] Integration test: mock AI call, verify timeout/retry behavior inside loop, no actual API calls

## Architecture

### Model Resolution
```typescript
function resolveModelForTask(task: 'task1' | 'task2', configService: ConfigService): string {
  if (task === 'task1') {
    return configService.get('OPENAI_MODEL_TASK1') 
      || configService.get('OPENAI_MODEL', 'gpt-4o-mini');
  }
  return configService.get('OPENAI_MODEL', 'gpt-4o-mini');
}

// At grading.service.ts AI call site (line ~105):
const model = resolveModelForTask(essay.task, this.configService);
const response = await this.openai.chat.completions.create({
  model: model,  // <-- thread resolved model here
  ...
});
```

### Retry Strategy with Validation Inside Loop (Blocker 2 Mitigation)
**CRITICAL**: Schema validation + Task 1 enforcement moved INSIDE attempt loop:
```
for (let attempt = 1; attempt <= GRADING_OPENAI_MAX_ATTEMPTS; attempt++) {
  try {
    // Step 1: Make AI call
    const response = await this.openai.chat.completions.create({...});
    const aiText = response.choices[0]?.message?.content ?? '';
    
    // Step 2: Parse JSON
    const parsed = JSON.parse(aiText);
    
    // Step 3: Schema validation (MOVED INSIDE LOOP)
    const validated = generatedGradingResponseSchema.safeParse(parsed);
    if (!validated.success) {
      throw new ValidationError(validated.error.message);  // Trigger retry
    }
    
    // Step 4: Task 1 enforcement validation (MOVED INSIDE LOOP)
    validateGeneratedGradingResponse(validated.data, essay.task);
    
    // Step 5: Process and persist
    const alignedErrors = alignGrammarErrorsToEssay(...);
    const filtered = filterErrorsByBand(alignedErrors, overallBand);
    const deduped = dedupeAlignedGrammarErrors(filtered);
    // ... persist
    
    break;  // Success
  } catch (err) {
    if (!isRetryable || attempt === MAX_ATTEMPTS) {
      throw InternalServerErrorException(...);
    }
    // Retry on next iteration
  }
}
```

**Timeout**: 120s per attempt (raised from 60s) → allows complex schema validation + rewrite checks
**Max retries**: 1 (from 0) → recovers from transient failures; schema validation failures now trigger app-level retry
**Max attempts**: 2 (initial + 1 retry)
**Worst-case wall clock**: 2 attempts × 120s = 240s (verified safe; no upstream limit identified)

## Related Code Files

**Read (understand current):**
- `apps/api/src/grading/grading-openai-runtime.ts:1-14` — timeout/retry constants
- `apps/api/src/grading/grading.service.ts:30-48` — constructor, model resolution, ~105-120 AI call
- `apps/api/src/grading/grading-result-persistence.spec.ts` — test expectations for constants
- `apps/api/.env` (private; reference the pattern) — `OPENAI_MODEL` current value

**Modify:**
- `apps/api/src/grading/grading-openai-runtime.ts` — update constants
- `apps/api/src/grading/grading.service.ts` — add model resolution function, thread into constructor + AI call
- `apps/api/src/grading/grading-result-persistence.spec.ts` — update test expectations

## Implementation Steps (TDD)

### Step 2: Unit tests for constants
Edit `apps/api/src/grading/grading-result-persistence.spec.ts`:
- [ ] Update assertion: `assert.equal(GRADING_OPENAI_TIMEOUT_MS, 120_000)`
- [ ] Update assertion: `assert.equal(GRADING_OPENAI_MAX_RETRIES, 1)`
- [ ] Update assertion: `assert.equal(GRADING_OPENAI_MAX_ATTEMPTS, 2)`

### Step 3: Implement constants update
Edit `apps/api/src/grading/grading-openai-runtime.ts`:
- Line 3: `export const GRADING_OPENAI_TIMEOUT_MS = 120_000;`
- Line 4: `export const GRADING_OPENAI_MAX_RETRIES = 1;` (scope: transport errors only; schema validation now retried at app level)
- Line 5: `export const GRADING_OPENAI_MAX_ATTEMPTS = 2;`

### Step 4: Implement model resolution + move validation inside loop
Edit `apps/api/src/grading/grading.service.ts`:
- **Constructor** (line ~46): Resolve `OPENAI_MODEL_TASK1` with fallback to `OPENAI_MODEL`; do NOT store in `this.model` (remains single readonly)
- **Model resolution function** (new): Export `resolveModelForTask(task: 'task1' | 'task2', configService: ConfigService): string` (can be in same file or separate)
- **AI call site** (line ~105): Use `const model = resolveModelForTask(essay.task, this.configService);` in the request
- **CRITICAL — Move validation inside loop** (lines ~102-136):
  - Existing attempt loop structure stays
  - AFTER JSON parse succeeds (line ~156)
  - BEFORE error processing pipeline (line ~193):
    - Call `generatedGradingResponseSchema.safeParse(parsed)` INSIDE loop
    - If fails: throw (triggers retry)
    - If passes: call `validateGeneratedGradingResponse(validated.data, essay.task)` INSIDE loop
    - If fails: throw (triggers retry)
    - If passes: continue to alignment (line ~193)
  - On final attempt failure (line ~128): log + throw InternalServerErrorException (existing behavior)

### Step 5: Add model resolution unit tests
Create `apps/api/src/grading/grading-openai-runtime.test.ts` (or add to existing):
- [ ] Test `resolveModelForTask('task1', configService)` returns `OPENAI_MODEL_TASK1` if set
- [ ] Test `resolveModelForTask('task1', configService)` falls back to `OPENAI_MODEL` if `OPENAI_MODEL_TASK1` not set
- [ ] Test `resolveModelForTask('task2', configService)` always uses `OPENAI_MODEL` (ignores `OPENAI_MODEL_TASK1`)
- [ ] Test default fallback to 'gpt-4o-mini' if neither env var set

### Step 6: Integration test for validation retry inside loop
Edit `apps/api/src/grading/grading-result-persistence.spec.ts` or add new spec:
- [ ] Mock OpenAI to return valid JSON on first attempt → verify no retry
- [ ] Mock OpenAI to return invalid schema on first attempt, valid on second → verify retry triggered and second attempt succeeds
- [ ] Mock OpenAI to return invalid schema on both attempts → verify final throw after 2 attempts
- [ ] Mock OpenAI to fail enforcement (Task 1 error without rewrite) on first attempt, succeed on second → verify retry triggered
- [ ] Verify wall-clock latency stays under 240s (worst case: 2 × 120s)

### Step 7: Run tests
```bash
# Run constants tests
pnpm --filter @writebuddy/api test -- apps/api/src/grading/grading-result-persistence.spec.ts

# Run model resolution tests
pnpm --filter @writebuddy/api test -- apps/api/src/grading/grading-openai-runtime.test.ts

# Run all API unit tests for regression
pnpm --filter @writebuddy/api test
```
Edit `apps/api/src/grading/grading-openai-runtime.ts`:
- [ ] Export `resolveModelForTask(task, configService)` function (after constants)

### Step 5: Integrate into GradingService
Edit `apps/api/src/grading/grading.service.ts`:
- [ ] Import `resolveModelForTask` from runtime
- [ ] In constructor (~line 46), add: `this.taskSpecificModel = false;` (flag if using task1 model)
- [ ] In `gradeEssay` method (~line 75), resolve model: `const model = resolveModelForTask(essay.task, this.configService);`
- [ ] Pass model to AI call (ensure it's used in the request)

### Step 6: Run tests
```bash
pnpm --filter @writebuddy/api test -- grading-openai-runtime.test.ts
pnpm --filter @writebuddy/api test -- grading-result-persistence.spec.ts
pnpm --filter @writebuddy/api test
pnpm run typecheck
```

## Success Criteria

- [ ] `GRADING_OPENAI_TIMEOUT_MS === 120_000`
- [ ] `GRADING_OPENAI_MAX_RETRIES === 1`
- [ ] `GRADING_OPENAI_MAX_ATTEMPTS === 2`
- [ ] `resolveModelForTask` correctly routes Task 1 to `OPENAI_MODEL_TASK1` with fallback
- [ ] Test expectations in `grading-result-persistence.spec.ts` updated and passing
- [ ] No type errors: `pnpm run typecheck` passes
- [ ] Mocked AI test verifies retry behavior (1 attempt + 1 retry on failure)

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|-----------|
| 120s timeout too short for strict schema validation | Low | Medium | Monitor actual latency; increase if >110s common |
| 1 retry increases cost/latency on transient failures | Medium | Low | Cost is acceptable for improved reliability |
| Task threading breaks existing task2 path | Low | High | Comprehensive test coverage for both task1 + task2 |
| Env hook not set in production (ops unaware) | Medium | Low | Document in PR; add monitoring alert if Task 1 rejects > 5% |

## Rollback Plan

1. Revert constants in `grading-openai-runtime.ts` to 60_000, 0, 1
2. Remove `resolveModelForTask` function
3. Revert `grading.service.ts` to use `this.model` directly (no task-specific logic)
4. Restart API
5. Task 1 grading reverts to 60s timeout, 0 retries

---

**Phase 3 is complete when**: Constants updated, model resolution working, test expectations pass, and Phase 4 can assume runtime is hardened.
