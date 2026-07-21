---
title: "Phase 3: Proctor hook, dialog, and session/setup wiring"
status: todo
priority: P1
effort: "4h"
dependencies: [1, 2]
---

# Phase 3: Proctor hook, dialog, and session/setup wiring

## Overview

Implement browser-side proctoring: listeners + debounce + store sync in `useExamProctor`, blocking warning dialog, Start-time fullscreen request, session hydrate/persist essays, force-submit at 3 violations, teardown-safe exitFullscreen.

## Requirements

- Functional: Start CTA calls `document.documentElement.requestFullscreen?.()` before/alongside `onStart` (gesture); reject → set fullscreenNotRequired
- Functional: session mounts proctor when questions present; hydrates essay state from store
- Functional: onChange essays → `setFullTestLiveEssay`
- Functional: violation 1–2 → open warning dialog (non-dismiss by Escape/X); show remaining attempts
- Functional: dialog primary CTA re-requests fullscreen (user gesture) and closes when user is back compliant (or closes on CTA after re-request)
- Functional: violation ≥3 → `onForceSubmit()` once (reuse `didSubmitRef` / submitFullTest)
- Functional: remount with active timer/session → apply +1 reload penalty once (guard with sessionStorage or store flag to avoid double-apply in StrictMode)
- Functional: `beforeunload` shows native leave warning while session active
- Functional: submit/timeup/force sets teardown then `exitFullscreen()` if active
- Non-functional: session file stays near/under 200 LOC by extracting hook/dialog; each new file ≤200 LOC

## Architecture

### `use-exam-proctor.ts`

```ts
useExamProctor({
  enabled: boolean;
  initialViolationCount: number;
  onViolationCountChange: (n: number) => void;
  onWarn: (count: number) => void;
  onForceSubmit: () => void;
  maxWarnings?: 2; // force at count >= 3
})
```

- Attach: `document.visibilitychange`, `window blur/focus`, `document fullscreenchange`, `window beforeunload`
- Debounce batch ~300ms before reducing leave edges (or debounce non-compliant detection)
- Expose `{ showWarning, remainingWarnings, acknowledgeWarning, beginTeardown, requestExamFullscreen }`
- StrictMode-safe: cleanup listeners; reload penalty once via `sessionStorage` key like `wb_full_test_reload_penalty_applied` keyed by `fullTestTimerStartedAt`, or detect `performance.navigation` / `persisted` carefully — simplest: if hydrated count exists and essays/session active, on first mount increment once using a module/sessionStorage latch

### Dialog

Use existing `AlertDialog` from `apps/web/src/app/components/ui/alert-dialog.tsx`.

- Title: i18n `fullTest.proctor.warningTitle` → fixed copy **"XIN HÃY QUAY LẠI BÀI LÀM"**
- Description: remaining attempts
- Action: return-to-exam → re-request fullscreen + close if possible
- `onOpenChange` ignore close; no cancel button; prevent Escape if API allows (`onEscapeKeyDown` preventDefault)

### Session wiring

- Init `useState` essays from store values
- Call hook with `submitFullTest` wrapped to `beginTeardown` first
- Render dialog when `showWarning`
- Keep layout/structure identical otherwise

### Setup wiring

```ts
onClick={async () => {
  try {
    await document.documentElement.requestFullscreen?.();
  } catch { /* degrade handled in session proctor */ }
  onStart(selectedTask1, selectedTask2);
}}
```

If request fails, session proctor should observe non-fullscreen and set `fullscreenNotRequired` after failed attempt or missing API.

## Related Code Files

- Create: `apps/web/src/app/hooks/use-exam-proctor.ts`
- Create: `apps/web/src/app/components/full-test-proctor-warning-dialog.tsx`
- Modify: `apps/web/src/app/components/full-test-session.tsx`
- Modify: `apps/web/src/app/components/full-test-setup.tsx`

## Implementation Steps

1. Implement dialog component with a11y (`role`, `aria-live`).
2. Implement hook using reducer from phase 1 + store callbacks.
3. Wire session: hydrate, persist drafts, proctor, force submit, teardown on submit/timeup.
4. Wire setup Start fullscreen.
5. Manual matrix:
   - leave tab once → modal
   - second leave → final modal
   - third → auto submit path (can mock/spy if needed)
   - submit manually → no extra violation from exitFullscreen
   - reload mid-session → count+1, essay kept

## Todo

- [ ] Dialog component
- [ ] `useExamProctor` hook
- [ ] Session integration
- [ ] Setup fullscreen on Start
- [ ] Manual smoke checklist

## Success Criteria

- [ ] Acceptance criteria from plan.md for leave/warn/force/teardown/reload
- [ ] No change to grading API call shape
- [ ] New modules ≤200 LOC each; session does not balloon past modularization rule without extraction

## Risk Assessment

- StrictMode double mount false +2 reload: **must** use a one-shot latch
- Auto-submit with empty essays: same as timer expiry path — accept
- iOS fullscreen limits: ProductDeviceGuard already limits phones; degrade gracefully
