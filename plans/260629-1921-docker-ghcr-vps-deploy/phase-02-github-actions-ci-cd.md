---
phase: 2
title: "GitHub Actions CI/CD"
status: pending
effort: "1h"
dependencies: [1]
---

# Phase 2: GitHub Actions CI/CD

## Overview

Create `.github/workflows/deploy-api.yml` that triggers on push to `main`, builds the Docker image using the repo root as build context, pushes to GHCR, then SSHes into VPS to pull and restart the `api` service.

## Related Code Files

- Create: `.github/workflows/deploy-api.yml`

## Required GitHub Secrets

Add these in repo Settings → Secrets and variables → Actions:

| Secret | Value |
|--------|-------|
| `VPS_HOST` | IP or domain of the VPS |
| `VPS_USER` | SSH username (e.g. `ubuntu`, `root`) |
| `VPS_SSH_KEY` | Private SSH key (PEM format, no passphrase) |
| `DOCKERHUB_USERNAME` | Docker Hub username |
| `DOCKERHUB_TOKEN` | Docker Hub Access Token (Settings → Security → New Access Token, `Read & Write`) |

## Implementation Steps

1. Create `.github/workflows/` directory if it doesn't exist
2. Create `deploy-api.yml` with content below
3. Set GHCR image name to `ghcr.io/${{ github.repository_owner }}/writebuddy-api`
4. Use `docker/build-push-action` with `cache-from`/`cache-to` via GHCR to speed up repeated builds
5. SSH step uses `appleboy/ssh-action` — runs `docker compose pull api && docker compose up -d api` on VPS

## Workflow File

```yaml
name: Deploy API

on:
  push:
    branches: [main]

env:
  IMAGE_NAME: ${{ secrets.DOCKERHUB_USERNAME }}/writebuddy-api

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    permissions:
      contents: read

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Log in to Docker Hub
        uses: docker/login-action@v3
        with:
          username: ${{ secrets.DOCKERHUB_USERNAME }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Build and push
        uses: docker/build-push-action@v6
        with:
          context: .
          file: apps/api/Dockerfile
          push: true
          tags: ${{ env.IMAGE_NAME }}:latest
          cache-from: type=registry,ref=${{ env.IMAGE_NAME }}:cache
          cache-to: type=registry,ref=${{ env.IMAGE_NAME }}:cache,mode=max

      - name: Deploy to VPS
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.VPS_HOST }}
          username: ${{ secrets.VPS_USER }}
          key: ${{ secrets.VPS_SSH_KEY }}
          script: |
            cd /opt/writebuddy
            docker compose pull api
            docker compose up -d api
            docker image prune -f
```

## Notes

- Build context is repo root (`.`) so `pnpm-lock.yaml`, `pnpm-workspace.yaml`, and `packages/contracts/` are available to the Dockerfile
- `cache-from`/`cache-to` with GHCR makes subsequent builds ~3-5× faster by reusing unchanged layers
- `docker image prune -f` keeps VPS disk clean after each deploy
- **Private repo:** GHCR image is also private. `GITHUB_TOKEN` handles the push side in Actions. The VPS pull side requires a separate PAT login — done once manually in Phase 3 Step 3. The workflow SSH script (`docker compose pull api`) relies on that pre-existing VPS login.

## Success Criteria

- [ ] Workflow file exists at `.github/workflows/deploy-api.yml`
- [ ] Push to `main` triggers the workflow
- [ ] Image appears at `ghcr.io/<owner>/writebuddy-api:latest` in GitHub Packages
- [ ] SSH step succeeds and new container is running on VPS
