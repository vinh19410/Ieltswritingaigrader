---
phase: 1
title: "Contracts & Shared Types"
status: pending
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Contracts & Shared Types

## Overview

Add shared Zod schemas and TypeScript types for submission history API responses. Extend `essaySubmissionSchema` with optional `questionId`.

## Requirements

- Functional: define `SubmissionListItem`, `SubmissionDetail`, `PaginatedResponse` schemas
- Non-functional: backward-compatible — `questionId` is optional in `EssaySubmission`

## Architecture

Extend `packages/contracts/src/grading-contracts.ts` with new schemas. Add a new `submission-history-contracts.ts` file for history-specific types to keep grading contracts focused.

## Related Code Files

- Modify: `packages/contracts/src/grading-contracts.ts` (add optional `questionId` to `essaySubmissionSchema`)
- Create: `packages/contracts/src/submission-history-contracts.ts`
- Modify: `packages/contracts/src/index.ts` (re-export new contracts)

## Implementation Steps

1. Add `questionId: z.string().optional()` to `essaySubmissionSchema` in `grading-contracts.ts` — sourced from URL route param `$questionId` on the web side
<!-- Updated: Validation Session 1 - questionId sourced from URL param, not Zustand store -->
2. Create `submission-history-contracts.ts` with:
   ```ts
   // Paginated response wrapper
   export const paginatedResponseSchema = <T>(itemSchema) => z.object({
     items: z.array(itemSchema),
     total: z.number(),
     page: z.number(),
     limit: z.number(),
     totalPages: z.number(),
   })

   // List item (lightweight)
   export const submissionListItemSchema = z.object({
     id: z.string(),
     questionId: z.string().optional(),
     questionSnippet: z.string(),
     task: z.enum(['task1', 'task2']),
     type: essayTypeSchema,
     overallBand: z.number(),
     taskResponse: z.number(),
     coherenceCohesion: z.number(),
     lexicalResource: z.number(),
     grammaticalRange: z.number(),
     wordCount: z.number(),
     submittedAt: z.string(),
   })

   // Full detail
   export const submissionDetailSchema = z.object({
     id: z.string(),
     essay: essaySubmissionSchema,
     wordCount: z.number(),
     submittedAt: z.string(),
     gradingResult: gradingResponseSchema.omit({ essay: true }).nullable(),
     gradedAt: z.string().nullable(),
   })
   ```
3. Export all new types from `packages/contracts/src/index.ts`
4. Run `pnpm run typecheck` to verify

## Success Criteria

- [ ] `questionId` is optional in `EssaySubmission` type
- [ ] `SubmissionListItem`, `SubmissionDetail`, `PaginatedResponse` types exported
- [ ] `pnpm run typecheck` passes across all workspaces

## Risk Assessment

- Low risk: additive changes only, no breaking changes to existing schemas
