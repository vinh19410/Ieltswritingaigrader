---
phase: 4
title: "Web Onboarding UI"
status: pending
priority: P1
effort: "4h"
dependencies: [1, 2, 3]
---

# Phase 4: Web Onboarding UI

## Overview

Multi-step onboarding wizard page at `/_app/onboarding`. Steps: (1) Current Band input or "I don't know" → entry test, (2) Target Band input, (3) Completion. Skippable at any step.

## Requirements

- Functional: 3-step wizard with progress indicator, band selectors, entry test writing area, skip button
- Non-functional: Responsive, matches existing design system (shadcn/ui + Tailwind), smooth transitions

## Architecture

New route `/_app/onboarding.tsx` renders `<OnboardingWizard />`. The wizard uses local component state for step management. API calls via TanStack Query mutations.

### Step Flow

```
Step 1: "What's your current band?"
  → Select band (4.0-9.0) → go to Step 2
  → "I don't know" → show entry test sub-step
    → User writes short essay on fixed prompt
    → Submit → AI returns estimated band → show result → confirm or adjust → go to Step 2

Step 2: "What's your target band?"
  → Select band (must be strictly > currentBand) → go to Step 3

Step 3: "You're all set!"
  → Summary card showing current → target
  → "Start Learning" button → POST /onboarding/complete → redirect to /questions
```

Skip button visible on all steps → POST /onboarding/skip → redirect to /questions

## Related Code Files

- Create: `apps/web/src/routes/_app/onboarding.tsx`
- Create: `apps/web/src/app/components/onboarding/onboarding-wizard.tsx`
- Create: `apps/web/src/app/components/onboarding/step-current-band.tsx`
- Create: `apps/web/src/app/components/onboarding/step-entry-test.tsx`
- Create: `apps/web/src/app/components/onboarding/step-target-band.tsx`
- Create: `apps/web/src/app/components/onboarding/step-completion.tsx`
- Modify: `apps/web/src/app/api-client.ts` (add onboarding API functions)
- Modify: `apps/web/src/app/server-state-query-options.ts` (add onboarding status query)

## Implementation Steps

1. Add API client functions:
   - `getOnboardingStatus()` → GET /onboarding/status
   - `submitEntryTest(content)` → POST /onboarding/entry-test
   - `completeOnboarding(data)` → POST /onboarding/complete
   - `skipOnboarding()` → POST /onboarding/skip

2. Add query options:
   - `onboardingStatusQueryOptions()` for status check

3. Create route `/_app/onboarding.tsx`:
   - Renders `<OnboardingWizard />`
   - Simple page layout (centered, max-w-2xl)

4. Create `onboarding-wizard.tsx`:
   - State: `step` (1-3), `currentBand`, `targetBand`, `source`
   - Progress bar showing current step
   - Skip button in top-right
   - Renders step components based on state

5. Create `step-current-band.tsx`:
   - Band score selector (grid of buttons 4.0-9.0)
   - "I don't know my level" link → switches to entry test view
   - "Next" button (disabled until band selected)

6. Create `step-entry-test.tsx`:
   - Shows fixed prompt: "Some people believe that technology has made our lives more complex..."
   - Textarea for essay (min 150 words indicator, max 250)
   - Word count display
   - Submit button → mutation → shows result card with estimated band
   - "Use this score" / "Adjust manually" options

7. Create `step-target-band.tsx`:
   - Band score selector (only shows bands strictly > currentBand)
   - "Next" button (disabled until valid target selected)

8. Create `step-completion.tsx`:
   - Summary: current band → target band (with arrow visual)
   - "Start Learning" button → calls completeOnboarding mutation → navigates to /questions

## Success Criteria

- [ ] Wizard renders 3 steps with progress indicator
- [ ] Band selection works for both current and target
- [ ] Entry test accepts essay, shows loading, displays AI result
- [ ] Skip button works from any step
- [ ] Completion redirects to /questions
- [ ] Responsive on mobile
- [ ] Uses existing shadcn/ui components (Card, Button, Select, Textarea)

## Risk Assessment

- Entry test AI call may be slow (5-10s) → show loading spinner with encouraging message
- User might write too few words → validate minimum 50 chars before submit, show word count guidance
