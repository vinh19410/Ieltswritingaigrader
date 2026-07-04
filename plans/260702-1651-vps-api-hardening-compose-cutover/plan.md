---
title: "VPS API Hardening And Compose Cutover"
description: "Move the live API from an ad-hoc public Docker container to restart-safe compose with localhost-only exposure behind Caddy."
status: completed
priority: P1
branch: "develop"
tags: [infra, deploy, security, api]
blockedBy: []
blocks: [260629-1921-docker-ghcr-vps-deploy]
created: "2026-07-02T09:52:04.012Z"
createdBy: "ck:plan"
source: skill
---

# VPS API Hardening And Compose Cutover

## Overview

Harden the live VPS API deployment at `116.118.9.81` now that `https://api.writebuddy.io.vn/health` is working through Cloudflare -> Caddy -> API. The two target fixes are:

- stop exposing API port `9001` directly to the public internet
- replace the current ad-hoc container (`restart=no`) with a compose-managed service using `restart: unless-stopped`

Pre-cutover live state, 2026-07-02. Phase 1 must re-verify SSH-only claims before changing Docker state:

- Public HTTPS health is verified: `https://api.writebuddy.io.vn/health` returns `200` with `mongo: connected`.
- Public direct-port exposure is verified: `http://116.118.9.81:9001/health` returns `200`.
- Caddy is expected to proxy `api.writebuddy.io.vn` to `localhost:9001`; verify `/etc/caddy/Caddyfile` over SSH.
- API container is expected to be manual, image `vinhth102/writebuddy-api:latest`, public bind `0.0.0.0:9001->9001`, restart policy `no`; discover and record the actual container name in Phase 1.
- `/opt/writebuddy/docker-compose.yml` is expected to be absent; verify over SSH.

Plan mode: fast. Scope clear, live baseline already inspected, no external research needed.

## Cross-Plan Dependencies

| Relationship | Plan | Why |
| --- | --- | --- |
| Blocks | [`Docker Build -> GHCR -> VPS Deploy Pipeline`](../260629-1921-docker-ghcr-vps-deploy/plan.md) | This runbook completes the VPS setup/hardening gap needed before that deploy path is truly production-usable. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Capture Live Baseline](./phase-01-capture-live-baseline.md) | Completed |
| 2 | [Compose Cutover With Localhost Bind](./phase-02-compose-cutover-with-localhost-bind.md) | Completed |
| 3 | [Firewall And External Validation](./phase-03-firewall-and-external-validation.md) | Completed |

## Dependencies

- SSH root access to `116.118.9.81`.
- Current production runtime env values must be preserved without printing secrets to terminal output or plan files.
- Keep the current live image `vinhth102/writebuddy-api:latest` for the first cutover. Switch to GHCR in a later deploy verification step after package pull access is confirmed.
- Caddy must keep proxying `api.writebuddy.io.vn` to `localhost:9001`.
- Repo deployment template and deployment docs must be updated in this scope so future self-managed VPS deploys keep API port `9001` loopback-only.
- The old manual container name must be discovered in Phase 1 and reused through cutover/rollback commands as `old_api_container`.

## Acceptance Criteria

- `https://api.writebuddy.io.vn/health` returns `HTTP 200` after cutover.
- `curl http://116.118.9.81:9001/health` from outside fails or times out.
- `ss -tulpn` on the VPS shows API bound to `127.0.0.1:9001`, not `0.0.0.0:9001`.
- `docker ps` shows a compose-managed API service with restart policy `unless-stopped`.
- Reboot survival is verified with `systemctl reboot` or a safer Docker-service restart simulation if reboot is deferred.
- `deploy/vps-docker-compose.yml` binds API as `127.0.0.1:${API_HOST_PORT:-9001}:9001`.
- `docs/deployment-guide.md` documents private VPS ownership, loopback API binding, direct-port closure validation, and full runtime env preservation.

## Non-Goals

- Do not migrate MongoDB data.
- Do not introduce new Redis/Mongo containers unless current env already points to internal compose services.
- Do not rotate secrets.
- Do not change Caddy domain routing except validation/reload if required.

## Open Questions

None.

## Validation Log

### Session 1 — 2026-07-02
**Trigger:** `/ck:plan validate plans/260702-1651-vps-api-hardening-compose-cutover/plan.md`
**Questions asked:** 3 topics generated; answered in Session 2.

#### Verification Results

- **Tier:** Standard
- **Active roles:** Fact Checker, Contract Verifier
- **Claims checked:** 30
- **Verified:** 22 | **Failed:** 1 | **Unverified:** 7

##### Verified

- `GET /health` exists and pings Mongo before returning `mongo` status: `apps/api/src/app.controller.ts:24`.
- API default port is `process.env.PORT ?? 9001`: `apps/api/src/main.ts:31`.
- `docs/deployment-guide.md` documents the current GHCR-to-VPS path, `/opt/writebuddy/.env`, Caddy, and `/health` smoke checks.
- `deploy/vps-docker-compose.yml` exists and currently defines `api`, `redis`, `mongodb`, `restart: unless-stopped`, and the `/health` healthcheck.
- `.github/workflows/deploy-api.yml` SSHes to `/opt/writebuddy`, runs `docker compose pull api`, `docker compose up -d api`, and polls `http://localhost:9001/health`.
- `https://api.writebuddy.io.vn/health` returned `{"ok":true,"service":"writebuddy-api","mongo":"connected",...}` from local validation on 2026-07-02.
- `curl --resolve api.writebuddy.io.vn:443:116.118.9.81 https://api.writebuddy.io.vn/health` also returned healthy JSON, so the origin path is reachable without relying only on Cloudflare.
- `http://116.118.9.81:9001/health` returned `HTTP 200` from local validation on 2026-07-02, confirming the public direct-port exposure the plan intends to close.
- `vinhth102/writebuddy-api:latest` is pullable from Docker Hub by manifest inspection.
- `ghcr.io/vinhth102/writebuddy-api:latest` returned registry `denied`, matching the plan's decision to defer GHCR cutover until package pull access is confirmed.

##### Failed

1. **[Contract Verifier] Repo compose template is still not localhost-only.** `deploy/vps-docker-compose.yml` publishes `- "${API_HOST_PORT:-9001}:9001"` instead of `127.0.0.1:${API_HOST_PORT:-9001}:9001`. The dependent deploy plan and deployment guide still instruct copying this template to `/opt/writebuddy/docker-compose.yml`, so marking this hardening plan complete without a repo-template/doc update could let a later VPS setup reopen public `9001`.

##### Unverified

- Live Caddy active/enabled state and exact `/etc/caddy/Caddyfile` contents require SSH/root verification.
- Current live Docker container name `silly_payne`, restart policy `no`, and exact `0.0.0.0:9001->9001` bind require SSH/root verification. Public direct-port health confirms exposure, but not container metadata.
- `/opt/writebuddy/docker-compose.yml` absence on the VPS requires SSH/root verification.
- The claim that only the API container is running on the VPS requires SSH/root verification.
- Exact production runtime env values and whether Redis is external, absent, or local require SSH/operator verification.
- Firewall/provider-firewall status requires SSH/provider verification.
- Reboot-survival validation method remains an operator decision: real reboot vs Docker service restart simulation.

#### Interview Topics Later Resolved

- Decide whether this plan should update the repo compose template and deployment docs, or stay server-only.
- Decide how to migrate runtime env without printing secrets and without accidentally dropping `REDIS_URL`, `CORS_ORIGIN`, `SENTRY_DSN`, throttle/quota flags, or future operator-managed values.
- Decide whether rollback commands should hard-code `silly_payne` or discover the current API container by published port/image during Phase 1.

#### Initial Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-capture-live-baseline.md`, `phase-02-compose-cutover-with-localhost-bind.md`, `phase-03-firewall-and-external-validation.md`.
- Decision deltas checked: 3.
- Reconciled stale references: 1 initial open-question section created.
- Unresolved contradictions before Session 2 revision: 1.

##### Contradiction Resolved In Session 2

1. `plan.md` said this hardening plan blocks/completes the VPS setup gap for the older deploy plan, but `phase-02` kept `deploy/vps-docker-compose.yml` as an optional later update while the repo template and deployment docs still published `9001` without a loopback host. Session 2 resolves this by making template/doc updates required scope.

### Session 2 — 2026-07-02
**Trigger:** User approved recommended validation decisions for plan revision.
**Questions asked:** 3

#### Questions & Answers

1. **[Scope]** Should this hardening plan include updating the repo compose template and deployment docs so future VPS setup cannot reopen public port `9001`?
   - Options: Update repo now | Server-only cutover | Follow-up phase only
   - **Answer:** Update repo now
   - **Rationale:** VPS private is now the intended deployment target, so the source template and guide must encode localhost-only exposure.

2. **[Environment]** How should Phase 2 migrate production environment variables into `/opt/writebuddy/.env`?
   - Options: Preserve all env | Use curated list | Use secret vault
   - **Answer:** Preserve all env
   - **Rationale:** Render previously managed runtime values; self-managed VPS cutover must not silently drop Redis, CORS, Sentry, throttle/quota, or future operator-managed values.

3. **[Rollback]** Should rollback/cutover commands hard-code `silly_payne` or discover the current API container during Phase 1?
   - Options: Discover container | Keep `silly_payne` | Ask at runtime
   - **Answer:** Discover container
   - **Rationale:** Container names can drift; Phase 1 should record the actual current API container as `old_api_container` before any stop/remove action.

#### Confirmed Decisions

- Scope includes repo template/doc hardening: `deploy/vps-docker-compose.yml` and `docs/deployment-guide.md` must be updated during cook.
- Runtime env migration preserves the full existing env set into root-only files without printing secret values.
- Rollback commands use a discovered `old_api_container` variable, not a hard-coded Docker name.

#### Impact on Phases

- Phase 1: discover and persist `old_api_container`; use it for inspect/env/rollback notes.
- Phase 2: make repo template/doc updates required, preserve full runtime env, and use `old_api_container` for stop/rollback.
- Phase 3: require direct-port closure plus repo/docs validation before old container cleanup.

#### Verification Resolution

- Original failed contract-verifier item is resolved at plan level by making `deploy/vps-docker-compose.yml`, `docs/deployment-guide.md`, and the dependent VPS setup phase required Phase 2 work.
- Latest plan readiness: failed plan blockers `0`, open questions `0`, unresolved contradictions `0`.

#### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-capture-live-baseline.md`, `phase-02-compose-cutover-with-localhost-bind.md`, `phase-03-firewall-and-external-validation.md`.
- Decision deltas checked: 3.
- Reconciled stale references: 3.
- Unresolved contradictions: 0.

### Session 3 — 2026-07-02
**Trigger:** `/ck:cook plans/260702-1651-vps-api-hardening-compose-cutover/plan.md --auto`
**Result:** Completed.

#### Execution Results

- Live backup created: `/root/writebuddy-backups/20260702-130618`.
- Discovered old manual API container: `silly_payne`, image `vinhth102/writebuddy-api:latest`, restart `no`, public bind `0.0.0.0:9001`.
- Created compose-managed API service under `/opt/writebuddy`, image `vinhth102/writebuddy-api:latest`, restart `unless-stopped`, loopback bind `127.0.0.1:9001`.
- Preserved runtime env into root-only `/opt/writebuddy/.env` without printing secrets; file mode verified `600`.
- Updated `deploy/vps-docker-compose.yml`, `docs/deployment-guide.md`, and dependent VPS setup phase to encode loopback-only API exposure.
- Public health passed after cutover: `https://api.writebuddy.io.vn/health` returned `ok: true`, `mongo: connected`.
- External direct-port check passed: `http://116.118.9.81:9001/health` failed from workstation.
- Restart simulation passed with Docker service restart; API recovered and remained bound to `127.0.0.1:9001`.
- Old manual container remains stopped and available for rollback; removal deferred until rollback window/user approval.

#### Validation

- `pnpm run typecheck`: passed.
- `pnpm run check`: passed, 8 Turbo build/typecheck tasks.
- Compose render for `deploy/vps-docker-compose.yml`: `host_ip: 127.0.0.1`.
- Tester: `DONE_WITH_CONCERNS`; concern was short startup warm-up after restart and existing Redis/Mongo services in repo template for future setup awareness.
- Debugger: `DONE_WITH_CONCERNS`; cutover verified clean; found pre-existing Redis `WRONGPASS` issue not caused by cutover and not covered by `/health`.
- Code reviewer: `DONE_WITH_CONCERNS`; no blocking issues; only stale plan tracking, resolved in this sync-back.

#### Follow-Ups

- Keep `silly_payne` stopped until rollback window ends, then remove after explicit approval.
- Investigate Redis credential mismatch separately; `/health` currently verifies Mongo only, so Redis-backed payment pub/sub and leaderboard behavior can degrade while health stays green.

#### Final State

- Failed plan blockers: 0.
- Open questions: 0.
- Unresolved contradictions: 0.
