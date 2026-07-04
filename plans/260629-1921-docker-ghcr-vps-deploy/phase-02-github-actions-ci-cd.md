---
phase: 2
title: "GitHub Actions CI/CD"
status: in-progress
effort: "1h"
dependencies: [1]
---

# Phase 2: GitHub Actions CI/CD

> Superseded: do not implement or activate this GHCR workflow as the canonical deploy path. Use [`Docker Hub VPS Deploy Migration`](../260702-2135-docker-hub-vps-deploy-migration/plan.md) for the current workflow migration.

## Overview

Create `.github/workflows/deploy-api.yml` that triggers on push to `main`, builds a multi-arch Docker image using the repo root as build context, pushes to GHCR, then SSHes into VPS to pull, restart, and health-check the `api` service.

## Related Code Files

- Create: `.github/workflows/deploy-api.yml`

## Required GitHub Secrets

Add these in repo Settings → Secrets and variables → Actions:

| Secret | Value |
|--------|-------|
| `VPS_HOST` | IP or domain of the VPS |
| `VPS_USER` | SSH username (e.g. `ubuntu`, `root`) |
| `VPS_SSH_KEY` | Private SSH key (PEM format, no passphrase) |

## Implementation Steps

1. Create `.github/workflows/` directory if it doesn't exist
2. Create `deploy-api.yml` with content below
3. Set GHCR image name to `ghcr.io/${{ github.repository_owner }}/writebuddy-api`
4. Use `docker/build-push-action` with `cache-from`/`cache-to` via GHCR to speed up repeated builds
5. Build `linux/amd64` and `linux/arm64` so either common VPS architecture can pull the image
6. SSH step uses `appleboy/ssh-action` — runs `docker compose pull api && docker compose up -d api`, polls `/health` until Mongo is connected, then prunes old images

## Implemented Workflow

See `.github/workflows/deploy-api.yml`.

Implemented behavior:

- Triggers on pushes to `main` and manual `workflow_dispatch`
- Skips `[skip ci]` push commits
- Logs in to GHCR with `GITHUB_TOKEN` and `packages: write`
- Uses QEMU + Buildx for `linux/amd64` and `linux/arm64`
- Publishes `latest` and commit-SHA tags to `ghcr.io/<owner>/writebuddy-api`
- Uses GHCR registry cache at `:buildcache`
- SSHes to `/opt/writebuddy`, pulls/restarts `api`, polls `/health` until Mongo is connected, and prunes old images after success

## Notes

- Build context is repo root (`.`) so `pnpm-lock.yaml`, `pnpm-workspace.yaml`, and `packages/contracts/` are available to the Dockerfile
- `cache-from`/`cache-to` with GHCR reuses unchanged layers
- `docker image prune -f` keeps VPS disk clean after each deploy
- **Private repo:** GHCR image is also private. `GITHUB_TOKEN` handles the push side in Actions. The VPS pull side requires a separate PAT login — done once manually in Phase 3 Step 3. The workflow SSH script (`docker compose pull api`) relies on that pre-existing VPS login.
- The workflow health poll confirms API boot plus Mongo connectivity. It does not validate OpenAI, Clerk, Redis, Resend, SePay, or grading behavior.

## Success Criteria

- [x] Workflow file exists at `.github/workflows/deploy-api.yml`
- [x] Workflow YAML parses locally
- [x] Workflow declares `packages: write`, GHCR login, buildx/QEMU, `linux/amd64,linux/arm64`, GHCR cache, SSH deploy, and `/health` polling
- [ ] Push to `main` triggers the workflow
- [ ] Image appears at `ghcr.io/<owner>/writebuddy-api:latest` in GitHub Packages
- [ ] SSH step succeeds and new container is running on VPS
