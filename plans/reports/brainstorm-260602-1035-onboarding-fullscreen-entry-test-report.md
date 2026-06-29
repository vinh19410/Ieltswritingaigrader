# Brainstorm: Onboarding Full-screen + Entry Test Enhancement

**Date:** 2026-06-02
**Status:** Approved

## Problem Statement

Current onboarding:
- Renders inside AppShell (sidebar visible) — not full-screen, feels embedded
- Entry test CTA is a small text link at bottom of band-selection grid — easy to miss
- AI scoring is at face value — doesn't account for short essay limitations

## Agreed Solution

### 1. Full-screen Layout (Header nhẹ)

- New layout route `_onboarding.tsx` outside `_app` layout
- Minimal header: logo only, no nav/menu/avatar
- Content: centered vertically + horizontally, `max-w-3xl`
- Subtle background differentiation (gradient or pattern)
- `OnboardingGuard` redirects to new route path

### 2. Entry Test UX — Dual-option with Emphasis

Replace current `StepCurrentBand` (grid of band buttons with tiny link) with a dual-card choice screen:

| Element | Entry Test (Primary) | Self-select (Secondary) |
|---------|---------------------|------------------------|
| Card size | Larger, border-primary | Smaller, border-muted |
| Heading | "Làm bài test nhanh" | "Tôi đã biết band" |
| Description | "Viết 150-250 từ, AI đánh giá chính xác trình độ (2-3 phút)" | "Tự chọn band hiện tại" |
| Button | Primary filled, large | Outline/ghost, normal |
| Visual weight | ~65% | ~35% |
| Badge | "Khuyến nghị" | None |

Layout: 2 cards side-by-side (desktop), stacked with entry test on top (mobile).

### 3. Scoring — Tiered Deduction

Post-AI deduction logic:
- `estimatedBand <= 6.0` → subtract 0.5
- `estimatedBand > 6.0` → subtract 1.0
- Floor at 4.0, round to nearest 0.5

Prompt adjustment: add conservative grading instruction for short diagnostic essays.

Display only `finalBand` to user (hide raw score).

## Touchpoints

- `apps/web/src/routes/_app/onboarding.tsx` → move to new layout
- `apps/web/src/routes/_app.tsx` → remove onboarding guard from here
- `apps/web/src/app/components/onboarding/` → all step components
- `apps/web/src/app/components/onboarding-guard.tsx` → update redirect target
- `apps/api/src/onboarding/onboarding.service.ts` → add deduction logic
- `apps/api/src/onboarding/entry-test-prompt-builder.ts` → conservative prompt
- `apps/web/src/router.tsx` → new layout route registration

## Risks

- Double-penalize (prompt + code deduction) may be too harsh → test empirically
- Route restructure must not break existing guard logic
- "Adjust manually" escape hatch preserved for user trust

## Next Steps

Create implementation plan with `/ck:plan`.
