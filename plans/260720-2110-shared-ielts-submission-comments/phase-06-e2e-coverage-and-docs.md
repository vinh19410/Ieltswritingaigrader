---
phase: 6
title: "E2E coverage and docs"
status: pending
priority: P2
effort: "0.5d"
dependencies: [5]
---

# Phase 6: E2E coverage and docs

## Overview

Authenticated E2E for share lifecycle + comments; update project docs for architecture and user-visible behavior.

## Requirements

- Functional E2E (best-effort with existing Playwright auth storage):
  - Owner enables share, copies token path
  - Second session or same user as viewer loads shared page
  - Post public + anonymous comment; edit/delete own
  - Disable share → shared page not found
  - Assert rewrite generate not requested on shared page (network spy) when cache present or absent
- Docs updates (minimum required):
  - `docs/system-architecture.md` (collections, routes, privacy)
  - `docs/project-changelog.md`
  - `docs/codebase-summary.md` if module list is maintained
  - Optional only if claims already present: `README.md`, PDR, roadmap, code-standards

## Related Code Files

- Create: `e2e/` or existing Playwright specs path for shared submissions
- Modify: docs listed above
- Reference: existing `test:e2e` scripts in root package.json

## Implementation Steps

1. Add focused Playwright spec using project auth state.
2. If dual-user hard in CI, simulate owner+viewer with same user still covers most authz for own comments; document owner-cannot-delete-others as API unit coverage if second user unavailable.
3. Update docs dates/claims accurately.
4. Run e2e profile or subset if full suite heavy.

## Success Criteria

- [ ] E2E or documented API-level coverage for acceptance matrix
- [ ] Docs reflect share collections, routes, privacy rules
- [ ] Changelog entry for feature

## Risk Assessment

- Multi-user E2E may be blocked by single storage state — fall back to API tests for cross-user authz (already phase 3).
- Doc drift — only update claims proven by implementation.

## Tests / Validation

```bash
# Playwright testDir is ./tests/e2e (playwright.config.ts)
pnpm run test:e2e -- tests/e2e/shared-submission-comments.spec.ts
# or with project auth profile when available:
pnpm run test:e2e:profile -- tests/e2e/shared-submission-comments.spec.ts
pnpm run typecheck
pnpm run check
```

If multi-account E2E is blocked, keep cross-user delete/edit negative cases in API unit tests (phase 3) and document in changelog/report.

<!-- Updated: Validation Session 1 - e2e path + multi-user fallback -->
