# Official Ship: v0.0.33 — Slim API Deploy (LLM gate bypass)

**Date**: 2026-07-28 13:34  
**Severity**: High (production deploy path + maintenance-window safety)  
**Component**: `deploy-api.yml`, vocabulary migration runbook, auto-deploy gate (`PRODUCTION_MONGODB_DB_NAME`)  
**Status**: Ongoing  

---

## What Happened

Official ship **WriteBuddy v0.0.33** after **v0.0.32 deploy failed on VPS**. The deploy workflow’s post-compose steps did not fail on a bad binary — they failed because **`prewarm-sample-essay-framework` hit the LLM gate** and blocked the entire deploy job. Redis removal and auto-deploy from v0.0.32 were fine; the **fat deploy tail** (migration dry-run, sample prewarm/activate, sample/vocabulary smokes) was not.

User chose **option 1 — slim deploy**: the deploy job does only what production actually needs:

1. Pull image at pinned SHA  
2. Confirm database (`CONFIRM_DATABASE` / `PRODUCTION_MONGODB_DB_NAME`)  
3. `docker compose up`  
4. Health check  
5. Version verify  

Removed from `deploy-api.yml`: migration dry-run, `prewarm-sample-essay-framework`, sample activate, and sample/vocabulary smoke steps.

Pre-landing review surfaced a **critical** gap: with auto-deploy enabled, a routine main push could **restart the API mid vocabulary migration window** — exactly when long-running DB work must not race a container recycle. User chose **fix A** (not a workflow code change): runbook now **requires pausing auto-deploy** by clearing `PRODUCTION_MONGODB_DB_NAME` in GitHub Actions vars before maintenance. Tracking issue **#103** opened for the operational contract.

Validation before ship: **588/588** unit tests pass; **`pnpm -w run test:deploy-workflow`** green (deploy-workflow validator aligned with slim job).

---

## The Brutal Truth

We burned a release cycle on a deploy that never should have depended on an LLM call. v0.0.32 proved the infra path works; v0.0.33’s first attempt proved we wired **grading-adjacent prewarm logic into the ship gate**. That is maddening — operators watch GitHub Actions spin for minutes, then fail on a token budget or model timeout while the new image is already sitting on the registry. The API was deployable; the workflow was not.

The slim cut feels like admitting we over-fit the deploy job to “prove the product works on prod” instead of “get the binary running safely.” Fine. The real kick in the teeth is the **second** critical finding: auto-deploy + vocabulary migration is a foot-gun we almost shipped without a pause ritual. Fix A is honest ops — no clever workflow branch — but it means **human discipline** is now part of the release contract. Forget to clear `PRODUCTION_MONGODB_DB_NAME` once and you get a restart in the worst possible minute.

---

## Technical Details

- **Failed gate (v0.0.32 deploy)**: `prewarm-sample-essay-framework` command — LLM-dependent step in deploy workflow blocked binary rollout after image pull/compose succeeded or was ready.
- **Slim deploy scope**: pull SHA → DB confirm → compose up → health → version only.
- **Removed steps**: migration dry-run; sample essay prewarm/activate; sample and vocabulary smoke checks in deploy workflow.
- **Critical review finding**: auto-deploy on main push can restart API during vocabulary migration maintenance window.
- **Fix A**: runbook requires pausing auto-deploy — clear **`PRODUCTION_MONGODB_DB_NAME`** in GitHub Actions before maintenance; restore after migration verified.
- **Tracking**: GitHub issue **#103** (auto-deploy pause contract for maintenance).
- **Tests**: **588/588** pass; deploy-workflow validator **green**.

---

## What We Tried

1. **v0.0.32 full deploy path** — blocked at LLM prewarm gate, not at infra/image layer.  
2. **Option 1 (chosen)**: strip deploy workflow to slim operational steps; defer prewarm/smokes to manual or separate jobs.  
3. **Pre-landing review** — caught auto-deploy vs migration race; rejected “ship and hope” without pause procedure.  
4. **Fix A (chosen)** — document + enforce pause via `PRODUCTION_MONGODB_DB_NAME` clear; no new workflow conditionals in this ship.

---

## Root Cause Analysis

1. **Deploy contract creep**: post-deploy validation (LLM prewarm, smokes, migration dry-run) was treated as part of **ship success**. Those steps belong to post-deploy verification or ops runbooks, not the critical path for getting a known SHA live.  
2. **Auto-deploy without maintenance story**: v0.0.32 turned on push-to-prod without an explicit **“pause before long DB work”** ritual. Empty/wrong `PRODUCTION_MONGODB_DB_NAME` fails closed for deploy — clearing it is the intentional kill switch, but that behavior was not documented as mandatory before vocabulary migration until review forced it.

---

## Lessons Learned

- **Never gate binary deploy on LLM or flaky external calls.** If prewarm fails, prod should still run the pinned image; verify samples in a separate job or manually.  
- **Slim deploy job = pull, confirm DB, up, health, version.** Everything else is optional telemetry.  
- **Auto-deploy needs a documented pause switch** before any maintenance that cannot survive an API restart — issue #103 is the reminder, not the fix by itself.  
- **Run `test:deploy-workflow` on every deploy.yml change** — same lesson as v0.0.32 validator drift; this ship kept it green.

---

## Next Steps

- [ ] Merge v0.0.33 to main; confirm first slim auto-deploy: pull → DB confirm → compose → health → version.  
- [ ] Before vocabulary migration: **clear `PRODUCTION_MONGODB_DB_NAME`**; restore after migration + smoke manually.  
- [ ] Close or update **#103** when runbook is verified in ops and (if needed) automation follow-up is scoped.  
- [ ] Optional follow-up: move prewarm/smokes to scheduled workflow or manual dispatch — not deploy critical path.

---

*Authority: chronological work record only — not product/ADR authority. Durable decisions live in docs and issue #103.*  
*Prior context: `plans/journals/260728-1250-ship-official-v0032-remove-redis-auto-deploy.md`*
