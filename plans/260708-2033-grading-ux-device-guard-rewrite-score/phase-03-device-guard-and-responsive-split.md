---
phase: 3
title: "Device Guard And Responsive Split"
status: completed
priority: P2
dependencies: []
effort: "medium"
---

# Phase 3: Device Guard And Responsive Split

## Context Links

- Product app route group: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/_app.tsx`
- Fullscreen route group: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/_fullscreen.tsx`
- Media hook: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/hooks/use-media-query.ts`
- Essay split surface: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx`
- Full Test split surface: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/full-test-session.tsx`
- Result split surface: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- i18n: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/common.json`, `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/common.json`

## Overview

Gate product app surfaces by device capability: phones get unsupported notice, tablets in portrait get rotate notice, tablet landscape and desktop render the product. Tune split breakpoints so iPad Air landscape gets the two-column experience where existing layouts support it.

## Requirements

- Functional: wrap only product surfaces under `_app` and `_fullscreen`.
- Functional: do not block landing, sign-in, sign-up, legal, or other public non-product routes.
- Functional: phone-sized coarse-pointer viewport shows unsupported app notice.
- Functional: tablet portrait coarse-pointer viewport shows rotate landscape notice.
- Functional: tablet landscape renders app; iPad Air landscape gets split layout.
- Non-functional: avoid UA sniffing; use viewport, pointer, and orientation media queries.

## Architecture

Add a small `ProductDeviceGuard` component:

```text
_app -> AuthTokenProvider -> ProductDeviceGuard -> OnboardingGuard + AppShell
_fullscreen -> AuthTokenProvider -> ProductDeviceGuard -> Fullscreen shell + Outlet
```

Suggested queries:

- phone unsupported: `(pointer: coarse) and (max-width: 767px)`
- tablet portrait rotate: `(pointer: coarse) and (min-width: 768px) and (max-width: 1279px) and (orientation: portrait)`
- otherwise render children

Tune result grid from `xl:grid-cols-2` to a tablet-landscape-friendly breakpoint (`lg:grid-cols-2` or equivalent) after visual check.

## Related Code Files

- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/product-device-guard.tsx` — guard and notice UI.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/_app.tsx` — wrap app shell.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/_fullscreen.tsx` — wrap fullscreen shell.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx` — tablet landscape split breakpoint.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/common.json` — Vietnamese guard copy.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/common.json` — English fallback copy.
- Create or modify tests under `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/test/` if current TS test harness can cover media branches.

## Implementation Steps

### Tests Before

1. Add pure helper tests if guard classification is extracted:
   - coarse pointer + 390px => `unsupported-phone`;
   - coarse pointer + 820px + portrait => `rotate-tablet`;
   - coarse pointer + 1180px + landscape => `supported`;
   - fine pointer + narrow desktop => `supported`.
2. Add route wrapper smoke test only if existing web test harness supports React render; otherwise document manual viewport validation in Phase 5.

### Refactor

3. Create `ProductDeviceGuard` with centered, accessible notice UI.
4. Use existing `useMediaQuery`; add SSR-safe behavior if needed.
5. Wrap `_app` content after auth is loaded/signed in, preserving `OnboardingGuard`.
6. Wrap `_fullscreen` content so Full Test and fullscreen submit are also protected.
7. Adjust `GradingResults` grid breakpoint to split on iPad Air landscape.
8. Keep `EssaySubmission` and `full-test-session` existing `min-width: 1024px` split logic unless visual validation shows a gap.

### Tests After

9. Verify messages use i18n keys.
10. Verify no guard import is added to public route files.
11. Run web typecheck and manual viewport checks.

### Regression Gate

```bash
pnpm --filter @writebuddy/web typecheck
pnpm exec tsx --test apps/web/test/*.test.ts
```

## Success Criteria

- [x] Phone viewport on product route shows unsupported notice instead of app UI.
- [x] Tablet portrait on product route shows rotate notice.
- [x] Tablet landscape renders product UI.
- [x] Public auth/landing/legal routes are not wrapped by this guard.
- [x] iPad Air landscape can see split grading/writing layout where applicable.
- [x] Guard UI has readable contrast and keyboard-safe static controls.

## Risk Assessment

- Risk: desktop users with narrow windows get blocked. Mitigation: include `(pointer: coarse)` in blocking queries.
- Risk: iPadOS pointer/hover quirks. Mitigation: manual validation on Chromium emulation plus real-device/user check when available.
- Risk: route group wrapping accidentally hides auth redirect. Mitigation: keep existing auth checks before rendering guard content.

## Security Considerations

- Guard is UX-only, not authorization.
- Do not add sensitive user/session details to notice copy.
