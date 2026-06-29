---
phase: 3
title: "Entry Test AI Grading"
status: pending
priority: P1
effort: "2h"
dependencies: [1, 2]
---

# Phase 3: Entry Test AI Grading

## Overview

Add an entry test endpoint that accepts a short essay, grades it via OpenAI (lighter prompt than full grading), and returns an estimated band score. Reuses existing OpenAI infrastructure.

## Requirements

- Functional: Accept short essay (150-250 words), return estimated band + brief feedback
- Non-functional: Faster/cheaper than full grading (shorter prompt, smaller response), auth-guarded

## Architecture

New endpoint in the onboarding module. Uses a dedicated prompt builder that asks AI to estimate overall band from a short writing sample. Does NOT store the essay in `essays` collection (it's a placement test, not a submission).

```
POST /onboarding/entry-test
  → validates entryTestRequestSchema
  → calls OpenAI with entry-test prompt
  → returns { estimatedBand, feedback }
```

## Related Code Files

- Create: `apps/api/src/onboarding/entry-test-prompt-builder.ts`
- Modify: `apps/api/src/onboarding/onboarding.controller.ts` (add entry-test endpoint)
- Modify: `apps/api/src/onboarding/onboarding.service.ts` (add gradeEntryTest method)

## Implementation Steps

1. Create `entry-test-prompt-builder.ts`:
   - System prompt: "You are an IELTS Writing examiner. Evaluate this short writing sample and estimate the writer's current IELTS Writing band score."
   - Ask for JSON response: `{ estimatedBand: number, feedback: string }`
   - Feedback should be 1-2 sentences explaining the assessment
   - Fixed Task 2 prompt provided to user: "Some people believe that technology has made our lives more complex. To what extent do you agree or disagree?"

2. Add `gradeEntryTest(content: string, userId: string)` to `OnboardingService`:
   - Call OpenAI with entry-test prompt (model: `gpt-5.4-mini`, max_completion_tokens: 512)
   - Parse and validate response against `entryTestResponseSchema`
   - Log AI usage via `AiUsageLogService` (type: 'entry-test')
   - Return `{ estimatedBand, feedback }`

3. Add `POST /onboarding/entry-test` to controller:
   - Validate body with `entryTestRequestSchema`
   - Call `onboardingService.gradeEntryTest()`
   - Return result

## Success Criteria

- [ ] `POST /onboarding/entry-test` accepts essay content and returns estimated band
- [ ] Response validates against `entryTestResponseSchema`
- [ ] AI usage logged with type 'entry-test'
- [ ] Does NOT persist essay or result to any collection (discard after response)
- [ ] Handles OpenAI errors gracefully (500 with user-friendly message)

<!-- Updated: Validation Session 1 - entry test result discarded, no DB persistence -->

## Risk Assessment

- AI might return inconsistent band estimates → mitigate with clear prompt instructions and band rounding to 0.5
- Cost: entry test uses fewer tokens than full grading (~512 completion vs 3072)
