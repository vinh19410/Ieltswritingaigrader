---
phase: 5
title: "Web shared route, comments UI, cached rewrite"
status: pending
priority: P1
effort: "1d"
dependencies: [3, 4]
---

# Phase 5: Web shared route, comments UI, cached rewrite

## Overview

Authenticated mobile-friendly `/shared/$shareToken` page composing read-only `GradingResults` (or equivalent), cached-only rewrite, and comments section. Outside product device gate.

## Requirements

- Functional:
  - Route outside `/_app` and `/_fullscreen` ProductDeviceGuard
  - Require sign-in; **must** `navigate({ to: '/sign-in', search: { returnUrl: `/shared/${token}` } })` — do **not** copy `_app` redirect that omits returnUrl
  - Add `/shared/` to `SAFE_RETURN_PREFIXES`; pure test allow `/shared/abc`, reject `//evil`
  - Wrap with `AuthTokenProvider` for API calls; **no** `ProductDeviceGuard` / `OnboardingGuard`
  - Render shared essay + grading with **current** result UI parity (no paragraphFeedback UI revival)
  - Rewrite section shows cache if present (`hasReplayableCachedData`); incomplete/absent cache → hide; **never** generate without submissionId
  - Make `onNewEssay` optional / hide `ResultActionsSection` share+new-essay on shared page
  - Comments: list page/limit, post (public/anonymous toggle), edit/delete own
  - 404 UI when share missing/disabled
  - Token hygiene for capability URL: set referrer policy for shared page (or app-wide `no-referrer` if already acceptable); scrub `/shared/<token>` from Sentry `beforeSend`; mask GA/FB page_path on `/shared/*` so full token is not shipped to analytics
- Non-functional:
  - Phone-usable layout (single column ok)
  - Author label never shown
  - Comment text as React text nodes (no `dangerouslySetInnerHTML`)

## Architecture

### Routing

- New file route e.g. `apps/web/src/routes/shared.$shareToken.tsx`
- Layout options:
  - Minimal shell (logo + sign-out) without sidebar, or
  - Lightweight layout route `_shared.tsx` without ProductDeviceGuard/OnboardingGuard
- Prefer **no onboarding force** on shared view so invitee can comment immediately (align with issue: avoid onboarding flow). If product requires onboarding elsewhere, shared remains exception.

### Rewrite cached-only

**Critical existing bug for shared view:** `grading-full-essay-rewrite-section.tsx:54` is `if (!submissionId) return null;` which hides the entire section even when cache props are populated. `shouldFetchRewrite` already returns false without submissionId (`grading-rewrite-section-display-model.ts:55-59`).

Required change:

1. Replace early null guard with: hide only when there is no submissionId **and** no replayable cached rewrite data (use `getRewriteSectionCacheAvailability`).
2. Keep `enabled: shouldFetchRewrite(...)` so no generate call without submissionId.
3. Shared API mapper never sends `submissionId` → no fetch.
4. Extend `apps/web/test/grading-rewrite-section-display-model.test.ts` and/or component-level pure helper tests for cache-only visibility.

Update display-model helpers only if needed for the visibility predicate (prefer pure exported helper for TDD).

### Comments UI

- `SharedCommentsSection`: infinite/cursor load more optional; first page 20
- Forms: textarea max 2000, identity radio/toggle
- Optimistic updates optional; prefer invalidate queries

### Auth return URL

- Add `/shared/` to `SAFE_RETURN_PREFIXES` in `auth-return-url.ts`
- Unit tests for sanitize allow `/shared/abc` reject `//evil`

## Related Code Files

- Create: `apps/web/src/routes/shared.$shareToken.tsx`
- Create: `apps/web/src/app/components/shared-comments-section.tsx`
- Create: query options for shared submission + comments
- Modify: `grading-full-essay-rewrite-section.tsx`, `grading-rewrite-section-display-model.ts` (+ tests)
- Modify: `GradingResults` for read-only mode if New Essay must hide on shared page (`onNewEssay` optional / hide actions)
- Modify: `auth-return-url.ts` (+ tests if exist)
- Modify: i18n strings

## Implementation Steps (TDD)

1. Tests for rewrite section: with cache without submissionId → renders; without both → null/empty; never calls API.
2. Tests for return URL prefix.
3. Implement route + auth gate + data fetch.
4. Compose grading UI read-only (hide share dialog / new essay on shared page).
5. Implement comments section + mutations.
6. Run web unit tests; typecheck.

## Success Criteria

- [ ] `/shared/$token` works on phone viewport (no device block)
- [ ] Sign-in round-trip preserves return URL
- [ ] Cached rewrite visible without generation
- [ ] Comments CRUD UI matches authz
- [ ] Shared page does not expose share-owner controls for viewers

## Risk Assessment

- Reusing `GradingResults` forces New Essay — make actions optional.
- OnboardingGuard not present — intentional.
- routeTree.gen.ts regenerates via Vite plugin — run dev/build once if needed.

## Tests / Validation

```bash
node --import tsx --test apps/web/test/grading-rewrite-section-display-model.test.ts apps/web/test/product-device-guard.test.ts
# after adding auth-return-url / shared helpers tests:
node --import tsx --test apps/web/test/*.test.ts
pnpm --filter @writebuddy/web typecheck
```

Also extend `product-device-guard.test.ts` route-source checks so new shared route files do **not** wrap `ProductDeviceGuard` (same pattern as public routes assertions around lines 37-55).

<!-- Updated: Validation Session 1 - rewrite null-guard evidence + web test commands -->
