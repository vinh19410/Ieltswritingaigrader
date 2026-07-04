---
phase: 4
title: "Deployment Verification And Docs"
status: repo-complete-deploy-verification-pending
priority: P1
effort: "1h"
dependencies: [3]
---

# Phase 4: Deployment Verification And Docs

## Overview

Verify the end-to-end Docker Hub deploy path from `main` push to live VPS health, then update docs, plan status, and rollback notes so future deploys do not drift back to GHCR.

## Context Links

- Workflow: [Deploy API](../../.github/workflows/deploy-api.yml)
- Deployment guide: [Deployment Guide](../../docs/deployment-guide.md)
- Existing completion report pattern: [Docker GHCR VPS Deploy Sync](../reports/pm-260629-2106-docker-ghcr-vps-deploy-sync.md)

## Requirements

<!-- Updated: Validation Session 1 - multi-arch manifest gate and superseded GHCR sync -->

- Functional: prove GitHub Actions published a Docker Hub image and SSH deploy restarted the VPS.
- Functional: prove Docker Hub `latest` and deployed SHA tags both contain `linux/amd64` and `linux/arm64`.
- Functional: prove public API health works and direct port remains closed.
- Functional: document rollback to previous SHA tag.
- Non-functional: avoid logging secrets or full runtime env.
- Non-functional: mark unresolved questions at end of reports/docs.

## Architecture

Validation gates:

```text
Repo static checks
  -> GitHub Actions workflow run
  -> Docker Hub image/tag visible with amd64 + arm64 manifests
  -> VPS compose image updated
  -> local health on VPS
  -> public Caddy health
  -> external direct-port failure
  -> docs/changelog sync
```

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/deployment-guide.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/codebase-summary.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/system-architecture.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/project-roadmap.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/project-changelog.md`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260702-2135-docker-hub-vps-deploy-migration/reports/pm-<timestamp>-docker-hub-vps-deploy-migration.md`
- Optional create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/journals/<timestamp>-docker-hub-vps-deploy-migration.md`

## Implementation Steps

1. Run repo checks:
   ```bash
   git diff --check
   pnpm run typecheck
   pnpm run check
   docker build -f apps/api/Dockerfile -t writebuddy-api:test .
   ```
2. Trigger deploy:
   - Preferred: merge/push to `main`.
   - Fallback: `workflow_dispatch` after secrets/vars are present.
3. Confirm GitHub Actions success:
   - Docker Hub login step passes.
   - Build and push step publishes `latest` and SHA tag.
   - SSH deploy step reaches `/health`.
4. Confirm Docker Hub:
   ```bash
   docker manifest inspect vinhth102/writebuddy-api:latest
   docker manifest inspect vinhth102/writebuddy-api:<github-sha>
   docker buildx imagetools inspect vinhth102/writebuddy-api:latest
   docker buildx imagetools inspect vinhth102/writebuddy-api:<github-sha>
   ```
   Verify both inspected tags include `linux/amd64` and `linux/arm64`.
5. Confirm VPS:
   ```bash
   cd /opt/writebuddy
   docker compose ps api
   docker compose images api
   curl -fsS http://localhost:9001/health
   ```
6. Confirm public ingress and direct-port closure from outside VPS:
   ```bash
   curl -fsS https://api.writebuddy.io.vn/health
   curl --max-time 8 http://116.118.9.81:9001/health # expected fail
   ```
7. Update docs from GHCR to Docker Hub:
   - `docs/deployment-guide.md`
   - `docs/codebase-summary.md`
   - `docs/system-architecture.md`
   - `docs/project-roadmap.md` if needed
   - `docs/project-changelog.md`
8. Confirm the old GHCR plan and phase files have superseded warnings that point to this Docker Hub migration.
9. Write plan-scoped report with:
   - Summary
   - Exact validation commands
   - Result table
   - Rollback tag
   - Unresolved questions
10. Re-read plan files and verify no stale GHCR-as-canonical references remain in active docs/current plan, except historical plan/report sections that are explicitly marked superseded.

## Success Criteria

- [x] All local checks selected for this change pass or failures are documented as environment-limited.
- [ ] GitHub Actions deploy succeeds using Docker Hub.
- [ ] Docker Hub contains `latest` and SHA tags for the deployed commit.
- [ ] Docker Hub `latest` and deployed SHA tags both include `linux/amd64` and `linux/arm64`.
- [ ] VPS compose API service uses Docker Hub image.
- [x] Public `https://api.writebuddy.io.vn/health` returns healthy payload.
- [x] External direct `9001` request fails.
- [x] Docs and old plan references are synchronized.
- [ ] Rollback instructions mention prior SHA tag and old GHCR image only as fallback history.

## Risk Assessment

- Risk: `pnpm run check` takes time or fails on unrelated existing issue. Mitigation: record failure with evidence; do not weaken tests.
- Risk: the Docker Hub tag exists but misses `linux/arm64`. Mitigation: fail verification until both `latest` and SHA tags expose `linux/amd64` and `linux/arm64`.
- Risk: public health passes but Redis/OpenAI broken. Mitigation: note `/health` limitation and run focused smoke if a safe endpoint/test fixture exists.
- Risk: docs overstate production readiness. Mitigation: preserve current prototype warnings and operator-managed secret notes.
- Risk: historical GHCR docs are removed too aggressively. Mitigation: keep history in old plan/report, but canonical deployment guide should say Docker Hub.
