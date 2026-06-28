---
phase: 1
title: "Contracts & Schema"
status: pending
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Contracts & Schema

## Overview

Extend the shared contracts package with onboarding-related schemas and types. Extend `user_settings` schema to include `currentBand` and `onboardingCompleted`.

## Requirements

- Functional: Define Zod schemas for onboarding state, entry test request/response
- Non-functional: Maintain existing contract patterns (Zod + inferred types)

## Architecture

Extend `packages/contracts/src/` with a new `onboarding-contracts.ts` file. Update `user-settings-contracts.ts` to add `currentBand` and `onboardingCompleted` fields.

## Related Code Files

- Modify: `packages/contracts/src/user-settings-contracts.ts`
- Create: `packages/contracts/src/onboarding-contracts.ts`
- Modify: `packages/contracts/src/index.ts` (export new contracts)

## Implementation Steps

1. Update `user-settings-contracts.ts`:
   - Add `currentBand: z.number().min(4).max(9).multipleOf(0.5).nullable()` to `userSettingsSchema`
   - Add `onboardingCompleted: z.boolean()` to `userSettingsSchema`
   - Update `updateUserSettingsRequestSchema` to include `currentBand`

2. Create `onboarding-contracts.ts`:
   ```ts
   // Entry test submission
   entryTestRequestSchema = z.object({
     content: z.string().min(50).max(2000),
   })
   
   // Entry test result
   entryTestResponseSchema = z.object({
     estimatedBand: z.number().min(4).max(9).multipleOf(0.5),
     feedback: z.string(),
   })
   
   // Complete onboarding request
   // targetBand must be strictly > currentBand (validated at runtime via .refine())
   completeOnboardingRequestSchema = z.object({
     currentBand: z.number().min(4).max(9).multipleOf(0.5),
     targetBand: z.number().min(4).max(9).multipleOf(0.5),
     source: z.enum(['manual', 'entry-test']),
   }).refine(d => d.targetBand > d.currentBand, {
     message: 'Target band must be higher than current band',
     path: ['targetBand'],
   })
   
   // Onboarding status response
   onboardingStatusSchema = z.object({
     completed: z.boolean(),
     currentBand: z.number().nullable(),
     targetBand: z.number().nullable(),
   })
   ```

3. Export from `packages/contracts/src/index.ts`

## Success Criteria

- [ ] `userSettingsSchema` includes `currentBand` and `onboardingCompleted`
- [ ] `onboarding-contracts.ts` exports all 4 schemas + inferred types
- [ ] `pnpm run typecheck` passes across all workspaces
- [ ] Existing user-settings API still compiles (backward compatible defaults)

## Risk Assessment

- Adding fields to `userSettingsSchema` could break existing API responses → mitigate by making `currentBand` nullable and `onboardingCompleted` default to `false` in the service layer
