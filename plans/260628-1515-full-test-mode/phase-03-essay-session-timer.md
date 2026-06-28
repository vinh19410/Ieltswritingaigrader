---
phase: 3
title: "Essay Session & Timer"
status: pending
priority: P1
dependencies: [1, 2]
---

# Phase 3: Essay Session & Timer

## Overview

Build the `/full-test` fullscreen session page. It has two steps (Task 1 → Task 2) sharing a single 60-minute countdown timer. Time-up auto-submits; the user can also advance manually.

## Related Code Files

- Create: `apps/web/src/app/components/full-test-session.tsx`
- Create: `apps/web/src/app/components/full-test-countdown-timer.tsx`
- Modify: `apps/web/src/routes/_fullscreen/full-test.tsx`

## Architecture

```
<FullTestSession>
  ├── <FullTestCountdownTimer totalSeconds={3600} onTimeUp={handleTimeUp} />
  ├── step === 'task1' → <EssaySubmission selectedQuestion={task1Q} ... />
  └── step === 'task2' → <EssaySubmission selectedQuestion={task2Q} ... />
```

Timer state is local to `<FullTestSession>` — a `useRef<NodeJS.Timeout>` ticks every second, decrementing `remainingSeconds` in `useState`. The component persists `elapsedSeconds` to store only when the user advances from Task 1 to Task 2 (one write per transition, not every second).

## Implementation Steps

1. **Create `full-test-countdown-timer.tsx`**:
   - Props: `totalSeconds: number`, `onTimeUp: () => void`
   - Counts down from `totalSeconds` to 0
   - Displays `MM:SS` (no hours needed — max 60 min)
   - At `<= 300s` (5 min), show warning color (`text-destructive`)
   - At `0`, call `onTimeUp()` once (guard with `useRef` to prevent double-fire)
   - Expose `remaining` seconds via a callback prop `onTick?: (remaining: number) => void` for parent to sync store

2. **Create `full-test-session.tsx`**:
   - Local state: `step: 'task1' | 'task2' | 'submitting'`
   - Local state: `task1Sections: EssaySection[]`, `task2Sections: EssaySection[]`
   - Read `task1Question`, `task2Question`, `fullTestTimerStartedAt` from store
   - **Timer seed on mount**: compute `remaining = 3600 - Math.floor((Date.now() - fullTestTimerStartedAt) / 1000)`, clamp to `[0, 3600]`. Pass to `<FullTestCountdownTimer initialSeconds={remaining} onTimeUp={handleTimeUp} />`
   - **Task 1 step**: Render `<EssaySubmission>` in non-submit mode; bottom bar has "Tiếp theo: Task 2 →"; clicking saves `task1Sections`, advances to `'task2'`
   - **Task 2 step**: Same but bottom bar has "Nộp bài Full Test" button
   - **`handleTimeUp`**: If step is `'task1'`, auto-advance to task2 (content may be empty); if step is `'task2'`, call `handleSubmit` — empty essays are submitted as-is; AI returns low band or error which is shown in results
   - **`handleSubmit`**: Set step to `'submitting'`, call `submitForGrading` for task1 then task2 sequentially, store both results via `setFullTestResult`, navigate to `/full-test/results`
   - On `QuotaExceededError` mid-session, show a toast and bail to `/questions` (edge case — quota is pre-checked at entry but handle defensively)

3. **Adapt `EssaySubmission` usage**: Pass `hideSubmitButton={true}` to suppress the grade button inside the component when used in full-test mode. Add an optional `hideSubmitButton` prop to `EssaySubmission` — defaults to `false` to keep existing behavior intact.

4. **Submitting overlay**: While `step === 'submitting'`, show a full-screen overlay: spinner + "Đang chấm Task 1..." / "Đang chấm Task 2..." text that updates between the two API calls.

## Risk Assessment

- **User navigates away mid-session**: Store retains questions; navigating back to `/full-test` resumes but timer resets to 60 min (acceptable for v1 — a fully persistent timer requires `localStorage` which adds complexity)
- **Second grading call fails after first succeeds**: Show error toast, display partial results (task1 result only) on the results page with a retry CTA for task2 (phase 4 handles this)

## Success Criteria

- [ ] 60-minute shared countdown displayed and ticking during both task steps
- [ ] Timer turns red at ≤ 5 minutes remaining
- [ ] "Next: Task 2" advances step without submitting, timer continues
- [ ] Time-up auto-submits current content
- [ ] Submitting overlay shows progress for both grading calls
- [ ] On success, store has both `task1Result` and `task2Result`, navigation goes to `/full-test/results`
