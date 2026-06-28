---
phase: 1
title: "Contracts"
status: pending
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Contracts

## Overview

Define Zod schemas and TypeScript types for tracking progress response and user settings in `packages/contracts/`.

## Related Code Files

- Create: `packages/contracts/src/tracking-contracts.ts`
- Create: `packages/contracts/src/user-settings-contracts.ts`
- Modify: `packages/contracts/src/index.ts`

## Implementation Steps

1. Create `packages/contracts/src/tracking-contracts.ts`:
   ```ts
   import { z } from 'zod';

   export const errorBreakdownItemSchema = z.object({
     category: z.string(),
     count: z.number(),
     percentage: z.number(),
     trend: z.enum(['up', 'down', 'stable']),
   });

   export const bandHistoryItemSchema = z.object({
     date: z.string(),
     band: z.number(),
   });

   export const criteriaProgressItemSchema = z.object({
     name: z.string(),
     submissions: z.array(z.object({
       date: z.string(),
       band: z.number(),
     })),
   });

   export const trackingProgressResponseSchema = z.object({
     overallBand: z.number().nullable(),
     bandImprovement: z.number(),
     totalSubmissions: z.number(),
     totalErrors: z.number(),
     errorReduction: z.number(),
     targetBand: z.number().nullable(),
     targetProgress: z.number(),
     errorBreakdown: z.array(errorBreakdownItemSchema),
     bandHistory: z.array(bandHistoryItemSchema),
     criteriaProgress: z.array(criteriaProgressItemSchema),
   });

   export type TrackingProgressResponse = z.infer<typeof trackingProgressResponseSchema>;
   export type ErrorBreakdownItem = z.infer<typeof errorBreakdownItemSchema>;
   export type BandHistoryItem = z.infer<typeof bandHistoryItemSchema>;
   export type CriteriaProgressItem = z.infer<typeof criteriaProgressItemSchema>;
   ```

2. Create `packages/contracts/src/user-settings-contracts.ts`:
   ```ts
   import { z } from 'zod';

   export const userSettingsSchema = z.object({
     targetBand: z.number().min(4).max(9).multipleOf(0.5).nullable(),
   });

   // Nullable to allow unsetting target band
   export const updateUserSettingsRequestSchema = z.object({
     targetBand: z.number().min(4).max(9).multipleOf(0.5).nullable(),
   });

   export type UserSettings = z.infer<typeof userSettingsSchema>;
   export type UpdateUserSettingsRequest = z.infer<typeof updateUserSettingsRequestSchema>;
   ```

3. Update `packages/contracts/src/index.ts` — add exports:
   ```ts
   export * from './tracking-contracts.js'
   export * from './user-settings-contracts.js'
   ```

<!-- Red Team: Added trend field to errorBreakdownItemSchema, made updateUserSettingsRequest.targetBand nullable -->

## Success Criteria

- [ ] `pnpm --filter @ielts-writing-ai-grader/contracts run build` passes
- [ ] Types importable from `@ielts-writing-ai-grader/contracts` in both api and web
- [ ] Zod schemas validate correct data shapes
