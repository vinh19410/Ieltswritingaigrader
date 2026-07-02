---
phase: 4
title: "Tests"
status: completed
priority: P2
effort: "1.5h"
dependencies: [1, 2, 3]
---

# Phase 4: Tests

## Overview

Update existing test fixtures and add contract-level tests to cover the new `subCriteria` and `paragraphFeedback` fields. No new test framework needed - the project already uses `node:test` for API unit tests.

## Related Code Files

- Read: `apps/api/src/grading/grading.service.spec.ts` (existing fixture shape)
- Modify: `apps/api/src/grading/grading.service.spec.ts` (update fixtures)
- Read: `packages/contracts/src/grading-contracts.ts` (confirm exported schemas)

## Implementation Steps

**Test location:** Add all new tests to `apps/api/src/grading/grading.service.spec.ts` using `node:test` (the existing test framework — `import { describe, it } from 'node:test'`). Do NOT introduce Vitest.

1. Read `grading.service.spec.ts` to understand the existing fixture shape and test structure.

2. **Update existing fixtures** — any `criteriaScoreSchema`-shaped mock object should optionally include `subCriteria`. Add one positive example with a realistic sub-criteria map and verify it still parses. The absence of `subCriteria` must also still parse (backward compat).

3. **Add contract unit tests** for the new schemas (can go in the same spec file or a new `grading-contracts.spec.ts`):

```ts
describe('subCriteriaSchema', () => {
  it('accepts a valid key-value score map', () => {
    const result = subCriteriaSchema.safeParse({ relevanceToPrompt: 8, keyDataSelection: 7 })
    expect(result.success).toBe(true)
  })
  it('rejects scores above 10', () => {
    const result = subCriteriaSchema.safeParse({ foo: 11 })
    expect(result.success).toBe(false)
  })
})

describe('paragraphFeedbackSchema', () => {
  it('accepts a valid paragraph feedback entry', () => {
    const result = paragraphFeedbackSchema.safeParse({
      paragraph: 'introduction',
      quote: 'The table illustrates...',
      comment: 'Câu mở đầu chưa nêu xu hướng chính.',
      rewrite: 'This report details participation figures...',
    })
    expect(result.success).toBe(true)
  })
  it('rejects unknown paragraph labels', () => {
    const result = paragraphFeedbackSchema.safeParse({
      paragraph: 'abstract',
      quote: 'x', comment: 'y', rewrite: 'z',
    })
    expect(result.success).toBe(false)
  })
})

describe('gradingResponseSchema', () => {
  it('parses a response with paragraphFeedback and subCriteria', () => {
    // ...full mock gradingResponse with new fields...
    expect(result.success).toBe(true)
  })
  it('parses a response without paragraphFeedback (backward compat)', () => {
    // ...mock without paragraphFeedback...
    expect(result.success).toBe(true)
  })
})
```

4. Run `pnpm --filter @writebuddy/api test` to confirm all tests pass.

<!-- Updated: Validation Session 1 - Use node:test (not Vitest), add to grading.service.spec.ts not a new file -->

5. Run `pnpm typecheck` for a final clean check across all packages.

## Success Criteria

- [x] All existing tests still pass after fixture updates
- [x] `subCriteriaSchema` unit tests pass (valid map, score > 10 rejection)
- [x] `paragraphFeedbackSchema` unit tests pass (valid entry, unknown label rejection)
- [x] `gradingResponseSchema` roundtrip test passes with new fields present
- [x] `gradingResponseSchema` backward-compat test passes with new fields absent
- [x] `pnpm --filter @writebuddy/api test` exits 0
- [x] `pnpm typecheck` exits 0

## Risk Assessment

Low. Tests are additive; no existing behavior is changed. The only risk is a stale fixture shape — caught immediately by the existing schema validation in `grading.service.spec.ts`.
