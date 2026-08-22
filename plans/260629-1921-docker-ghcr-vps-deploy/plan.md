---
title: "Docker Build → GHCR → VPS Deploy Pipeline"
description: ""
status: completed
closure: superseded
supersededBy: ../260702-2135-docker-hub-vps-deploy-migration/plan.md
priority: P2
branch: "develop"
tags: []
blockedBy: [260702-2135-docker-hub-vps-deploy-migration]
blocks: []
created: "2026-06-29T12:22:03.982Z"
createdBy: "ck:plan"
source: skill
---

# Docker Build → GHCR → VPS Deploy Pipeline

> Superseded: Do not activate this GHCR deployment path as canonical. Use [`Docker Hub VPS Deploy Migration`](../260702-2135-docker-hub-vps-deploy-migration/plan.md) for current API deploy work.

## Closure

Closed as a historical plan after the Docker Hub migration became the canonical deployment path. The unchecked VPS/GHCR activation items remain intentionally unexecuted and must not be treated as release gaps for the active deployment plan.

## Overview

Build a CI/CD pipeline: push to `main` → GitHub Actions builds multi-arch Docker image → pushes to GHCR → SSH-deploys to VPS via `docker compose pull && up`.

Repo-side implementation is complete and verified locally. External activation still requires GitHub Actions secrets, GHCR package publication from a `main` push, and one-time VPS setup.

**Flow:**
```
git push main
  → GH Actions: docker buildx (linux/amd64, linux/arm64) → push ghcr.io/<owner>/writebuddy-api:latest
  → SSH into VPS → docker compose pull api → docker compose up -d api → /health poll
```

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Fix Dockerfile](./phase-01-fix-dockerfile.md) | Completed |
| 2 | [GitHub Actions CI/CD](./phase-02-github-actions-ci-cd.md) | Repo Ready |
| 3 | [VPS Setup](./phase-03-vps-setup.md) | Operator Pending |

## Dependencies

- Resolved dependency: [`VPS API Hardening And Compose Cutover`](../260702-1651-vps-api-hardening-compose-cutover/plan.md) completed the live compose cutover and closed public `9001`.
- Blocked by: [`Docker Hub VPS Deploy Migration`](../260702-2135-docker-hub-vps-deploy-migration/plan.md). Do not activate the GHCR path as canonical while Docker Hub migration is pending.

## Remaining External Activation

Do not execute these GHCR activation steps unless intentionally using the historical GHCR path for rollback or audit.

- Add `VPS_HOST`, `VPS_USER`, and `VPS_SSH_KEY` GitHub Actions secrets.
- Copy `deploy/vps-docker-compose.yml` to `/opt/writebuddy/docker-compose.yml` on the VPS and create `/opt/writebuddy/.env`.
- Log in to GHCR on the VPS with a package-read PAT if the package remains private.
- Push/merge to `main` to publish `ghcr.io/<owner>/writebuddy-api:latest` and exercise the SSH deploy.

## Related Follow-Up

- [`VPS API Hardening And Compose Cutover`](../260702-1651-vps-api-hardening-compose-cutover/plan.md) completed the live cutover from the manual container to restart-safe compose and closed public `9001` exposure.
