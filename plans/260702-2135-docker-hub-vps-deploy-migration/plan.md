---
title: "Docker Hub VPS Deploy Migration"
description: "Migrate the API deploy pipeline from GHCR to Docker Hub while preserving the existing VPS Compose and Caddy rollout."
status: in-progress
priority: P1
branch: "develop"
tags: [infra, deploy, docker, api]
blockedBy: []
blocks: [260629-1921-docker-ghcr-vps-deploy]
created: "2026-07-02T14:36:35.575Z"
createdBy: "ck:plan"
source: skill
---

# Docker Hub VPS Deploy Migration

## Overview

Migrate the WriteBuddy API deploy pipeline from GHCR to Docker Hub while keeping the current VPS Docker Compose deploy shape, Caddy ingress, loopback-only API bind, multi-arch image build, and health-checked SSH rollout.

This is a registry migration, not a deployment redesign. The minimum valuable change is to replace GHCR-specific image naming, login, cache, docs, and VPS auth with Docker Hub equivalents, then prove a `main` push can publish `vinhth102/writebuddy-api` and restart the VPS service cleanly.

## Scope Challenge

- Existing code: `.github/workflows/deploy-api.yml` already builds multi-arch images and SSH deploys to `/opt/writebuddy`; `deploy/vps-docker-compose.yml` already pulls image from `WRITEBUDDY_API_IMAGE`; docs already describe GHCR and VPS setup.
- Minimum changes: workflow registry/login/tags/cache, VPS `.env` image value, Docker Hub auth on VPS if needed, docs and existing GHCR plan dependency notes.
- Complexity: expected 4-7 repo files plus operator steps; no new services/classes; four phases because repo, VPS, and verification have different owners.
- Selected mode: HOLD scope. Do not add staging, Kubernetes, Coolify, secret manager, or web deploy in this plan.

## Current Findings

| Area | Current State | Required Change |
| --- | --- | --- |
| CI trigger | `main` push and manual dispatch deploy API | Keep |
| Registry | GHCR via `ghcr.io/<owner>/writebuddy-api` | Switch to `vinhth102/writebuddy-api` on Docker Hub |
| Auth in Actions | `GITHUB_TOKEN` with `packages: write` | Docker Hub username variable plus token secret |
| VPS image | `WRITEBUDDY_API_IMAGE=ghcr.io/<owner>/writebuddy-api:latest` in docs | Use Docker Hub image, preferably SHA tag for rollback clarity |
| VPS ingress | Caddy -> localhost `9001`, compose loopback bind | Keep |
| Health check | `/health` confirms API boot and Mongo only | Keep as baseline, add optional deeper smoke note |
| Existing plan overlap | `260629-1921-docker-ghcr-vps-deploy` is in-progress | This plan blocks/supersedes GHCR activation |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Audit Current Registry Boundary](./phase-01-audit-current-registry-boundary.md) | Repo Complete; Operator Decisions Remain |
| 2 | [Docker Hub Workflow Migration](./phase-02-docker-hub-workflow-migration.md) | Completed |
| 3 | [VPS Cutover And Registry Auth](./phase-03-vps-cutover-and-registry-auth.md) | Operator Pending |
| 4 | [Deployment Verification And Docs](./phase-04-deployment-verification-and-docs.md) | Repo Complete; Deploy Verification Pending |

## Dependencies

- Blocks: [`Docker Build -> GHCR -> VPS Deploy Pipeline`](../260629-1921-docker-ghcr-vps-deploy/plan.md). That plan should not be activated as-is while this Docker Hub migration is pending.
- Depends on: Docker Hub repository `vinhth102/writebuddy-api` existing and an access token with push permission.
- Depends on: GitHub Actions secrets/variables being configured by an operator.
- Depends on: VPS access to update `/opt/writebuddy/.env` and optionally run `docker login`.

## Recommended Design

Use Docker Hub as the single production registry for the API image:

```text
main push
  -> GitHub Actions CI/build gate
  -> docker/login-action to Docker Hub
  -> docker/build-push-action multi-arch push
  -> tags: vinhth102/writebuddy-api:latest and vinhth102/writebuddy-api:<github-sha>
  -> SSH VPS
  -> docker compose pull api
  -> docker compose up -d api
  -> local /health poll
  -> public Caddy health and direct-port closure checks
```

Keep `latest` for simple compose pulls, but keep the immutable SHA tag in Docker Hub so rollback can set `WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:<previous-sha>` and run `docker compose up -d api`.

## Non-Goals

- Do not migrate web hosting.
- Do not introduce staging environment in this plan.
- Do not replace Caddy or Docker Compose.
- Do not rotate runtime app secrets unless the operator separately asks.
- Do not commit Docker Hub tokens, VPS env values, or raw deploy logs.
- Do not remove the old stopped rollback container unless separately approved.

## Acceptance Criteria

- [x] `.github/workflows/deploy-api.yml` logs in to Docker Hub with `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`.
- [x] Workflow fails fast if `vars.DOCKERHUB_USERNAME` is missing.
- [x] Workflow uses Docker action majors `login@v4`, `setup-qemu@v4`, `setup-buildx@v4`, and `build-push@v7`.
- [x] `environment: production` is not added until the existing GitHub environment and required secrets/variables are confirmed.
- [x] Workflow pushes `vinhth102/writebuddy-api:latest` and `vinhth102/writebuddy-api:${{ github.sha }}` when `DOCKERHUB_USERNAME=vinhth102`.
- [ ] Docker Hub `latest` and deployed SHA tags both include `linux/amd64` and `linux/arm64`.
- [x] Docker build cache uses a Docker Hub-compatible registry cache ref.
- [ ] VPS `/opt/writebuddy/.env` uses `WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest` or a chosen SHA tag.
- [ ] If the Docker Hub repository is private, VPS has a successful `docker login` with read access.
- [ ] `docker compose pull api && docker compose up -d api` restarts API without exposing public `9001`.
- [x] `https://api.writebuddy.io.vn/health` returns `ok: true` and `mongo: connected` from external check on 2026-07-02.
- [x] External direct-port check to `http://116.118.9.81:9001/health` fails from external check on 2026-07-02.
- [x] Docs no longer instruct GHCR for the canonical API deploy path.
- [x] Old GHCR plan and phase files clearly point to this Docker Hub migration before activation.

## Risk Register

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Docker Hub rate limit | VPS pull can fail during repeated deploys | Login on VPS even for public image; avoid unnecessary pulls |
| Private Docker Hub repo not logged in on VPS | Deploy fails at `docker compose pull api` | Phase 3 requires explicit `docker login` verification |
| `latest` tag ambiguity | Hard rollback/debug | Push SHA tag and document rollback to prior SHA |
| Missing `linux/arm64` manifest | Non-amd64 VPS or future target cannot pull the intended image | Verify `linux/amd64` and `linux/arm64` on `latest` and SHA tags |
| Build cache ref change slows CI | Longer deploys | Use Docker Hub `:buildcache` or GitHub Actions cache |
| Docker action major upgrade changes behavior | Deploy workflow can fail at setup/build | Keep workflow changes narrow and verify first manual dispatch |
| Health check too shallow | Redis/OpenAI/payment can fail while deploy passes | Keep Mongo health as deploy gate; add optional focused smoke for known critical paths |
| Dirty existing infra docs | Accidental overwrite of hardening updates | Patch only registry-related sections; preserve loopback/Caddy hardening |

## References

- Docker Hub pull limits: https://docs.docker.com/docker-hub/usage/pulls/
- Docker GitHub Actions registry login and image push examples: https://docs.docker.com/build/ci/github-actions/push-multi-registries/
- Docker access tokens: https://docs.docker.com/security/access-tokens/
- GitHub Actions deployment environments: https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments

## Open Questions

- Should the Docker Hub repository be public or private? Recommended default: public, plus authenticated VPS pulls to reduce rate-limit risk.

## Validation Log

### Session 1 - 2026-07-02
**Trigger:** `/ck:plan validate plans/260702-2135-docker-hub-vps-deploy-migration/plan.md`
**Questions asked:** 5

#### Verification Results

- **Tier:** Standard
- **Roles:** Fact Checker, Contract Verifier
- **Claims checked:** 40
- **Verified:** 35 | **Failed:** 0 | **Unverified/operator-only:** 4 | **User-resolved decision:** 1

#### Evidence Highlights

- `.github/workflows/deploy-api.yml` currently triggers on `main` push and `workflow_dispatch`, has deploy concurrency, logs into GHCR with `docker/login-action@v3`, declares `packages: write`, builds `linux/amd64,linux/arm64`, pushes `latest` and `${{ github.sha }}`, uses registry cache, then SSHes to `/opt/writebuddy` and polls `http://localhost:9001/health`.
- `deploy/vps-docker-compose.yml` uses `image: ${WRITEBUDDY_API_IMAGE...}` and keeps the API bind at `127.0.0.1:${API_HOST_PORT:-9001}:9001`, so the registry swap can stay env-driven.
- `apps/api/src/app.controller.ts` returns `ok`, `service`, `mongo`, and `uptime` from `GET /health`; `/health` only proves server boot and Mongo ping.
- `docs/deployment-guide.md`, `docs/codebase-summary.md`, `docs/system-architecture.md`, and `docs/project-changelog.md` still contain GHCR canonical-path references that this plan correctly includes in docs sync.
- `plans/260629-1921-docker-ghcr-vps-deploy/plan.md` is already bidirectionally marked as blocked by this Docker Hub migration.
- `docker manifest inspect vinhth102/writebuddy-api:latest` succeeds, proving the public tag exists today, but the current manifest showed `linux/amd64` plus an `unknown` manifest and did not show `linux/arm64`; the post-migration verification should explicitly assert both `linux/amd64` and `linux/arm64` for `latest` and the SHA tag.
- Docker's current GitHub Actions examples use `docker/login-action@v4`, `docker/setup-qemu-action@v4`, `docker/setup-buildx-action@v4`, and `docker/build-push-action@v7`; the plan snippets still mirror the repo's current `@v3`/`@v6` versions.
- Docker's current cache docs confirm both registry cache (`type=registry,ref=user/app:buildcache`) and GitHub Actions cache (`type=gha`) are valid choices.
- Docker Hub pull-limit docs confirm Docker Personal and unauthenticated pulls are rate-limited, and recommend authentication for correct pull attribution.
- GitHub environment docs confirm environment secrets/variables are available through the `environment` and `vars` contexts, but private repo availability depends on plan/account level.

#### Unverified Or Decision Points

1. Docker Hub repository visibility and final auth model are operator decisions.
2. GitHub `production` environment existence, secret placement, and protection rules cannot be verified locally.
3. GitHub `DOCKERHUB_USERNAME` variable and `DOCKERHUB_TOKEN` secret cannot be verified locally.
4. VPS `/opt/writebuddy/.env` and Docker login state cannot be verified locally without server access.

#### Questions & Answers

1. **[Architecture]** Should the workflow pin the Docker Hub namespace directly to `vinhth102` or depend on `vars.DOCKERHUB_USERNAME`?
   - Options: Keep `vars.DOCKERHUB_USERNAME` and add a fail-fast validation step (Recommended) | Hardcode `vinhth102` in workflow | Use workflow `env` with `DOCKERHUB_NAMESPACE: vinhth102`
   - **Answer:** Keep `vars.DOCKERHUB_USERNAME` and add a fail-fast validation step
   - **Rationale:** Prevents an empty image ref from failing late during build/push.

2. **[Scope]** Should this migration upgrade Docker action majors to current Docker docs examples?
   - Options: Upgrade to `login/setup/build` v4/v4/v7 during migration (Recommended) | Keep existing repo versions v3/v3/v6 for minimal diff | Upgrade only after Docker Hub cutover
   - **Answer:** Upgrade to `login/setup/build` v4/v4/v7 during migration
   - **Rationale:** Current docs show newer majors, but keeping existing majors reduces rollout variables.

3. **[Risk]** Should `environment: production` be required now?
   - Options: Add it only after confirming the environment already exists with secrets/vars (Recommended) | Add it now and let GitHub create the environment if missing | Skip environment protection in this migration
   - **Answer:** Add it only after confirming the environment already exists with secrets/vars
   - **Rationale:** A missing environment can be created without configured protections/secrets, or block deploy if secrets are environment-scoped.

4. **[Scope]** How aggressively should the old GHCR plan be marked superseded?
   - Options: Add a superseded warning to old `plan.md` and GHCR phase files (Recommended) | Only keep the current `blockedBy` note in old `plan.md` | Archive the old GHCR plan after Docker Hub deploy passes
   - **Answer:** Add a superseded warning to old `plan.md` and GHCR phase files
   - **Rationale:** The old phase files still contain executable GHCR activation steps that could be followed by mistake.

5. **[Verification]** Should the final deploy gate require manifest platforms for both tags?
   - Options: Require `linux/amd64` and `linux/arm64` on `latest` and SHA tags (Recommended) | Only require the VPS platform to pull/run successfully | Require `amd64` now and defer `arm64`
   - **Answer:** Require `linux/amd64` and `linux/arm64` on `latest` and SHA tags
   - **Rationale:** The current Docker Hub `latest` tag exists but does not prove the intended multi-arch output.

#### Confirmed Decisions

- Docker Hub namespace stays configurable through `vars.DOCKERHUB_USERNAME`; Phase 2 must add a fail-fast validation step.
- Docker workflow actions should be upgraded to `docker/login-action@v4`, `docker/setup-qemu-action@v4`, `docker/setup-buildx-action@v4`, and `docker/build-push-action@v7`.
- `environment: production` is conditional: add it only after confirming the environment already exists and contains the required Docker Hub variable/secret and VPS secrets.
- The old GHCR plan and its phase files need explicit superseded warnings.
- Phase 4 must verify both `linux/amd64` and `linux/arm64` on `latest` and the deployed SHA tag.

#### Action Items

- [x] Add the chosen Docker Hub namespace handling to Phase 2.
- [x] Record the chosen Docker action version policy in Phase 2.
- [x] Clarify the `environment: production` rule in Phase 2 and docs.
- [x] Add superseded warnings to the old GHCR plan and phase files.
- [x] Add a manifest-platform verification gate to Phase 4.

#### Impact on Phases

- Phase 1: keep as-is; it already requires inventory and operator-safe baseline capture.
- Phase 2: updated for `vars.DOCKERHUB_USERNAME` fail-fast validation, Docker action major upgrades, and conditional `environment: production`.
- Phase 3: keep as-is; local validation cannot prove VPS `.env` or Docker auth.
- Phase 4: updated for explicit multi-arch manifest verification and old GHCR phase-file sync.

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, active `phase-*.md`, old GHCR `plan.md`, old GHCR `phase-*.md`
- Decision deltas checked: 5
- Reconciled stale references: 5
- Unresolved contradictions: 0
- Unresolved validation questions: 0
- Remaining open question: Docker Hub repository visibility is still an operator choice to record in Phase 1.

### Session 2 - 2026-07-02
**Trigger:** `/ck:cook plans/260702-2135-docker-hub-vps-deploy-migration/plan.md --auto`

#### Implemented

- Migrated `.github/workflows/deploy-api.yml` from GHCR to Docker Hub.
- Replaced GHCR package permissions with Docker Hub token auth.
- Added fail-fast validation for `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`.
- Upgraded Docker action majors to `login@v4`, `setup-qemu@v4`, `setup-buildx@v4`, and `build-push@v7`.
- Added SSH deploy guard: VPS Compose must contain the expected Docker Hub `latest` image before pull/up.
- Updated `deploy/vps-docker-compose.yml` Docker Hub image example and preserved loopback-only API bind.
- Updated active docs, roadmap, changelog, and README to make Docker Hub the canonical API deploy path.
- Confirmed old GHCR plan and phase files have superseded warnings.

#### Validation Results

| Check | Result |
| --- | --- |
| `git diff --check` | Pass |
| Workflow YAML parse | Pass |
| Compose config with temp `.env` | Pass |
| Remote image guard simulation | Pass |
| Active docs search for GHCR canonical wording | Pass |
| `pnpm run typecheck` | Pass; existing Astro hints only |
| `pnpm run check` | Pass; existing Astro hints only |
| `https://api.writebuddy.io.vn/health` | Pass; `ok: true`, `mongo: connected` |
| External direct `http://116.118.9.81:9001/health` | Expected fail |
| `docker build -f apps/api/Dockerfile -t writebuddy-api:test .` | Blocked locally because Docker daemon socket is unavailable |

#### Review Results

- Tester: DONE_WITH_CONCERNS; repo-side migration validated, historical GHCR references remain only in legacy context.
- Debugger: DONE_WITH_CONCERNS; found VPS deploy-user permission ambiguity, fixed in deployment guide.
- Code reviewer: DONE_WITH_CONCERNS; found stale/mismatched VPS image false-positive risk, fixed with remote Compose image guard. Low-risk placeholder command issue fixed.

#### Remaining Operator Gates

- Confirm Docker Hub repo visibility and final auth model.
- Configure `DOCKERHUB_USERNAME=vinhth102` and `DOCKERHUB_TOKEN`.
- Confirm whether `environment: production` should be added after existing GitHub environment validation.
- Confirm VPS `/opt/writebuddy/.env` uses `WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest`.
- Run migrated GitHub Actions deploy and verify both `latest` and SHA tags expose `linux/amd64` and `linux/arm64`.
