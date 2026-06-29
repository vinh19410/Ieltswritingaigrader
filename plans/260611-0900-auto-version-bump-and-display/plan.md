---
title: "Auto Version Bump & Version Display"
description: "Auto patch bump on main PR merge; display version badge in web app; expose /version API endpoint"
status: completed
priority: P2
branch: "develop"
tags: []
blockedBy: []
blocks: []
created: "2026-06-11T02:01:21.606Z"
createdBy: "ck-cli"
source: cli
---

# Auto Version Bump & Version Display

## Overview

Each PR merge into main that touches `apps/**` or `packages/**` triggers a GitHub Actions workflow that auto-bumps the patch version across all `package.json` files and commits back. The web app reads the version at build time via Vite `define` and renders a subtle badge (bottom-right). The API exposes `GET /version` returning `{ version, buildAt }`.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [GitHub Actions Version Bump](./phase-01-github-actions-version-bump.md) | Done |
| 2 | [Web VersionBadge](./phase-02-web-versionbadge.md) | Done |
| 3 | [API Version Endpoint](./phase-03-api-version-endpoint.md) | Done |

## Key Decisions

- Version stored in root `package.json`, synced to `apps/web/package.json` and `apps/api/package.json`
- Web version baked at build time via `__APP_VERSION__` Vite define
- API version injected at runtime via `APP_VERSION` + `BUILD_AT` env vars set by CI
- `[skip ci]` in bump commit prevents infinite loop
- Phases 2 and 3 are independent — can implement in parallel

## Dependencies

None (new feature, no existing plans overlap)
