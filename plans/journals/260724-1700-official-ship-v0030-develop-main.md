# Official Ship: develop → main (v0.0.30)

**Date**: 2026-07-24 17:00  
**Severity**: Low (routine release)  
**Component**: Admin UI nav, API phonetic prompt builders  
**Status**: Resolved  

---

## What Happened

Shipped v0.0.30 from develop → main. Two product changes: the admin panel dropped its header-tab navigation in favour of a left sidebar (issue #76, PR #77), and the phonetic prompt builders in both the grading-rewrite and vocabulary services got hardened against English respelling (PR #78). A chore commit bundled agentkit adapter updates and updated claude rules. Origin/main was merged into develop before the ship to keep the branches in sync.

Patch bump: 0.0.29 → 0.0.30. Tracking issue: #79.

---

## The Brutal Truth

This was a clean ship. No drama, no last-minute fires. The pre-landing review came back with 0 criticals — which was a relief because the admin sidebar refactor touched the shadcn sidebar primitive's internal utility classes (`group-data-[collapsible=icon]:hidden`), exactly the kind of coupling that tends to bite you six months later when the upstream component library does a major version and silently drops those classes. It's noted, it's fine for now, but it's the kind of debt that accumulates invisibly.

The phonetic prompt duplication finding (two nearly identical respelling-forbid blocks across `grading-rewrite-prompt-builder.ts` and `vocabulary-prompt-builder.ts`) is a small source of future drift. Right now the divergence is intentional — multi-word phrase guidance makes sense for collocations but not single-word vocabulary. But that distinction lives in no comment anywhere in the codebase. Future maintainers will either cargo-cult the duplication or merge them incorrectly. A single exported constant with a clear docstring would have cost 15 minutes and paid dividends. We didn't do it this sprint.

---

## Technical Details

- **Tests**: 393 passed, 0 failed across `@writebuddy/contracts` (35), `@writebuddy/web` (114), `@writebuddy/api` (244), `@writebuddy/blog` (typecheck only). Total wall time: 8.293s via turbo with 50% cache hit.
- **Typecheck**: clean across all TS packages; `@writebuddy/blog` has 14 Astro deprecation hints (non-blocking, pre-existing).
- **Pre-landing review**: 0 critical, 4 informational — admin nav closed union coupling, trailing-slash active-state assumption, duplicated phonetic forbid block, shadcn sidebar internal class coupling.
- **Auth boundary**: `apps/web/src/routes/admin.tsx` wraps `AdminShell` in `AuthTokenProvider` + `AdminGate` — confirmed untouched.
- New files: `admin-nav.ts`, `admin-sidebar-menu.tsx`, `admin-nav-active.test.ts`.

---

## What We Tried

Nothing failed this iteration. The admin sidebar was extracted from `admin-shell.tsx`, a pure helper `isAdminNavItemActive` was unit-tested, and the prompt builders had the forbid-respelling lines added with tests asserting exact string presence. Straightforward.

---

## Root Cause Analysis

N/A — no failure. The two informational items worth thinking about:

1. **Phonetic prompt duplication** originated from the two services evolving in parallel sprints without a shared constants file for prompt fragments. Each builder was written to be self-contained; that worked fine individually but produced drift risk at the seam.

2. **Shadcn internal class coupling** is an upstream pattern choice, not a local mistake. `app-sidebar-menu.tsx` already used the same convention; `admin-sidebar-menu.tsx` followed it correctly. The debt is architectural (depends on shadcn internals staying stable), not a code quality failure.

---

## Lessons Learned

- Prompt fragment deduplication should be done at the time of the second copy, not deferred. The second time you write the same `NEVER use English respelling` block is the moment to extract it. This is DRY — not gold-plating.
- Trailing-slash normalization assumptions deserve a one-line comment at the point of the guard clause. The test covers the behavior, but the *reason* (TanStack Router normalizes trailing slashes) is invisible at the call site.
- A 393-test suite finishing in 8.3s with 50% turbo cache is a good developer experience. Don't let that degrade — cache invalidation from config drift is invisible until it's painfully slow.

---

## Next Steps

- [ ] Extract shared phonetic respelling-forbid rules into a single exported constant (low priority, pre-emptive DRY). Non-blocking.
- [ ] Add a comment in `admin-nav.ts` line 14 referencing router trailing-slash normalization. 5-minute task.
- [ ] If admin console grows beyond 2 routes, derive the `AdminNavItem.to` union from the `NAV` const rather than maintaining it in two places.
- [ ] Close tracking issue #79 after main merge confirms green.

---

*Pre-landing review report: `plans/reports/reviewer-2026-07-24-ship-official-v0030.md`*  
*Test report: `plans/reports/tester-2026-07-24-ship-official-v0030.md`*
