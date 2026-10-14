# Phase 02 — Update docs + verify suites

## Context

- Plan: [plan.md](./plan.md)
- Depends on: [phase-01](./phase-01-remove-crawl-ui-code.md) completed.

## Requirements

Docs must stop presenting the admin manual-scan button as an available path and must not leave stale
claims about who can trigger crawls. The CLI command remains the documented on-demand crawl path; the
API endpoints remain server-side but no in-product client calls them anymore.

1. `README.md:160` — drop the `/admin/questions` "Quét thủ công" button mention; on-demand crawl is
   via `crawl:writing-questions` only (shared crawl service + mutex description still accurate).
2. `README.md:85` — the content-editor role is described as covering "the crawl/publish pipeline";
   reword to the publish pipeline only, with crawl on-demand as an operator-only action via CLI
   (content editors lose the crawl entry point with the button).
3. `docs/deployment-guide.md:288` — remove the button from the on-demand list.
4. `docs/deployment-guide.md:290` — the paragraph "From `/admin/questions`, clicking 'Quét thủ công'
   calls `POST /admin/questions/crawl`…" must be rewritten truthfully: the web UI no longer exposes
   the trigger and **no in-product client remains**; the endpoint is intentionally retained for
   operator-triggered API calls (curl) sharing the CLI's service and in-process mutex. Keep the
   `202`/`409` contract and the single-instance mutex caveat intact. Add one sentence naming the
   crawl-result observation path now that the status banner is gone: CLI exit code + stdout summary,
   and the `crawl_runs` Mongo collection (the removed banner was the only admin-UI failure surface).

## Implementation steps

1. Apply the four doc edits; keep surrounding runbook claims (draft-only upsert, no auto-publish,
   `crawl_runs` failure records) untouched.

## Tests / validation

- `pnpm --filter @writebuddy/web typecheck && pnpm --filter @writebuddy/web test && pnpm --filter @writebuddy/web build`
- `pnpm run check` (turbo build+typecheck across the monorepo)
- `grep -rn "Quét thủ công" apps/web/src` — nothing.
- `grep -rn "Quét" README.md docs/` — returns nothing, unconditionally (pre-change inventory: exactly
  3 occurrences — `README.md:160`, `docs/deployment-guide.md:288,290` — all covered by edits above;
  no "context still true" exceptions apply).

## Risks / rollback

- Risk: docs drift (leftover crawl-button claims beyond the inventoried lines) — the unconditional
  grep gates cover the literal string; the README:85 remit claim is covered by edit 2.
- Rollback: revert commit; docs-only + frontend-only surface.
