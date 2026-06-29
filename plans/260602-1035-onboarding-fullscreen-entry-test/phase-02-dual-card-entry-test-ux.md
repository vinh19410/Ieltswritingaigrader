---
phase: 2
title: "Dual-card entry test UX"
status: pending
priority: P1
effort: "1h"
dependencies: [1]
---

# Phase 2: Dual-card entry test UX

## Overview

Replace the current `StepCurrentBand` (band grid + tiny text link) with a dual-card choice screen where entry test is visually prominent (~65% weight) and manual band selection is secondary (~35%).

## Requirements

- Functional: Two cards side-by-side on desktop, stacked on mobile; entry test card has "Khuyến nghị" badge; clicking entry test card goes to entry-test step; clicking self-select card goes to band grid
- Non-functional: Responsive, accessible, follows design-guidelines.md

## Architecture

New step flow:
1. `step-choose-path` (NEW) — dual card choice
2. If entry test → `step-entry-test` (existing)
3. If self-select → `step-current-band` (existing, but now only the band grid without the test link)
4. `step-target-band` (existing)
5. `step-completion` (existing)

Wizard state machine adds `"choose-path"` as initial step.

## Related Code Files

- Create: `apps/web/src/app/components/onboarding/step-choose-path.tsx`
- Modify: `apps/web/src/app/components/onboarding/onboarding-wizard.tsx` (new step, update state machine)
- Modify: `apps/web/src/app/components/onboarding/step-current-band.tsx` (remove entry test link)

## Implementation Steps

1. Create `step-choose-path.tsx`:
   ```tsx
   interface StepChoosePathProps {
     onChooseEntryTest: () => void;
     onChooseSelfSelect: () => void;
   }
   ```
   - Layout: `grid grid-cols-1 md:grid-cols-2 gap-4`
   - Entry test card (left/top):
     - `border-2 border-primary` with `relative` for badge
     - Badge: `absolute -top-3 left-4` with `bg-primary text-primary-foreground text-xs px-2 py-0.5 rounded-full` → "Khuyến nghị"
     - Icon: Pencil/ClipboardCheck from lucide-react, size `h-10 w-10 text-primary`
     - Heading: "Làm bài test nhanh"
     - Description: "Viết 150-250 từ, AI đánh giá chính xác trình độ của bạn (2-3 phút)"
     - Button: `<Button size="lg" className="w-full">Bắt đầu</Button>`
   - Self-select card (right/bottom):
     - `border border-muted` 
     - Icon: Target from lucide-react, size `h-8 w-8 text-muted-foreground`
     - Heading: "Tôi đã biết band"
     - Description: "Tự chọn band hiện tại của bạn"
     - Button: `<Button variant="outline" className="w-full">Chọn band</Button>`

2. Update `onboarding-wizard.tsx`:
   - Add `"choose-path"` to `WizardStep` type
   - Initial state: `useState<WizardStep>("choose-path")`
   - Add handlers: `handleChooseEntryTest` → `setStep("entry-test")`, `handleChooseSelfSelect` → `setStep("current-band")`
   - Update `stepIndex` mapping: `"choose-path": 0, "current-band": 0, "entry-test": 0, ...`
   - Render `StepChoosePath` when `step === "choose-path"`
   - Update back navigation: entry-test `onBack` → `"choose-path"`, current-band needs back to `"choose-path"`

3. Update `step-current-band.tsx`:
   - Remove the bottom `<button>` that says "I don't know my level — take a quick test"
   - Remove `onStartEntryTest` from props interface
   - Add `onBack` prop to navigate back to choose-path
   - Add a back button/link at top or bottom

4. Run typecheck

## Success Criteria

- [ ] First screen shows two cards: entry test (prominent) and self-select (secondary)
- [ ] "Khuyến nghị" badge visible on entry test card
- [ ] Entry test card has primary border and larger visual weight
- [ ] Clicking entry test card navigates to essay writing step
- [ ] Clicking self-select card navigates to band grid
- [ ] Back navigation works from both paths back to choose-path
- [ ] Responsive: stacked on mobile, side-by-side on desktop
- [ ] Typecheck passes

## Risk Assessment

- Adding a new initial step changes the wizard length perception — progress bar still shows 3 segments (choose-path counts as step 0 same as current-band)
