# Docker GHCR VPS Deploy Sync

---
type: project-management
plan: plans/260629-1921-docker-ghcr-vps-deploy/plan.md
date: 2026-06-29
status: repo-ready
---

## Summary

Repo-side Docker/GHCR/VPS deployment pipeline implemented and verified. External activation pending GitHub secrets, GHCR publication from `main`, and real VPS setup.

## Phase Status

| Phase | Status | Notes |
| --- | --- | --- |
| 1. Fix Dockerfile | Completed | Docker build passes; image 268MB; no env/local export/first-party source leak |
| 2. GitHub Actions CI/CD | Repo Ready | Workflow exists, parses, multi-arch GHCR build configured, SSH deploy + health poll configured |
| 3. VPS Setup | Operator Pending | Compose template renders and local smoke passes; real VPS not accessed in this session |

## Verification

| Check | Result |
| --- | --- |
| `git diff --check` | Pass |
| YAML parse for workflow/compose/render | Pass |
| `pnpm run check` | Pass; existing Astro blog hints only |
| `docker build -f apps/api/Dockerfile -t writebuddy-api:test .` | Pass |
| `docker image ls writebuddy-api:test` | `268MB` |
| `docker run --rm writebuddy-api:test node -e "console.log('ok')"` | Pass |
| Image content audit | No `.env`, `.env.*`, `local-export*.json`, app `src`, or first-party contracts source |
| Temp compose `/health` smoke | Pass; Mongo connected |
| Code review | 9/10, no critical, no side-effect gate |

## Docs Updated

- `README.md`
- `docs/deployment-guide.md`
- `docs/codebase-summary.md`
- `docs/system-architecture.md`
- `docs/project-roadmap.md`
- `docs/code-standards.md`
- `docs/project-changelog.md`
- Plan phase files under `plans/260629-1921-docker-ghcr-vps-deploy/`

## Remaining Work

- Add `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` in GitHub Actions secrets.
- Copy `deploy/vps-docker-compose.yml` to `/opt/writebuddy/docker-compose.yml`.
- Create `/opt/writebuddy/.env` with production secrets.
- Log in to GHCR on VPS if package remains private.
- Push/merge to `main` and confirm package + SSH deploy.

## Unresolved Questions

None for repo-side implementation.
