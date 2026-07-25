# Journal: Admin users list plan (2026-07-25)

## Context

User: `/ak-plan --github --advice` — admin menu Users table + overall hiện tại. Scope **A EXPANSION** + overall = latest graded `overallBand`.

## What happened

- Scout OK: `plans/reports/scout-2026-07-25-admin-users-list.md`
- Researchers + kongming: API usage limit — skipped; controller locked design from scout
- Scaffold: `plans/260725-1509-admin-users-list-with-overall-band/`
- Hard mode: self red-team (reviewer agents limited); applied `universe` field + Clerk SDK verify cook-gate
- GitHub issue with `ready to review`

## Decisions

- Clerk-first default; Mongo-first when sort=lastGradedAt|overallBand
- Plan from `subscriptions` (free fallback); never `user_settings.currentBand`
- Defer user detail route
- Clone Feedback inbox UI; batch Clerk ≤100 like leaderboard

## Impact

Plan ready for review/cook. No code implemented.

## Follow-ups

- Re-run kongming if API budget returns before cook
- Verify Clerk `getUserList` query/orderBy on installed SDK during Phase 1
