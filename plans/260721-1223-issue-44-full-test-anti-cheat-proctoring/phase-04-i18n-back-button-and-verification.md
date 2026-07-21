---
title: "Phase 4: i18n, Back hide, verification"
status: todo
priority: P1
effort: "1.5h"
dependencies: [3]
---

# Phase 4: i18n, Back hide, verification

## Overview

Add vi/en proctor strings, hide fullscreen layout Back during active Full Test session, run typecheck + unit tests, confirm no regressions on full-test store tests.

## Requirements

- Functional: i18n keys under `fullTest.proctor.*` for title, remaining, final warning, return CTA, force-submit status if needed
- Functional: `_fullscreen` hides Back when `pathname === "/full-test"` **and** store has both task questions (session active). Show Back on setup `/full-test/setup` (or whatever setup path is) and results
- Non-functional: typecheck green; unit tests green

## Related Code Files

- Modify: `apps/web/src/i18n/locales/vi/common.json`
- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/src/routes/_fullscreen.tsx`
- Verify: routes under full-test

## Implementation Steps

1. Confirm full-test route paths (`/full-test`, setup, results).
2. Hide Back when active session path matches.
3. Add i18n keys both locales (title uses fixed Vietnamese phrase as product requirement even in EN if specified — use same **"XIN HÃY QUAY LẠI BÀI LÀM"** for title in both locales per AC; remaining/CTA can be localized).
4. Run:
   - `node --test apps/web/src/app/components/full-test-proctor-violation-reducer.test.ts`
   - `node --test apps/web/test/app-flow-store-full-test-session.test.ts`
   - `pnpm --filter @writebuddy/web typecheck`
5. Quick manual: Back visible on setup, hidden on session.

## Todo

- [ ] i18n vi/en
- [ ] Hide Back on active session
- [ ] Unit tests + typecheck green

## Success Criteria

- [ ] No English missing-key flash for proctor UI
- [ ] Cannot SPA-navigate away via Back during session
- [ ] Verification commands exit 0

## Risk Assessment

- Wrong path check: scout route tree before gating
- Store subscription in layout: prefer lightweight selector for `task1Question && task2Question && pathname === '/full-test'`
