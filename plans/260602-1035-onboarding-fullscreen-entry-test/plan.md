---
title: "Onboarding Full-screen + Entry Test Enhancement"
description: "Full-screen onboarding layout, dual-card entry test UX with emphasis, tiered scoring deduction"
status: pending
priority: P1
branch: "main"
tags: [onboarding, ux, scoring]
blockedBy: []
blocks: []
created: "2026-06-02T04:07:42.243Z"
createdBy: "ck:plan"
source: skill
---

# Onboarding Full-screen + Entry Test Enhancement

## Overview

Enhance the onboarding experience with 3 changes:
1. Full-screen layout with minimal header (logo only) — removes sidebar distraction
2. Dual-card choice screen emphasizing entry test over manual band selection
3. Tiered scoring deduction making entry test grading conservative

Context: [Brainstorm Report](../reports/brainstorm-260602-1035-onboarding-fullscreen-entry-test-report.md)

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Full-screen onboarding layout](./phase-01-full-screen-onboarding-layout.md) | Pending | 1h |
| 2 | [Dual-card entry test UX](./phase-02-dual-card-entry-test-ux.md) | Pending | 1h |
| 3 | [Tiered scoring deduction](./phase-03-tiered-scoring-deduction.md) | Pending | 30m |

## Dependencies

- Phase 2 depends on Phase 1 (layout must exist before updating step content)
- Phase 3 is independent (API-side only)

## Key Decisions

- Use TanStack Router layout route `_onboarding.tsx` at `routes/` root level (outside `_app`)
- Keep `OnboardingGuard` in `_app.tsx` (redirects unonboarded users to /onboarding)
- Add reverse-redirect in `_onboarding.tsx` (redirects completed users to /questions)
- Header: GraduationCap icon + "IELTS Writing AI Grader" text (no Back button)
- Entry test deduction: both layers (prompt conservative + code deduction). Accept potential 1.5-2 band total reduction; calibrate empirically later.

## Validation Log

### Session 1 — 2026-06-02
**Trigger:** User requested validation before implementation
**Questions asked:** 4

#### Questions & Answers

1. **[Architecture]** Create `_onboarding.tsx` separately or reuse `_fullscreen.tsx`?
   - Options: Create separate | Reuse _fullscreen | Refactor _fullscreen to generic
   - **Answer:** Create `_onboarding.tsx` separately
   - **Rationale:** _fullscreen has a "Back to questions" button not appropriate for onboarding

2. **[Scope]** What should the minimal header display?
   - Options: Logo text + icon | Logo image/SVG | No header
   - **Answer:** GraduationCap icon + "IELTS Writing AI Grader" text
   - **Rationale:** Consistent with _fullscreen branding, lightweight

3. **[Tradeoff]** Double-penalize: keep both prompt + code deduction?
   - Options: Both layers | Code only | Prompt only
   - **Answer:** Keep both layers
   - **Rationale:** Prompt is soft guidance, code is hard floor. Can tune later with real data.

4. **[Guard logic]** Where should OnboardingGuard live?
   - Options: Keep in _app.tsx | Move to __root | Duplicate to _onboarding
   - **Answer:** Keep in `_app.tsx`
   - **Rationale:** Guard in _app handles forward-redirect. Reverse-redirect (completed → away) added inside _onboarding layout itself.

#### Confirmed Decisions
- Separate layout: `_onboarding.tsx` (not reusing _fullscreen)
- Header: icon + text only, no Back button
- Scoring: dual-layer deduction accepted
- Guard: stays in _app + inline reverse-redirect in _onboarding

#### Action Items
- [x] Update Phase 1 to include reverse-redirect guard in _onboarding layout
- [x] Update Phase 1 header description to specify GraduationCap + text

### Verification Results
- Claims checked: 8
- Verified: 7 | Failed: 0 | Unverified: 1
- Tier: Standard
- Key: `_fullscreen.tsx` exists as precedent; `AuthTokenProvider` required in new layout; `lucide-react` available

### Whole-Plan Consistency Sweep
- No contradictions found across plan.md and phase files
- Phase 1 updated with header spec and reverse-redirect
- Phase 2 and Phase 3 unaffected by validation decisions
