---
title: "Navigation flow scout report"
date: 2026-05-24
status: complete
---

# Navigation Flow Scout Report

## Summary

Current app already uses redirect-style flow for essay submission. Sidebar still exposes `Submit` and `Results` as top-level items. Plan should hide those two menu entries while keeping routes and redirects.

## Findings

| Area | Finding |
| --- | --- |
| Sidebar | `apps/web/src/app/components/app-sidebar-menu.tsx` defines `navigationItems` with `questions`, `submit`, `results`, `tracking`, `drills`, `plans`. |
| Route map | `apps/web/src/app/app-section-routes.ts` maps `/submit` and `/results`; keep this for URL routes. |
| Question redirect | `apps/web/src/app/app-shell.tsx` stores selected question, clears old result, then navigates to `/submit`. |
| Submit redirect | `apps/web/src/app/app-shell.tsx` generates mock grading result, stores it, then navigates to `/results`. |
| Results guard | `apps/web/src/routes/results.tsx` shows an empty state when no grading result exists. |
| Docs | README and architecture docs describe Submit/Results routes. This remains accurate if they become internal routes. |

## Recommendations

- Hide `submit` and `results` only from visible sidebar navigation.
- Keep `AppSection` and route mapping unchanged unless implementation finds type pressure.
- Highlight `Questions` while users are on `/submit` or `/results`, because those screens belong to the writing flow.
- Remove unused sidebar icons and disabled checks after hiding the items.
- Verify with `pnpm run typecheck`, `pnpm run build`, and browser smoke testing if possible.

## Unresolved Questions

None.
