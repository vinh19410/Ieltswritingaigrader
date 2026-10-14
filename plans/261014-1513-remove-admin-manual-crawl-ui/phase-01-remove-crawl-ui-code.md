# Phase 01 — Remove crawl UI code

## Context

- Plan: [plan.md](./plan.md)
- Branch: `feat/remove-admin-manual-crawl-ui` (worktree `Ieltswritingaigrader-remove-admin-manual-crawl-ui`)
- Scope: delete the "Quét thủ công" trigger UI and its exclusive frontend wiring. Backend endpoints
  (`POST /admin/questions/crawl`, `GET /admin/questions/crawl-status`) and contracts stay.

## Requirements

1. `apps/web/src/app/components/admin-questions-toolbar.tsx`
   - Remove the "Quét thủ công" `Button` block (lines 87-96) and the `isCrawlRunning`/`onCrawlClick`
     entries from `AdminQuestionsToolbarProps` and the destructuring.
   - Drop now-unused imports `Loader2`, `RefreshCw` (line 1); update the component doc comment.
2. `apps/web/src/app/components/admin-questions-list.tsx`
   - Remove `useAdminCrawl` import (line 8), the hook call + `isCrawlRunning`/`lastRun` (lines 57-59),
     toolbar props `isCrawlRunning`/`onCrawlClick` (124-125), and the crawl-status `Alert` block (128-145).
   - Drop imports used only by the banner: `AlertTriangle` (line 3), `Alert…` (line 10), `Badge`
     (line 11) and the `formatWhenVi` helper (lines 21-24).
3. Delete `apps/web/src/app/hooks/use-admin-crawl.ts` (only consumer was step 2).
4. `apps/web/src/app/server-state-query-options.ts` (consumer first)
   - Remove `adminCrawlStatusQueryOptions` (214-221) and `getAdminCrawlStatus` from the api-client
     import (line 2).
5. `apps/web/src/app/api-client.ts` (provider last)
   - Remove `triggerAdminCrawl` (1096-1105) and `getAdminCrawlStatus` (1107-1114); remove
     `AdminCrawlTriggerResponse`, `AdminCrawlStatusResponse` from the `@writebuddy/contracts` type
     import list (line 1).
6. New render test `apps/web/test/admin-questions-toolbar.test.tsx` (TDD-style guard for the
   surviving surface): render `AdminQuestionsToolbar` with the reduced prop set via
   `renderToStaticMarkup` (convention: `apps/web/test/admin-question-learning-surfaces-tabs.test.tsx`)
   and assert — (a) the Search input, Search button, Task select, Status select, and "Add question"
   button all render; (b) the markup contains no "Quét thủ công" text. Keep it minimal: no react-query
   provider needed (the toolbar is a pure-props component after step 1).

## Implementation steps

1. Apply edits 1→6 in order: consumers before providers (steps 4-5) so the only typecheck run after
   all edits is meaningful.
2. Run typecheck once after ALL edits. Note: `apps/web` runs `strict: false` without
   `noUnusedLocals`, so typecheck proves no residual *callers* of removed props/functions remain;
   dead imports/types are proven gone by the grep gate below — never re-add removed code to make a
   mid-sequence error disappear (no mid-sequence typecheck runs).

## Tests / validation

- `pnpm --filter @writebuddy/web test` — existing suites + the new toolbar render test pass.
- `pnpm --filter @writebuddy/web typecheck` — passes (zero residual callers).
- `grep -rn "Quét thủ công\|useAdminCrawl\|triggerAdminCrawl\|getAdminCrawlStatus\|adminCrawlStatusQueryOptions\|AdminCrawlTriggerResponse\|AdminCrawlStatusResponse\|formatWhenVi" apps/web/src`
  — must return nothing (unconditional zero matches; `formatWhenVi` must not survive anywhere in src).

## Risks / rollback

- Risk: an import removed too eagerly breaks an unrelated usage — typecheck catches it; fix by
  scoping the removal to the crawl-only symbols listed above, not by restoring removed code.
- Rollback: single commit revert; no data, migration, or contract impact.
