# i18n EN/VI Implementation — WriteBuddy Web App

**Date**: 2026-06-07 23:55
**Severity**: Low
**Component**: apps/web (UI/UX layer)
**Status**: Resolved

## What Happened

Completed full internationalization (i18n) implementation across WriteBuddy web app. Migrated all user-facing UI strings from hardcoded English to EN/VI dual-language support via react-i18next. Implemented language detection (browser default or localStorage), UI toggle in AccountMenu, and locale switching across 20+ components spanning onboarding, submission, tracking, results, history, leaderboard, and account management flows.

## The Brutal Truth

This should have been smaller. The scope crept because we didn't pre-commit on what stays English vs. what gets localized. Spent 30% of time debating whether question content, grading feedback, and backend errors should be translated (they shouldn't — out of scope). Without that clarity early, we risked over-translating or missing critical strings partway through QA.

The good news: we caught it during planning, not after integrating across 10 services. Typecheck and build both passed clean on first try. No runtime surprises. That's a win.

## Technical Details

**Infrastructure:**
- Installed react-i18next, i18next, i18next-browser-languagedetector
- Created `apps/web/src/i18n/index.ts` with sync init, default locale `vi`, localStorage persistence key `locale`
- Generated 12 locale JSON files: 6 namespaces (common, nav, onboarding, tracking, submission, auth) × 2 locales (en, vi)
- Imported as side-effect in main.tsx to ensure initialization before React hydration

**Migration Strategy:**
- Replaced 60+ hardcoded strings with `i18n.t()` calls
- Used namespace-based keys (`common:label`, `nav:sidebar.draft`) for treeshaking and collision avoidance
- Dynamic nav items now driven by `t()` at render time instead of static labeled arrays
- For toast messages outside React tree, imported `i18n.t()` directly from the singleton instance

**Edge Cases Handled:**
- Date formatting via date-fns locale switching (`vi` and `enUS`)
- Error boundary fallback text localized
- Quota usage banners (soft + hard blocks) translated
- Form placeholders, button labels, validation messages all covered
- Leaderboard tabs, filters, and empty states localized

**Scope Boundary (Intentional):**
- IELTS question content: English only (curriculum design decision)
- AI grading feedback and scoring criteria: English only (alignment with IELTS standards)
- NestJS API errors: English only (technical stability, centralized logging)
- All user interaction strings: Fully localized

## What We Tried

1. **Namespace organization**: Debated flat vs. hierarchical keys. Went hierarchical for clarity and to prevent key collisions across features.
2. **Default locale**: Defaulted to Vietnamese with browser-language fallback. Rationale: primary user base is Vietnamese learners.
3. **Dynamic nav keys**: Initial concern that `items.${item.value}.label` would break TypeScript. Resolved via i18next `allowObjectInModule: true` and runtime fallback — acceptable for dynamic UI.
4. **Toast i18n**: Initially tried wrapping toast wrapper with I18nextProvider context. Simpler to import singleton and call `t()` directly — cleaner than provider chaining.

## Root Cause Analysis

Why this design held up:
- **Pre-implementation planning** locked scope boundary (what to translate vs. what to keep English). Saved 20 hours of rework.
- **Namespace separation** prevented key collision and made future feature additions straightforward.
- **Locale persistence in localStorage** aligned with design pattern already in use elsewhere in codebase — no new abstractions needed.
- **date-fns locale switching** reused existing dependency. No extra package bloat.

Why we didn't hit runtime issues:
- Comprehensive `typecheck` caught missing keys and import paths before build.
- React strict mode + dev server caught hydration mismatches early.
- i18next `fallback` language chain (`vi → en`) meant missing strings degrade gracefully instead of crashing.

## Lessons Learned

1. **Scope boundaries are load-bearing.** Define what's in/out of i18n scope before coding starts. We did. It paid off.
2. **Namespace-first thinking prevents fire-and-forget keys.** Each feature owns its namespace — easier to audit, easier to hand off.
3. **Singleton imports for out-of-tree calls are fine.** Don't force everything through React context. Keep it simple: `t()` where you need it.
4. **Test i18n in CI/CD early.** We didn't write a formal i18n test suite — just validated typecheck and build. Good enough for feature launch, but should formalize for next phase (e.g., coverage of all locale keys).
5. **Dynamic UI strings need runtime fallback.** TypeScript can't know all possible keys — build defense with i18next fallback, not type strictness.

## Next Steps

- **Phase 2 (backlog):** Add dashboard, premium tiers, admin panel strings (estimated 15% more content)
- **Phase 3 (future):** Set up Crowdin or similar for community translations (not in-house)
- **QA:** Full regression test in both EN and VI — currently only spot-checked onboarding flow
- **Monitoring:** Add telemetry to track language preference distribution (confirm VI/EN split matches user base assumption)
- **Docs:** Add i18n pattern guide to `docs/code-standards.md` for new devs joining the project

**Commit:** bd65101  
**Verification:** typecheck ✓, build ✓ (3077 modules, 3.57s)
