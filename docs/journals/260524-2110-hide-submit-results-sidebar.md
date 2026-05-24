---
topic: hide-submit-results-sidebar
date: 2026-05-24
---

# Hide Submit Results Sidebar

## Context

Executed `plans/260524-2026-hide-submit-results-sidebar/plan.md`. Goal: remove `Submit` and `Results` from visible sidebar navigation while keeping them as internal essay-flow routes.

## What Changed

- Removed `Submit` and `Results` from the sidebar navigation item list.
- Mapped `/submit` and `/results` active sidebar state back to `Questions`.
- Kept `AppSection`, `APP_SECTION_ROUTES`, `/submit`, `/results`, question selection, and essay submission redirects intact.
- Updated docs and changelog to distinguish visible sidebar sections from internal writing-flow routes.
- Synced plan phase statuses and added a completion report.

## Verification

- `pnpm run typecheck`: pass.
- `pnpm run build`: pass.
- `pnpm run check`: pass.
- `git diff --check`: pass.
- Tester subagent: pass, no blockers.
- Code-reviewer subagent: pass, no findings.

## Decisions

- Kept route contracts stable instead of narrowing `AppSection`, because internal route state still needs `submit` and `results`.
- Accepted static route/component inspection as browser-smoke fallback because browser automation was unavailable and the plan allowed that mitigation.

## Follow-Up

- Add a UI smoke test for the sidebar label set and internal route parent highlighting when a browser runner is available.

## Open Questions

None.
