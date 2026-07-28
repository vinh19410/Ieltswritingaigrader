# Pre-Landing Review — official ship develop → main (v0.0.32)

Date: 2026-07-28  
Scope: `origin/main...HEAD` Redis removal + auto-deploy on main push  
Diff focus files: workflow, payment SSE, leaderboard cache, compose, docs, lockfile  
Checks: read files + `git diff origin/main...HEAD`; `pnpm -w run test:deploy-workflow` (FAIL); payment/leaderboard unit tests (8/8 PASS)

## Summary

Pre-Landing Review: 5 issues (1 critical, 4 informational)

## CRITICAL

- [scripts/validate-api-deploy-workflow.mjs:19] Validator still requires old
  `RELEASE_IMAGE: ${{ vars.DOCKERHUB_USERNAME }}/${{ env.IMAGE_REPOSITORY }}:${{ inputs.release_sha }}`,
  but `.github/workflows/deploy-api.yml:184` now uses
  `RELEASE_IMAGE: ${{ steps.deploy.outputs.release_image }}`.
  `pnpm run test:ci` → `test:deploy-workflow` fails locally (verified EXIT 1).
  On `main` push this fails `build_and_push` before image publish, so auto-deploy never runs.
  Fix: update assert to match resolved output (and assert `PRODUCTION_MONGODB_DB_NAME` /
  `github.sha` auto-deploy path). Re-run `pnpm -w run test:deploy-workflow`.

## INFORMATIONAL

- [docs/system-architecture.md:203] Still says publish “never restart production” /
  manual dispatch only; contradicts auto-deploy in workflow + deployment-guide/runbook.
  Fix: rewrite Deployment Layer bullet to match auto-deploy + process-local note already
  on line 204.

- [apps/api/src/leaderboard/leaderboard-cache.service.ts:140-153]
  `forceExpireFresh` / `forceExpireAll` are production-exported test hooks.
  Fix: move to test-only subclass/helper, or gate behind `NODE_ENV=test`.

- [apps/api/src/leaderboard/leaderboard-cache.service.ts:27-29]
  In-memory Maps only delete on read; expired keys can accumulate until touched
  (OK for single small VPS; weak under many unique keys).
  Fix: optional periodic sweep, or max-size LRU if traffic grows.

- [apps/api/src/payment/payment-event.service.test.ts:14-56]
  Covers fan-out, completed remapping, sibling teardown; no timeout / checkStatus
  rejection / late-publish-after-empty-listener cases.
  Fix: add tests for timeout terminal event and recheck failure keeping subscription open.

## Scout notes (non-issues / accepted)

- Single API replica in `deploy/vps-docker-compose.yml` — process-local SSE/cache OK;
  docs warn against multi-replica without new transport.
- Payment subscribe registers listeners before `checkStatus` — closes
  complete-before-subscribe race; `closed` flag prevents double-emit.
- SSE stream still behind `AuthGuard` + ownership `getOrder(userId, id)`.
- `ioredis` removed from `apps/api` deps; no `ioredis` imports under `apps/api/src`.
- `.env*` gitignored except `.env.example`; no Redis secrets in tracked tree.
- Auto-deploy still gates DB via `PRODUCTION_MONGODB_DB_NAME` vs Compose
  `MONGODB_DB_NAME`; SHA must be ancestor of `origin/main`.
- VPS compose file is operator-managed — template Redis removal needs manual VPS
  sync/stop redis; leftover redis is harmless once API no longer depends on it.

## Ops gate before merge (not code defects)

1. Set GitHub Actions var `PRODUCTION_MONGODB_DB_NAME` to exact prod DB name
   (empty → deploy job fails closed).
2. After landing, sync `/opt/writebuddy` compose from `deploy/vps-docker-compose.yml`
   and stop/remove obsolete redis container when ready.
3. Version still `0.0.31` in root/`apps/api` package.json — bump expected in ship
   versioning step for v0.0.32 label.

## Verification

| Check | Result |
| --- | --- |
| `pnpm -w run test:deploy-workflow` | FAIL (assert line 19) |
| payment + leaderboard unit tests | 8/8 PASS |
| Redis imports in `apps/api/src` | none |

## Verdict

**BLOCK merge until CRITICAL validator fix lands and `test:deploy-workflow` passes.**
Without it, official ship cannot publish/auto-deploy on main.

Status: DONE_WITH_CONCERNS  
Summary: 1 critical — deploy workflow safety validator out of sync with auto-deploy CHANGE; blocks `test:ci` / main publish. Redis→process-local code looks sound for single-replica VPS; 4 informational docs/test/hygiene items.  
Concerns/Blockers: Fix `scripts/validate-api-deploy-workflow.mjs` before develop→main; confirm `PRODUCTION_MONGODB_DB_NAME` is set in Actions.
