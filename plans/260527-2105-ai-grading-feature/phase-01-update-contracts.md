---
phase: 1
title: "Update Contracts"
status: pending
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Update Contracts

## Overview
Update `packages/contracts/src/grading-contracts.ts` to define the real `GradingResponse` schema matching what the frontend `GradingResult` type expects. Remove placeholder response.

## Requirements
- GradingResponse must match the shape returned by `generateMockGrading()` in frontend
- Zod schemas for both request and response validation
- Export types for use in both API and frontend

## Architecture

The response shape (derived from `mockData.ts`):
```typescript
{
  overallBand: number,          // 0.5 increments, 4.0-9.0
  taskResponse: CriteriaScore,
  coherenceCohesion: CriteriaScore,
  lexicalResource: CriteriaScore,
  grammaticalRange: CriteriaScore,
  essay: EssaySubmission,
  errors: GrammarError[]
}

CriteriaScore = {
  band: number,
  description: string,
  strengths: string[],
  weaknesses: string[],
  suggestions: string[]
}

GrammarError = {
  category: string,
  count: number,
  examples: { text: string, correction: string, explanation: string }[]
}
```

## Related Code Files
- Modify: `packages/contracts/src/grading-contracts.ts`
- Modify: `packages/contracts/src/index.ts` (ensure exports)

## Implementation Steps
1. Define `criteriaScoreSchema` with band, description, strengths[], weaknesses[], suggestions[]
2. Define `grammarErrorExampleSchema` with text, correction, explanation
3. Define `grammarErrorSchema` with category, count, examples[]
4. Redefine `gradingResponseSchema` with overallBand, 4 criteria, essay, errors
5. Keep `essaySubmissionSchema` and `gradingRequestSchema` as-is (already correct)
6. Remove `createPlaceholderGradingResponse` function and `status: 'placeholder'` schema
7. Export all new types

## Success Criteria
- [ ] `GradingResponse` type matches frontend `GradingResult` shape exactly
- [ ] Zod schemas validate correctly
- [ ] `pnpm build` passes in contracts package
- [ ] No type errors in API or web packages after update

## Risk Assessment
- Frontend currently derives `GradingResult` from `ReturnType<typeof generateMockGrading>` — after this phase, frontend type must be updated to use the contract type instead
