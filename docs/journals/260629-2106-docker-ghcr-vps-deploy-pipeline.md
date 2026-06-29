# Docker GHCR VPS Deploy Pipeline

---
date: 2026-06-29
type: journal
topic: docker-ghcr-vps-deploy
---

## Context

Executed the Docker Build → GHCR → VPS Deploy plan for the WriteBuddy API.

## What Happened

- Fixed `apps/api/Dockerfile` package filters from the old scope to `@writebuddy/*`.
- Added root `tsconfig.base.json` to the Docker build context so `@writebuddy/contracts` builds inside Docker.
- Used `pnpm deploy --prod --legacy` for pnpm 11 workspace deploy behavior.
- Pruned env files, local exports, app source, first-party contracts source, maps, declarations, and build-only tooling from the final image.
- Switched final runtime to Alpine 3.22 plus Node.js, keeping image size at `268MB`.
- Added `.dockerignore`, `.github/workflows/deploy-api.yml`, and `deploy/vps-docker-compose.yml`.
- Added multi-arch GHCR build (`linux/amd64`, `linux/arm64`), VPS SSH deploy, Mongo-connected health polling, and Redis/Mongo compose healthchecks.
- Updated deployment docs, architecture summary, roadmap, code standards, changelog, and plan files.

## Verification

- `pnpm run check` passed.
- `docker build -f apps/api/Dockerfile -t writebuddy-api:test .` passed.
- `docker run --rm writebuddy-api:test node -e "console.log('ok')"` passed.
- Image audit found no `.env`, `.env.*`, `local-export*.json`, app `src`, or first-party contracts source.
- Temporary compose smoke returned `/health` with Mongo connected.
- Code review re-check: 9/10, no critical issues, no side-effect gate.

## Decisions

- Kept the final image runtime-only. Container-side TypeScript/Nest CLI maintenance commands are intentionally out of scope for production image use.
- Treated GHCR/VPS activation as operator-pending because secrets, package publication, and actual VPS access are external to this local session.

## Next

- Add GitHub Actions VPS secrets.
- Copy the compose template and production `.env` to `/opt/writebuddy`.
- Log in to GHCR on the VPS if the package is private.
- Push/merge to `main` and confirm GHCR publication plus SSH deploy.

## Unresolved Questions

None for repo-side implementation.
