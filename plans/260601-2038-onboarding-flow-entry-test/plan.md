---
title: "Onboarding Flow with Entry Test"
description: "First-time user onboarding: collect current band (or run entry test), set target band. Skippable, shown once after sign-up."
status: pending
priority: P1
branch: "main"
tags: [onboarding, user-experience, entry-test]
blockedBy: []
blocks: []
created: "2026-06-01T13:46:27.261Z"
createdBy: "ck:plan"
source: skill
---

# Onboarding Flow with Entry Test

## Overview

After first sign-up, users land on an onboarding page (multi-step wizard) where they:
1. Input their current IELTS Writing band score (4.0-9.0)
2. OR take an entry test (write a short essay, AI grades it to determine starting band)
3. Input their target band score

The flow is skippable — shown once after sign-up. If skipped, user can set bands later in Settings. The `onboardingCompleted` flag in `user_settings` controls whether the flow has been completed/skipped.

## Key Decisions

- **Entry test format**: 1 short essay (150-250 words) on a fixed Task 2 prompt, AI grades and extracts band
- **Trigger**: Only after first sign-up; skippable; never blocks returning users
- **Data collected**: currentBand + targetBand only (no timeline, no focus areas)
- **Storage**: Extend existing `user_settings` collection with `currentBand` and `onboardingCompleted`
- **Reuse**: Entry test grading reuses existing `GradingService` with a lighter prompt

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Contracts & Schema](./phase-01-contracts-schema.md) | Pending | 1h |
| 2 | [API Onboarding Endpoints](./phase-02-api-onboarding-endpoints.md) | Pending | 2h |
| 3 | [Entry Test AI Grading](./phase-03-entry-test-ai-grading.md) | Pending | 2h |
| 4 | [Web Onboarding UI](./phase-04-web-onboarding-ui.md) | Pending | 4h |
| 5 | [Integration & Guard Logic](./phase-05-integration-guard-logic.md) | Pending | 2h |

## Dependencies

- Clerk auth already integrated (sign-up → redirect)
- `user_settings` collection and service exist
- `GradingService` with OpenAI integration exists
- `packages/contracts` shared schema pattern established

## Validation Log

### Session 1 — 2026-06-01
**Trigger:** Pre-implementation validation
**Questions asked:** 4

#### Questions & Answers

1. **[Architecture]** Onboarding redirect: the plan puts a guard in `_app.tsx` that checks onboarding status on every authenticated page load. An alternative is to only redirect once from `_auth.tsx` after sign-up. Which approach?
   - Options: Guard in _app.tsx | Redirect only from _auth.tsx | Both
   - **Answer:** Guard in _app.tsx
   - **Rationale:** Catches all edge cases (browser close mid-signup, direct URL). Cached query makes repeated checks cheap.

2. **[Scope]** Should the entry test essay + AI result be stored in the database for future reference, or discarded after displaying the band?
   - Options: Discard | Store in separate collection | Store as first grading_result
   - **Answer:** Discard
   - **Rationale:** Keeps it simple. User can submit a real essay later for tracked progress. No extra collection needed.

3. **[Assumptions]** Should target band be required to be strictly greater than current band, or allow equal?
   - Options: Target >= current (allow equal) | Target > current (strict)
   - **Answer:** Target > current (strict)
   - **Rationale:** Onboarding is about improvement goals. Equal makes no sense for a learning tool.

4. **[Scope]** When user skips onboarding, should the sidebar/tracking show band-related UI?
   - Options: Show 'Set your band' prompt | Hide band UI entirely | Show with defaults
   - **Answer:** Hide band UI entirely
   - **Rationale:** Clean, no nagging. User sets bands in Settings when ready.

#### Confirmed Decisions
- Guard strategy: `_app.tsx` guard component with cached query
- Entry test storage: discard after displaying (no DB persistence)
- Band validation: target must be strictly > current
- Skip behavior: hide band-related UI until user sets bands in Settings

#### Action Items
- [ ] Phase 1: Add validation rule `targetBand > currentBand` in contract
- [ ] Phase 4: Entry test does NOT persist essay/result
- [ ] Phase 5: Guard lives in _app.tsx, not _auth.tsx
- [ ] Phase 5: Sidebar/tracking hides band UI when bands are null

### Verification Results
- **Tier:** Full (5 phases)
- **Claims checked:** 12
- **Verified:** 12 | **Failed:** 0 | **Unverified:** 0

All file paths, symbols, and endpoints verified against codebase:
- `user_settings` collection: verified at `apps/api/src/user-settings/user-settings.service.ts:11`
- `AiUsageLogService`: verified at `apps/api/src/ai-usage-log/ai-usage-log.service.ts:7`
- `packages/contracts/src/index.ts` barrel: verified, exports 6 modules
- `_auth.tsx` redirect logic: verified at `apps/web/src/routes/_auth.tsx:15`
- `app.module.ts` module registration pattern: verified at `apps/api/src/app.module.ts:14`
- `server-state-query-options.ts`: verified at `apps/web/src/app/server-state-query-options.ts`

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01, phase-02, phase-03, phase-04, phase-05
- Decision deltas checked: 4 (guard strategy, entry test storage, band validation, skip behavior)
- Reconciled stale references: 2 (phase-04 step flow ">=" → ">", phase-05 removed _auth.tsx from related files)
- Unresolved contradictions: 0
