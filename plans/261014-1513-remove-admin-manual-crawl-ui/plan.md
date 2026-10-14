---
title: "Remove admin manual crawl UI section"
description: "Remove the 'Quét thủ công' button and crawl-status banner from /admin/questions; keep backend crawl endpoints and CLI intact."
status: in-progress
priority: P2
effort: 0.5h
issue: 
branch: feat/remove-admin-manual-crawl-ui
tags: [web, admin, cleanup, docs]
blockedBy: []
blocks: []
created: 2026-10-14
---

# Remove admin manual crawl UI section

## Overview

Follow-up to issue #273 (PR #274/#275): the weekly YouPass crawl cron was disabled; the on-demand
crawl remained reachable via CLI (`crawl:writing-questions`) and the admin "Quét thủ công" button at
`/admin/questions`. The request now removes the manual-scan UI section entirely: the button, the
crawl-status banner, and the now-dead frontend wiring (hook, API client functions, query options).

Scout facts (all verified on `develop` @ `6f40c29`):

- Button owner: `apps/web/src/app/components/admin-questions-toolbar.tsx:87-96` ("Quét thủ công"),
  props `isCrawlRunning`/`onCrawlClick` at lines 18-19, rendered from `admin-questions-list.tsx:124-125`.
- Crawl-status banner: `apps/web/src/app/components/admin-questions-list.tsx:128-145` ("Lượt quét
  gần nhất" Alert); its helpers/imports used only there: `formatWhenVi` (21-24), `Alert`/`AlertTriangle`
  (3, 10), `Badge` (11, 133).
- Hook: `apps/web/src/app/hooks/use-admin-crawl.ts` — only imported by `admin-questions-list.tsx:8`.
- API client: `apps/web/src/app/api-client.ts:1096-1114` — `triggerAdminCrawl`, `getAdminCrawlStatus`;
  types `AdminCrawlTriggerResponse`/`AdminCrawlStatusResponse` imported at line 1 from
  `@writebuddy/contracts`.
- Query options: `apps/web/src/app/server-state-query-options.ts:214-221` —
  `adminCrawlStatusQueryOptions`; `getAdminCrawlStatus` imported at line 2.
- Backend surface stays: `POST /admin/questions/crawl`, `GET /admin/questions/crawl-status`
  (`AdminWritingQuestionsController`), contracts `packages/contracts/src/admin-crawl-contracts.ts`,
  CLI `crawl:writing-questions` — untouched by this plan.
- No web unit/e2e test references crawl UI (grep over `apps/web` tests and `tests/` returns nothing);
  no test renders `AdminQuestionsToolbar`/`AdminQuestionsList` today. Render-test convention exists
  (`apps/web/test/admin-question-learning-surfaces-tabs.test.tsx`, `renderToStaticMarkup`).
- Docs referencing the button or the crawl pipeline remit: `README.md:160`, `README.md:85`
  (content-editor role described as covering "the crawl/publish pipeline" — stale after removal),
  `docs/deployment-guide.md:288,290`.

## Outcome / Constraints / Non-goals

- **Outcome**: `/admin/questions` no longer shows the "Quét thủ công" button or the crawl-status
  banner; no dead crawl UI code remains in `apps/web`.
- **Constraints**: backend endpoints, contracts package, crawler service, CLI command, and the
  in-process mutex behavior stay unchanged; existing web suites stay green.
- **Non-goals**: no backend/API/contract changes; no removal of `crawl_runs` history or drafted
  questions; no new UI replacement for the crawl action; no e2e test changes.

## Approach

Pure frontend deletion of the UI section plus its exclusive wiring, with docs updated to describe
the CLI as the only on-demand crawl path. TypeScript's excess-property/arity checks make any missed
caller a compile error, and a grep gate proves zero residual references.

## Test strategy (--tdd)

Pure removal, so no test asserts "deleted code stays deleted" (tautology). Two real guards:

1. **Toolbar render test (new, `apps/web/test/admin-questions-toolbar.test.tsx`)** — asserts the
   surviving controls (Search input+button, Task select, Status select, "Add question") still render
   and no "Quét thủ công" text appears. This guards the surviving surface against accidental
   collateral deletion of adjacent JSX, not the deleted code. Follows the existing
   `renderToStaticMarkup` convention in `apps/web/test/`.
2. **Type + grep gates** — removing the required `isCrawlRunning`/`onCrawlClick` props makes any
   residual *caller* a compile error; but `apps/web` runs `strict: false` with no `noUnusedLocals`
   (`tsconfig.base.json:16`, `apps/web/tsconfig.json:5`), so dead *imports/types* pass silently —
   the grep gate below is the guard for those.

Verification matrix:

- `pnpm --filter @writebuddy/web typecheck` — catches residual prop/function callers.
- `pnpm --filter @writebuddy/web test` — existing suites + the new toolbar render test pass.
- `pnpm --filter @writebuddy/web build` — production build passes.
- `grep -rn "Quét thủ công\|useAdminCrawl\|triggerAdminCrawl\|getAdminCrawlStatus\|adminCrawlStatusQueryOptions\|AdminCrawlTriggerResponse\|AdminCrawlStatusResponse\|formatWhenVi" apps/web/src` — returns nothing.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Remove crawl UI code](./phase-01-remove-crawl-ui-code.md) | Completed |
| 2 | [Update docs + verify suites](./phase-02-update-docs-and-verify.md) | Completed |

## Key files

- Modify: `apps/web/src/app/components/admin-questions-toolbar.tsx`, `apps/web/src/app/components/admin-questions-list.tsx`, `apps/web/src/app/api-client.ts`, `apps/web/src/app/server-state-query-options.ts`
- Delete: `apps/web/src/app/hooks/use-admin-crawl.ts`
- Modify (docs): `README.md`, `docs/deployment-guide.md`

## Acceptance criteria

- Toolbar renders Search / Task / Status filters + "Add question" only — no crawl button, no crawl props.
- New toolbar render test passes and asserts the surviving controls + absence of "Quét thủ công".
- `admin-questions-list.tsx` renders no crawl-status Alert; hook file deleted; api-client and
  query-options expose no crawl functions.
- Grep gate (above, incl. `AdminCrawl*` type names and `formatWhenVi`) returns nothing under `apps/web/src`.
- Web typecheck, test, build all pass; docs no longer instruct admins to use "Quét thủ công" and no
  longer attribute the crawl pipeline to the content-editor role (`README.md:85`).

## Unresolved questions

- Backend surface intentionally kept per scope (UI-only request): `POST /admin/questions/crawl`
  stays reachable by `content-editor` role with no per-route throttle. After this change no
  in-product client calls it. Follow-up recommendation (not in scope): narrow the route to
  `admin`-only and/or add a per-route throttle — requires user sign-off since it is a backend
  contract/authorization change.

## Validation Log

### Session — 2026-10-14

#### Verification Results
- **Tier:** Light (Fact Checker × 2 reviewers)
- **Claims checked:** 28 sampled across 3 files
- **Verified:** 27 | **Failed:** 1 (docs inventory incomplete — `README.md:85`, accepted as Finding 3)

## Red Team Review

### Session — 2026-10-14
**Findings:** 8 after dedup (6 accepted, 2 rejected)
**Severity breakdown:** 0 Critical, 1 High, 7 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | `POST /admin/questions/crawl` remains open to `content-editor` (`admin-writing-questions.controller.ts:74`), no per-route throttle; keep-endpoint decision lacks threat-model note | High | Reject (scope) — backend untouched is the locked Non-goal per the UI-only request; recorded as follow-up recommendation in Unresolved questions | — |
| 2 | "Type system as regression guard" overstated (`strict:false`, no `noUnusedLocals`/eslint); grep gate missing `AdminCrawlTriggerResponse`, `AdminCrawlStatusResponse`, `formatWhenVi` | Medium | Accept | plan.md Test strategy, phase-01 |
| 3 | No behavioral verification of the surviving toolbar; `README.md:85` content-editor "crawl/publish pipeline" remit becomes stale (docs inventory miss) | Medium | Accept | plan.md, phase-01 (render test), phase-02 (README:85) |
| 4 | Removed banner was the only admin-UI surface for crawl failure observation; docs rewrite must name the replacement observation path (CLI exit code/stdout, `crawl_runs`) | Medium | Accept | phase-02 |
| 5 | "Endpoint remains for API clients" is false — no non-product client exists; rewrite must say "retained for operator-triggered curl, no in-product client" | Medium | Accept | phase-02 |
| 6 | Step order 4↔5 deletes provider before consumer (intermediate type-broken state); Risks wording invites re-adding deleted code | Medium | Accept | phase-01 |
| 7 | Docs grep gate "contexts still true" contradicts zero-match intent; verified exactly 3 "Quét" occurrences pre-change, all covered by edits — gate must be unconditional | Medium | Accept | phase-02 |
| 8 | Broken/ambiguous gate sentence in phase-01 Tests/validation | Medium | Accept | phase-01 |

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-remove-crawl-ui-code.md`, `phase-02-update-docs-and-verify.md`
- Decision deltas checked: 6 (render test added; grep patterns extended; step order flipped; docs inventory + README:85 edit; observation-path sentence; unconditional gates)
- Reconciled stale references: 3 (test-strategy rationale, acceptance criteria, docs list)
- Unresolved contradictions: 0
