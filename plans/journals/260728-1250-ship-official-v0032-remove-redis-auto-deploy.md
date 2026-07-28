# Official Ship: develop → main (v0.0.32) — Redis out, auto-deploy on

**Date**: 2026-07-28 12:50  
**Severity**: High (infra cutover: Redis removal + production auto-deploy path)  
**Component**: Payment SSE, Leaderboard cache, Deploy API workflow, VPS compose  
**Status**: Resolved  

---

## What Happened

Official ship WriteBuddy **v0.0.32** from develop → main. Tracking issue **#101**. Product/infra in this release:

1. **Remove Redis completely** (#99/#100) — payment SSE + leaderboard cache now process-local (`EventEmitter` / in-memory TTL). No `ioredis` in `apps/api`.
2. **Auto-deploy production on successful main push** — `deploy-api.yml` resolves `RELEASE_IMAGE` from `steps.deploy.outputs`; push path takes `CONFIRM_DATABASE` from `PRODUCTION_MONGODB_DB_NAME`.
3. **Ship blocker fixed mid-session** — `scripts/validate-api-deploy-workflow.mjs` still asserted the old inline `RELEASE_IMAGE: ${{ vars.DOCKERHUB_USERNAME }}/...:${{ inputs.release_sha }}` while the workflow already used `steps.deploy.outputs.release_image`. That would fail `test:ci` / `build_and_push` before any image publish — auto-deploy dead on arrival.
4. **Docs synced** — `deployment-guide` + `system-architecture` for Redis-free + auto-deploy (architecture still said “never restart production / manual dispatch only” until patched).
5. Patch bump **0.0.31 → 0.0.32**.

Merge into main hit conflicts (`package.json` test globs, deployment-guide Redis wording, lockfile still carrying `ioredis` on main). Resolved keeping develop’s Redis-free state.

---

## The Brutal Truth

We almost shipped a “Redis-free + auto-deploy” release that **could not auto-deploy**. Unit tests were green (588), payment/leaderboard focused tests 8/8 — and the one script that protects the deploy contract was stale. Pre-landing review caught it: `pnpm -w run test:deploy-workflow` EXIT 1. Without that fix, main push fails before publish; operators stare at a green app and a broken gate. Fixing the validator *during* ship instead of waiving it was the right call — painful timing, correct instinct.

The Redis cut feels honest for a single-replica VPS and also a little reckless if anyone ever scales horizontally without reading the docs. Process-local SSE does not fan out across replicas. We documented that. Future-us will ignore the docs the first time someone adds a second API container “just for capacity.” That future fight is already scheduled.

Merge conflicts on lockfile/`ioredis` were especially annoying: main still believed Redis existed. Keeping develop was non-negotiable — shipping a hybrid would have been worse than a conflict.

---

## Technical Details

- **Version**: `0.0.31` → `0.0.32` (workspace + packages as shipped)
- **Tests (pre-fix)**: 588 unit pass; `test:deploy-workflow` **FAIL** (validator line ~19 stale RELEASE_IMAGE assert)
- **Critical fix**: update validator for `RELEASE_IMAGE: ${{ steps.deploy.outputs.release_image }}` + push/dispatch paths (`PRODUCTION_MONGODB_DB_NAME` / `github.sha`)
- **Transport**: payment SSE via process-local EventEmitter; leaderboard via in-memory TTL Maps (lazy delete on read — OK single small VPS)
- **Compose**: Redis service removed from deploy templates; VPS still needs operator sync/stop of leftover redis container
- **Ops gate**: GitHub Actions var `PRODUCTION_MONGODB_DB_NAME` must match prod Compose `MONGODB_DB_NAME` (empty → deploy fails closed)
- **Merge**: conflicts with `origin/main` on test globs, deployment-guide Redis wording, lockfile ioredis — keep develop Redis-free

---

## What We Tried

1. Pre-landing review on `origin/main...HEAD` — 1 critical (validator), 4 informational; **BLOCK merge** until validator fixed.
2. Diff-aware + full `pnpm test` — Redis focus areas green; full workspace green; deploy-workflow red.
3. Fixed validator mid-ship to match new RELEASE_IMAGE / push+dispatch paths rather than shipping with a broken CI gate.
4. Synced architecture/deployment docs so “manual only / never restart” no longer contradicts auto-deploy.
5. Resolved develop↔main conflicts by keeping develop’s Redis-free + auto-deploy state.

---

## Root Cause Analysis

Two separate root causes:

1. **Contract drift**: workflow refactored to resolve image via step outputs; the safety validator was not updated in the same change set. Classic “implementation moved, assertion stayed.” On a path that is now *automatic* on main push, that drift is a release killer, not a nit.
2. **Infra simplification ahead of scale**: Redis removed for real ops pain (one less moving part on a single replica). Correct for current topology. The risk is treating “documented single-replica” as a permanent architecture without an explicit multi-replica transport plan.

Merge conflicts = main lagged develop’s Redis deletion; lockfile still had `ioredis`. Expected branch divergence, not a design failure.

---

## Lessons Learned

- When you change how deploy resolves images/env, **update `validate-api-deploy-workflow.mjs` in the same PR** — that script *is* the ship gate for auto-deploy.
- Green unit suites do not prove the deploy contract. Run `pnpm -w run test:deploy-workflow` before calling official ship ready.
- Process-local EventEmitter/TTL is fine only while compose stays single-replica; docs must scream that; do not “quietly” add a second API replica later.
- Prefer fixing the CI gate during ship over waiving it. Waiving would have landed a release that cannot publish itself.
- On Redis-removal merges, keep develop’s lockfile/deps — never reintroduce `ioredis` via conflict resolution “to make merge clean.”

---

## Next Steps

- [ ] Confirm GitHub Actions `PRODUCTION_MONGODB_DB_NAME` matches live prod DB name.
- [ ] After land: sync `/opt/writebuddy` compose from `deploy/vps-docker-compose.yml`; stop/remove obsolete redis when ready.
- [ ] Watch first main-push auto-deploy: image publish + VPS pull + health.
- [ ] Optional: gate/hide leaderboard `forceExpire*` test hooks; periodic TTL sweep if key cardinality grows.
- [ ] Close tracking issue **#101** after main merge + CI/local verify green (develop→main does not auto-close).

---

*Authority: chronological work record only — not product/ADR authority. Durable decisions live in docs.*  
*Pre-landing review: `plans/reports/reviewer-2026-07-28-ship-official-v0032.md`*  
*Test report: `plans/reports/tester-2026-07-28-ship-official-v0032.md`*
