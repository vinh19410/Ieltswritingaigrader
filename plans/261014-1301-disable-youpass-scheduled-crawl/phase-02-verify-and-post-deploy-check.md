---
phase: 2
title: "Verify suites + post-deploy check"
status: completed
priority: P2
effort: "0.25h"
dependencies: [1]
---

# Phase 2: Verify suites + post-deploy check

## Goal
Nothing else regressed, and production stops producing `youpass-scheduled` runs.

## Files to Create / Modify
- None (verification only; fixes go back to phase 1 files).

## Steps
1. `pnpm --filter @writebuddy/api test` and `pnpm run check`.
2. `pnpm run dev`, confirm the API boots without Nest DI errors, then with an admin session click
   "Quét thủ công" at `/admin/questions` (or `POST /admin/questions/crawl`) and confirm `202` and the
   status poll still work. Dry-run CLI: `pnpm --filter @writebuddy/api crawl:writing-questions` (no `--apply`).
3. After deploy (features merge into `develop`; prod deploys from the `main` release), after the next
   Monday 03:00 server time, query prod `crawl_runs` for records with `source: 'youpass-scheduled'`
   newer than the deploy time → expect none.

## Verification
- `pnpm --filter @writebuddy/api test && pnpm run check`
- Post-deploy Mongo check returns 0 new `youpass-scheduled` runs.
