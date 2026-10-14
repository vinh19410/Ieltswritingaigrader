---
title: "Remove Admin Manual Crawl UI (Issue #278)"
date: 2026-10-14
summary: "Removed admin manual crawl UI from /admin/questions (issue #278); backend + CLI intentionally kept. Lesson: strict:false tsconfig means grep gates must cover TYPE names."
---

# Remove Admin Manual Crawl UI (Issue #278)

# Remove Admin Manual Crawl UI (Issue #278)

- **Date:** 2026-10-14
- **Issue:** #278 (follow-up of #273)
- **Branch:** `feat/remove-admin-manual-crawl-ui`
- **Mode:** Beta ship (PR to `develop`; stable stage follows via promotion PR `develop` -> `main`)

## Summary
Removed the admin manual crawl UI from `/admin/questions`: the "Quét thủ công" button and crawl-status banner. Deleted `apps/web/src/app/hooks/use-admin-crawl.ts`, `triggerAdminCrawl`/`getAdminCrawlStatus` from api-client, and `adminCrawlStatusQueryOptions`. Backend endpoints, contracts, and CLI intentionally kept — UI-only removal; manual crawl still reachable via `crawl:writing-questions`.

## Key Changes & Decisions
- TDD red-first: new render test `apps/web/test/admin-questions-toolbar.test.tsx` following the `renderToStaticMarkup` convention; test anchors later tightened to label elements.
- Plan red-team produced 8 findings, 6 applied: grep gates extended to removed TYPE names + `formatWhenVi`, steps reordered consumer-before-provider, README:85 content-editor remit fix, truthful endpoint-docs rewrite, unconditional zero-match docs gate, toolbar render test.
- Post-landing code review caught docs falsely claiming the CLI prints a summary on failure — the service rethrows before `printSummary`. Fixed, documented real 202/409 response bodies.

## Lessons
The web app tsconfig runs `strict:false` with no `noUnusedLocals`, so dead imports and unused types pass typecheck silently. Grep gates for any removal must match removed TYPE names, not just functions — typecheck will not catch leftovers for you.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
