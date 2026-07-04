---
phase: 2
title: "Docker Hub Workflow Migration"
status: completed
priority: P1
effort: "1h"
dependencies: [1]
---

# Phase 2: Docker Hub Workflow Migration

## Overview

Update the repo-side deployment pipeline from GHCR to Docker Hub while keeping the current API Dockerfile, multi-arch build, SSH deploy step, and deploy concurrency.

## Context Links

- Workflow: [Deploy API](../../.github/workflows/deploy-api.yml)
- Dockerfile: [API Dockerfile](../../apps/api/Dockerfile)
- Compose template: [VPS Docker Compose](../../deploy/vps-docker-compose.yml)
- Docker docs: https://docs.docker.com/build/ci/github-actions/push-multi-registries/

## Requirements

<!-- Updated: Validation Session 1 - namespace validation, Docker action majors, and production environment gate -->

- Functional: workflow pushes Docker Hub image tags `latest` and `${{ github.sha }}`.
- Functional: workflow authenticates to Docker Hub with token, not account password.
- Functional: compose template points examples at Docker Hub, not GHCR.
- Functional: workflow reads Docker Hub namespace from `vars.DOCKERHUB_USERNAME` and fails fast if it is missing.
- Functional: workflow upgrades Docker actions to `docker/login-action@v4`, `docker/setup-qemu-action@v4`, `docker/setup-buildx-action@v4`, and `docker/build-push-action@v7`.
- Non-functional: keep API port loopback-only; do not weaken VPS hardening.
- Non-functional: preserve `main` trigger, manual dispatch, concurrency, and SSH health poll.
- Non-functional: add `environment: production` only after confirming that GitHub environment already exists and contains the required Docker Hub variable/secret and VPS secrets.

## Architecture

Keep the workflow shape, swap registry boundary:

```yaml
env:
  IMAGE_REPOSITORY: writebuddy-api

steps:
  - validate vars.DOCKERHUB_USERNAME
  - docker/login-action@v4 -> Docker Hub
  - docker/build-push-action@v7 -> ${{ vars.DOCKERHUB_USERNAME }}/writebuddy-api
  - appleboy/ssh-action -> existing compose pull/up
```

Preferred image outputs:

```text
vinhth102/writebuddy-api:latest
vinhth102/writebuddy-api:<github-sha>
vinhth102/writebuddy-api:buildcache
```

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/.github/workflows/deploy-api.yml`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/deploy/vps-docker-compose.yml`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/deployment-guide.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/codebase-summary.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/system-architecture.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/project-roadmap.md` if roadmap mentions GHCR canonical deploy.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/project-changelog.md` if implementation lands.

## Implementation Steps

1. Update `.github/workflows/deploy-api.yml`:
   - Replace `REGISTRY: ghcr.io` with Docker Hub-compatible image assembly.
   - Remove `packages: write` permission if no longer needed.
   - Add `environment: production` only after confirming the GitHub `production` environment already exists and contains `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `VPS_HOST`, `VPS_USER`, and `VPS_SSH_KEY`.
   - Add a fail-fast Docker Hub namespace check before login/build:
     ```yaml
     - name: Validate Docker Hub config
       shell: bash
       run: |
         if [ -z "${{ vars.DOCKERHUB_USERNAME }}" ]; then
           echo "DOCKERHUB_USERNAME variable is required"
           exit 1
         fi
     ```
   - Use Docker Hub login:
     ```yaml
     - name: Log in to Docker Hub
       uses: docker/login-action@v4
       with:
         username: ${{ vars.DOCKERHUB_USERNAME }}
         password: ${{ secrets.DOCKERHUB_TOKEN }}
     ```
   - Use current Docker action majors for setup and build:
     ```yaml
     - uses: docker/setup-qemu-action@v4
     - uses: docker/setup-buildx-action@v4
     - uses: docker/build-push-action@v7
     ```
   - Build tags:
     ```yaml
     tags: |
       ${{ vars.DOCKERHUB_USERNAME }}/writebuddy-api:latest
       ${{ vars.DOCKERHUB_USERNAME }}/writebuddy-api:${{ github.sha }}
     ```
   - Update cache refs to Docker Hub or switch to GitHub Actions cache:
     ```yaml
     cache-from: type=registry,ref=${{ vars.DOCKERHUB_USERNAME }}/writebuddy-api:buildcache
     cache-to: type=registry,ref=${{ vars.DOCKERHUB_USERNAME }}/writebuddy-api:buildcache,mode=max
     ```
2. Keep QEMU/buildx and `linux/amd64,linux/arm64`.
3. Keep SSH deploy script initially unchanged because compose reads `WRITEBUDDY_API_IMAGE`.
4. Update `deploy/vps-docker-compose.yml` error message to Docker Hub:
   ```yaml
   image: ${WRITEBUDDY_API_IMAGE:?Set WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest}
   ```
5. Update docs to replace canonical GHCR wording with Docker Hub wording.
6. Update the old GHCR plan and all old GHCR phase files with explicit superseded warnings that point to this Docker Hub migration.
7. Run static validation:
   - YAML parse if available.
   - `git diff --check`.
   - `docker build -f apps/api/Dockerfile -t writebuddy-api:test .` if time allows.

## Success Criteria

- [x] Workflow no longer logs in to GHCR for the canonical API deploy path.
- [x] Workflow uses Docker Hub token auth.
- [x] Workflow fails fast when `vars.DOCKERHUB_USERNAME` is missing.
- [x] Workflow uses Docker action majors `login@v4`, `setup-qemu@v4`, `setup-buildx@v4`, and `build-push@v7`.
- [x] `environment: production` is not added until the existing environment and required secrets/variables are confirmed.
- [x] Workflow publishes `latest` and SHA tags to Docker Hub when `DOCKERHUB_USERNAME=vinhth102`.
- [x] Build cache configuration is valid for Docker Hub registry cache.
- [x] Compose template default/error message references Docker Hub image.
- [x] Docs and active plan references no longer call GHCR the active canonical path.
- [x] Old GHCR plan and phase files show a superseded warning.
- [x] No production secrets are committed.

## Risk Assessment

- Risk: GitHub `vars.DOCKERHUB_USERNAME` is missing. Mitigation: list it in docs and fail fast in workflow if image ref is empty.
- Risk: Docker action major upgrade introduces an unexpected behavior change. Mitigation: keep workflow changes narrow, parse YAML, and verify the first manual dispatch before relying on automatic deploys.
- Risk: Docker Hub BuildKit cache repo permissions fail. Mitigation: fallback to `type=gha` cache in the plan if registry cache errors.
- Risk: removing `packages: write` affects another step. Mitigation: verify workflow only uses Docker Hub after migration.
- Risk: environment protection blocks urgent deploy. Mitigation: add `environment: production` only after confirming the existing environment is configured with required variables/secrets and approval rules.
