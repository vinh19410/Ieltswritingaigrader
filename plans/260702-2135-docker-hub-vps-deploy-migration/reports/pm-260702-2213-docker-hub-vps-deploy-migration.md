# Docker Hub VPS Deploy Migration Sync

Date: 2026-07-02 22:13 +07

## Summary

Repo-side Docker Hub migration completed. Workflow now pushes Docker Hub, validates Docker Hub config, uses current Docker action majors, and refuses SSH deploy if VPS Compose does not point at the just-pushed Docker Hub `latest` image. VPS live health and direct-port closure were checked from outside, but the real GitHub Actions deploy, Docker Hub SHA manifest, VPS `.env`, and VPS Docker login remain operator-gated.

## Phase Status

| Phase | Status | Notes |
| --- | --- | --- |
| 1. Audit Current Registry Boundary | Repo complete; operator decisions remain | GHCR references inventoried; Docker Hub repo name confirmed; visibility and VPS env baseline still operator-only |
| 2. Docker Hub Workflow Migration | Completed | Workflow, compose template, docs, roadmap, changelog, and superseded GHCR notes synced |
| 3. VPS Cutover And Registry Auth | Operator pending | Requires VPS `/opt/writebuddy/.env`, optional Docker Hub login, and compose pull/up on VPS |
| 4. Deployment Verification And Docs | Repo complete; deploy verification pending | Local checks and docs pass; GitHub Actions deploy and Docker Hub SHA manifest still pending |

## Validation

| Check | Result |
| --- | --- |
| `git diff --check` | Pass |
| Workflow YAML parse via Ruby YAML loader | Pass |
| `docker compose config --images` with temp `.env` | Pass; includes `vinhth102/writebuddy-api:latest` |
| Remote image guard simulation | Pass; matching image exits 0, mismatched image exits non-zero |
| Active docs/workflow search for GHCR canonical deploy wording | Pass; only historical journal/old-plan GHCR references remain |
| `pnpm run typecheck` | Pass; existing Astro hints only |
| `pnpm run check` | Pass; existing Astro hints only |
| `docker manifest inspect vinhth102/writebuddy-api:latest` | Public tag exists; current manifest shows `linux/amd64` plus `unknown/unknown`, not the required final multi-arch state |
| `docker build -f apps/api/Dockerfile -t writebuddy-api:test .` | Blocked locally; Docker daemon socket unavailable |
| `curl -fsS https://api.writebuddy.io.vn/health` | Pass; returned `ok: true`, `mongo: connected` |
| `curl --max-time 8 http://116.118.9.81:9001/health` | Expected fail; direct port closed externally |

## Review

- Tester: repo-side workflow, compose, and docs validation passed; concerns limited to dirty pre-existing worktree and historical GHCR references.
- Debugger: found deploy-user permission ambiguity; fixed docs with explicit root/non-root ownership models.
- Code reviewer: found stale/mismatched VPS image false-positive risk; fixed workflow with remote `docker compose config --images` guard. Follow-up copy/paste placeholder issue also fixed.

## Changed Artifacts

- `.github/workflows/deploy-api.yml`
- `deploy/vps-docker-compose.yml`
- `README.md`
- `docs/deployment-guide.md`
- `docs/codebase-summary.md`
- `docs/system-architecture.md`
- `docs/project-roadmap.md`
- `docs/project-changelog.md`
- Active Docker Hub migration plan files
- Historical GHCR plan files already carry superseded warnings

## Unresolved Questions

- Should Docker Hub repo stay public, or become private before launch?
- Are `DOCKERHUB_USERNAME=vinhth102` and `DOCKERHUB_TOKEN` configured at repo scope, or should `environment: production` be added after environment confirmation?
- Does VPS `/opt/writebuddy/.env` currently set `WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest`?
- If Docker Hub repo is private or rate-limit risk matters, has VPS Docker login been performed for the same user/context that runs `docker compose`?
- Has a migrated GitHub Actions run published a SHA tag with both `linux/amd64` and `linux/arm64`?
