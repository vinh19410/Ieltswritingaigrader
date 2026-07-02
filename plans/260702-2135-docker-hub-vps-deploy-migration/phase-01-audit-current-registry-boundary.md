---
phase: 1
title: "Audit Current Registry Boundary"
status: repo-complete-operator-pending
priority: P1
effort: "30m"
dependencies: []
---

# Phase 1: Audit Current Registry Boundary

## Overview

Confirm the exact GHCR assumptions in repo, docs, VPS env, and GitHub Actions before changing anything. This phase prevents a half-migration where Actions pushes Docker Hub but the VPS still pulls GHCR.

## Context Links

- Plan: [Docker Hub VPS Deploy Migration](./plan.md)
- Existing overlapping plan: [Docker Build -> GHCR -> VPS Deploy Pipeline](../260629-1921-docker-ghcr-vps-deploy/plan.md)
- Deployment guide: [Deployment Guide](../../docs/deployment-guide.md)
- Workflow: [Deploy API](../../.github/workflows/deploy-api.yml)

## Requirements

- Functional: identify every GHCR registry reference and every Docker image reference used by deploy.
- Functional: decide final Docker Hub image namespace and repository name before Phase 2.
- Non-functional: do not print or commit production env values.
- Non-functional: preserve existing Caddy and loopback-only security posture.

## Architecture

Registry migration boundary:

```text
GitHub Actions env/tags/login/cache
  -> Docker registry image namespace
  -> VPS /opt/writebuddy/.env WRITEBUDDY_API_IMAGE
  -> docker compose api.image
  -> Caddy public ingress unchanged
```

## Related Code Files

- Modify later: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/.github/workflows/deploy-api.yml`
- Modify later: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/deploy/vps-docker-compose.yml`
- Modify later: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/deployment-guide.md`
- Modify later: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/codebase-summary.md`
- Modify later: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/system-architecture.md`
- Modify later: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260629-1921-docker-ghcr-vps-deploy/plan.md`

## Implementation Steps

1. Search repo for `ghcr.io`, `GHCR`, `GITHUB_TOKEN`, `packages: write`, `WRITEBUDDY_API_IMAGE`, `writebuddy-api`, `docker/login-action`, and `cache-from`.
2. Confirm current workflow only deploys API, not web/blog.
3. Confirm compose template still uses `image: ${WRITEBUDDY_API_IMAGE...}` so the registry swap can stay env-driven.
4. Confirm Docker Hub target name. Default: `vinhth102/writebuddy-api`.
5. Decide repository visibility:
   - Public recommended for simpler VPS pulls.
   - Private acceptable if VPS Docker login is verified.
6. List required GitHub configuration:
   - Variable: `DOCKERHUB_USERNAME=vinhth102`
   - Secret: `DOCKERHUB_TOKEN=<Docker Hub PAT with write access>`
   - Existing secrets retained: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`
7. Capture rollback baseline:
   - Current live image value in `/opt/writebuddy/.env`, without printing secrets.
   - Current public health.
   - Current direct-port closure.

## Success Criteria

- [x] All GHCR references are inventoried with file paths.
- [x] Docker Hub repository name is confirmed as `vinhth102/writebuddy-api`.
- [ ] Public/private repository decision is recorded.
- [x] Required GitHub secrets/variables are listed.
- [ ] VPS image baseline is captured without leaking `.env`.
- [x] No secrets or runtime `.env` values were printed or committed.

## Risk Assessment

- Risk: missing a GHCR reference in docs causes operator confusion. Mitigation: use `rg` across repo and docs.
- Risk: checking `/opt/writebuddy/.env` leaks secrets. Mitigation: inspect key names or grep only `WRITEBUDDY_API_IMAGE`, avoid dumping full env.
- Risk: Docker Hub repo is private but VPS is not authenticated. Mitigation: Phase 3 has a hard login check before final deploy.
