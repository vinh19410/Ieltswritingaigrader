# Tester Report — ship official v0.0.32

**Date:** 2026-07-28  
**Context:** develop → main (Redis removal + deploy workflow)  
**Mode:** Diff-aware focus + full `pnpm test`

## Diff-aware scope

| Changed (focus) | Mapped tests | Strategy |
|-----------------|--------------|----------|
| `apps/api/src/leaderboard/*` | `leaderboard-cache.service.test.ts` (5) | A co-located |
| `apps/api/src/payment/payment-event.service.*` | `payment-event.service.test.ts` (3) | A co-located |
| `apps/api/src/payment/payment.controller.ts` | — | **Unmapped** |
| `.github/workflows/deploy-api.yml` | `pnpm run test:deploy-workflow` | D config |
| `deploy/vps-docker-compose.yml`, `docker-compose.yml` | — | no direct test |

Focus-area unit tests (LeaderboardCacheService, PaymentEventService): **8/8 pass**.

## Test Results

| Command | Tests | Pass | Fail | Duration |
|---------|-------|------|------|----------|
| `pnpm --filter @writebuddy/api test` | 397 | 397 | 0 | 10.3s |
| `pnpm --filter @writebuddy/contracts test` | 77 | 77 | 0 | 0.7s |
| `pnpm test` (turbo) | 588 | 588 | 0 | 10.6s wall |
| ↳ @writebuddy/api | 397 | 397 | 0 | 6.4s |
| ↳ @writebuddy/contracts | 77 | 77 | 0 | 1.9s |
| ↳ @writebuddy/web | 114 | 114 | 0 | — |
| `pnpm run test:deploy-workflow` | 1 assertion | 0 | **1** | 1.6s |

**Total unit tests:** 588 pass / 0 fail (ran twice via API-only + full turbo; counts consistent).

## Failed check (non-unit)

**File:** `scripts/validate-api-deploy-workflow.mjs` (line 19)  
**Error:** Regex expects inline `RELEASE_IMAGE: ${{ vars.DOCKERHUB_USERNAME }}/${{ env.IMAGE_REPOSITORY }}:${{ inputs.release_sha }}` in deploy job.  
**Actual:** Workflow now sets `RELEASE_IMAGE: ${{ steps.deploy.outputs.release_image }}` (resolved in `Resolve deploy inputs` step).  
**Impact:** `pnpm run test:ci` would fail at deploy-workflow gate even though app unit tests pass.

## Coverage gaps

- `payment.controller.ts` — no dedicated test; SSE path covered indirectly via `PaymentEventService` tests only.
- Compose/deploy YAML — validated only by workflow script (currently stale assertion).

## Performance

No slow or flaky tests observed. Full turbo wall ~10.6s.

## Status

**DONE_WITH_CONCERNS** — all 588 unit tests pass; deploy workflow safety validator out of sync with refactored workflow.

**Summary:** Redis-removal focus areas (process-local leaderboard cache + payment SSE fan-out) pass dedicated tests. Full workspace green. Ship blocked on CI only if `test:deploy-workflow` is required — update validator to accept `steps.deploy.outputs.release_image` or restore inline RELEASE_IMAGE env.

**Concerns/Blockers:** Update `scripts/validate-api-deploy-workflow.mjs` before merge if `test:ci` is a ship gate.

**Unresolved questions:** Is `test:deploy-workflow` enforced on this official ship path, or waived like prior ships?
