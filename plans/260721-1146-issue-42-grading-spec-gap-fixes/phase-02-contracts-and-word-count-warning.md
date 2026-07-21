---
phase: 2
title: "Contracts wordCountWarning + strengthsSummary"
status: pending
priority: P1
effort: "1h"
dependencies: [1]
---

# Phase 2: Contracts

## Overview

Mở rộng `gradingResponseSchema` với 2 field optional backward-compatible.

## Requirements

- Functional: `wordCountWarning` optional object schema
- Functional: `strengthsSummary` optional array length 5–7 of non-empty strings
- Non-functional: old records without fields still parse
- Non-functional: export types from package index if needed

## Architecture

```ts
export const wordCountWarningSchema = z.object({
  status: z.enum(['under', 'over']),
  min: z.number().int().positive(),
  max: z.number().int().positive().optional(), // set when status=over (RT2)
  count: z.number().int().min(0),
  messageVi: z.string().min(1),
})

// inside gradingResponseSchema:
wordCountWarning: wordCountWarningSchema.optional(),
strengthsSummary: z.array(z.string().min(1)).min(5).max(7).optional(),
```

## Related Code Files

- Modify: `packages/contracts/src/grading-contracts.ts`
- Modify: `packages/contracts/src/index.ts` (re-export if pattern requires)
- Create/Modify: contracts tests for new fields (accept/reject cases)

## Implementation Steps (TDD)

1. Contract tests: parse without new fields succeeds.
2. Contract tests: strengthsSummary length 4 fails; 5–7 ok; 8 fails.
3. Contract tests: wordCountWarning invalid status fails.
4. Implement schemas.

## Todo

- [ ] Schemas + types
- [ ] Contract unit tests
- [ ] Rebuild contracts package if consumers need dist

## Success Criteria

- [ ] BC: mockAIResponse without new fields still validates
- [ ] Invalid strengthsSummary length rejected when present

## Risk Assessment

Medium-low: consumers typing GradingResponse need rebuild; monorepo workspace links handle TS source.
