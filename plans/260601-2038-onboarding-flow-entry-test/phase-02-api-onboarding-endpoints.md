---
phase: 2
title: "API Onboarding Endpoints"
status: pending
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: API Onboarding Endpoints

## Overview

Create NestJS onboarding module with endpoints for checking onboarding status and completing onboarding. Extend `UserSettingsService` to persist `currentBand` and `onboardingCompleted`.

## Requirements

- Functional: GET status, POST complete onboarding, persist to MongoDB
- Non-functional: Auth-guarded, validates with Zod contracts

## Architecture

New `apps/api/src/onboarding/` module with controller + service. Reuses existing `user_settings` collection (no new collection needed). The service delegates to `UserSettingsService` for persistence.

## Related Code Files

- Create: `apps/api/src/onboarding/onboarding.module.ts`
- Create: `apps/api/src/onboarding/onboarding.controller.ts`
- Create: `apps/api/src/onboarding/onboarding.service.ts`
- Modify: `apps/api/src/user-settings/user-settings.service.ts` (add currentBand, onboardingCompleted)
- Modify: `apps/api/src/app.module.ts` (register OnboardingModule)

## Implementation Steps

1. Update `UserSettingsService`:
   - `getSettings()` returns `{ targetBand, currentBand, onboardingCompleted }` (defaults: `null`, `null`, `false`)
   - `updateSettings()` accepts optional `currentBand` and `onboardingCompleted`

2. Create `OnboardingService`:
   ```ts
   getStatus(userId): { completed, currentBand, targetBand }
   completeOnboarding(userId, { currentBand, targetBand, source }): void
     → sets currentBand, targetBand, onboardingCompleted=true, onboardingSource, onboardingCompletedAt
   skipOnboarding(userId): void
     → sets onboardingCompleted=true, onboardingSkipped=true
   ```

3. Create `OnboardingController`:
   - `GET /onboarding/status` → returns onboarding status
   - `POST /onboarding/complete` → validates `completeOnboardingRequestSchema`, calls service
   - `POST /onboarding/skip` → marks onboarding as skipped

4. Register `OnboardingModule` in `AppModule`

## Success Criteria

- [ ] `GET /onboarding/status` returns `{ completed: false }` for new users
- [ ] `POST /onboarding/complete` persists currentBand + targetBand + sets completed=true
- [ ] `POST /onboarding/skip` sets completed=true without band data
- [ ] All endpoints auth-guarded
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- Existing `user_settings` documents lack new fields → service defaults handle this gracefully (no migration needed)
