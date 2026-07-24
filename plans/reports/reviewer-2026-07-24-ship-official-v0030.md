# Pre-Landing Review — Official Ship develop → main (v0.0.30)

Date: 2026-07-24
Reviewer: code-reviewer (Staff Engineer pass)
Scope: product changes only, `git diff origin/main...HEAD` (agentkit/.claude/AGENTS.md noise ignored except security scan)

## Scope
- Commits: c7b1379 (admin sidebar nav), d54787c (phonetic prompt hardening), 3e91c56 (agentkit chore, low prio), merges #77/#78
- Product files: 10 changed, +186/-52
  - `apps/web/src/app/admin-nav.ts` (new)
  - `apps/web/src/app/admin-shell.tsx`
  - `apps/web/src/app/components/admin-sidebar-menu.tsx` (new)
  - `apps/web/test/admin-nav-active.test.ts` (new)
  - `apps/api/src/grading/grading-rewrite-prompt-builder.ts`
  - `apps/api/src/grading/grading-generated-rewrite-response.test.ts`
  - `apps/api/src/vocabulary/vocabulary-prompt-builder.ts`
  - `apps/api/src/vocabulary/vocabulary-prompt-builder.test.ts`
  - `docs/codebase-summary.md`, `docs/system-architecture.md` (minor)

## Verification performed
- Web nav test: PASS (2/2) — `node --import tsx --test test/admin-nav-active.test.ts`
- API prompt tests: PASS (12/12) — vocabulary + grading rewrite suites
- Auth: `apps/web/src/routes/admin.tsx` still wraps `AdminShell` in `AuthTokenProvider` + `AdminGate`; gating untouched (verified `apps/web/src/routes/admin.tsx:12-16`)
- Imports resolved: `./ui/sidebar`, `./writebuddy-logo` (`WriteBuddyIcon`) exist and match existing `app-sidebar-menu.tsx` pattern
- Secret scan of full diff (incl. agentkit chore): no live secrets — only manifest SHA hashes, skill docs, and env-var *name* references (`GEMINI_API_KEY`)

---

## Pre-Landing Review: 4 issues (0 critical, 4 informational)

### Pass 1 — CRITICAL (security, injection, race, auth bypass, XSS, secrets)
None. This is a presentational UI refactor plus static prompt-text additions.
- No new auth/authorization paths; admin gating unchanged.
- Prompt edits are compile-time constant strings — no user input interpolated, no injection surface.
- No XSS: all rendering via React text nodes / `lucide-react` icons, no `dangerouslySetInnerHTML`.
- No secrets committed in product files or agentkit noise.

### Pass 2 — INFORMATIONAL

1. [apps/web/src/app/admin-nav.ts:2] `AdminNavItem.to` is a closed union `"/admin" | "/admin/feedback"`. Adding a third admin route requires editing this type in two spots (type + `NAV` array in `admin-sidebar-menu.tsx`). Acceptable for 2 items; if the console grows, derive the union from the route tree or a single source-of-truth `NAV` const. No action required to ship.

2. [apps/web/src/app/admin-nav.ts:14] Exact-match rule returns `false` for `/admin/` (trailing slash) — asserted intentional by test. TanStack Router normalizes trailing slashes by default, so this is safe in practice. Worth a one-line comment noting the reliance on router normalization; non-blocking.

3. [apps/api/src/grading/grading-rewrite-prompt-builder.ts:120-124 vs apps/api/src/vocabulary/vocabulary-prompt-builder.ts:36-39] Phonetic hardening rules are near-duplicated across the two prompt builders (schwa/stress/length guidance + "NEVER use English respelling" list). Grading adds the multi-word phrase rule (correct — collocations are multi-word; vocabulary is single-word, so the divergence is intentional). Consider extracting the shared respelling-forbid block into one exported constant to prevent future drift. Non-blocking.

4. [apps/web/src/app/components/admin-sidebar-menu.tsx:44,64,68 etc.] Relies on shadcn sidebar internal `group-data-[collapsible=icon]:hidden` utility classes. This mirrors the existing `app-sidebar-menu.tsx` convention, so it is consistent, but it couples the component to sidebar-primitive internals. No change needed; noted for awareness.

### Test coverage
- `isAdminNavItemActive` well covered incl. boundary `/admin/feedbackx` (negative) and nested `/admin/feedback/123` (positive).
- Prompt builders assert the new forbid-respelling / British-preference lines are present in both system prompts.
- No behavioral gap identified.

## Positive observations (risk calibration)
- Good extraction of `isAdminNavItemActive` into a pure, unit-tested helper decoupled from React/router — reduces regression risk on the active-state logic.
- Auth boundary correctly left intact; refactor is purely view-layer.

## Metrics
- Type Coverage: full (strict union types, no `any` introduced)
- Test results: web 2/2, api 12/12 PASS
- Linting: not separately run; no obvious violations in diff

## Unresolved questions
None.

---

Status: DONE
Summary: Official ship diff (admin sidebar refactor + phonetic prompt hardening) is production-ready. Zero critical issues; 4 minor informational notes. Auth gating intact, no secrets, all focused tests pass (web 2/2, api 12/12).
Concerns/Blockers: None blocking. Optional follow-ups: dedupe phonetic respelling rules across the two prompt builders; consider deriving admin nav union from a single source if the console grows.
