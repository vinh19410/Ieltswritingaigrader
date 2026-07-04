# Docker Hub VPS Deploy Migration

Date: 2026-07-02 22:13 +07

## Summary

Migrated the canonical API deploy path from GHCR to Docker Hub while keeping the VPS Compose and Caddy rollout shape intact. The repo now treats `vinhth102/writebuddy-api` as the active image namespace and keeps `9001` loopback-only behind Caddy.

## Key Changes

- Replaced GHCR login and package permissions in `.github/workflows/deploy-api.yml` with Docker Hub token auth through `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`.
- Upgraded Docker Actions to `login@v4`, `setup-qemu@v4`, `setup-buildx@v4`, and `build-push@v7`.
- Added workflow fail-fast checks for missing Docker Hub config.
- Added SSH deploy preflight so VPS Compose must reference the just-pushed Docker Hub `latest` image before `docker compose pull api` runs.
- Updated the VPS compose template, README, deployment guide, codebase summary, system architecture, roadmap, and changelog for Docker Hub as the canonical deploy path.
- Kept historical GHCR plan/report references as superseded history, not active instructions.

## Validation

- `git diff --check` passed.
- Workflow YAML parse passed.
- Compose config rendered `vinhth102/writebuddy-api:latest` and `127.0.0.1:9001`.
- Remote image guard simulation passed for match and failed for mismatch.
- `pnpm run typecheck` and `pnpm run check` passed with existing Astro hints only.
- Public API health returned healthy Mongo status.
- External direct `9001` request failed as expected.

## Decisions

- Did not add `environment: production`; GitHub environment existence and scoped secrets/variables cannot be confirmed locally.
- Kept Docker Hub registry cache because the image namespace can now host `:buildcache`.
- Treated Docker build, GitHub Actions deploy, VPS `.env`, and Docker Hub SHA manifest checks as operator-gated.

## Unresolved Questions

- Should Docker Hub repository stay public or move private?
- Are Docker Hub GitHub Actions variable/secret and VPS SSH secrets configured at the intended scope?
- Has the migrated workflow produced both `linux/amd64` and `linux/arm64` for `latest` and the deployed SHA tag?
