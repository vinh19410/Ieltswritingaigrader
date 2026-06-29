---
title: "Docker Build → GHCR → VPS Deploy Pipeline"
description: ""
status: in-progress
priority: P2
branch: "develop"
tags: []
blockedBy: []
blocks: []
created: "2026-06-29T12:22:03.982Z"
createdBy: "ck:plan"
source: skill
---

# Docker Build → GHCR → VPS Deploy Pipeline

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

None — greenfield pipeline, no existing CI/CD to migrate.

## Remaining External Activation

- Add `VPS_HOST`, `VPS_USER`, and `VPS_SSH_KEY` GitHub Actions secrets.
- Copy `deploy/vps-docker-compose.yml` to `/opt/writebuddy/docker-compose.yml` on the VPS and create `/opt/writebuddy/.env`.
- Log in to GHCR on the VPS with a package-read PAT if the package remains private.
- Push/merge to `main` to publish `ghcr.io/<owner>/writebuddy-api:latest` and exercise the SSH deploy.
