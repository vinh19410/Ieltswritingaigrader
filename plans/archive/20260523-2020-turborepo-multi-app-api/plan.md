---
title: "Configure Turborepo for multi-app monorepo and future API"
description: "Split the current Vite SPA into a Turborepo workspace that can host apps/web, apps/api, and shared contracts."
status: complete
priority: P2
effort: 2d
branch: "main"
tags: [infra, frontend, backend, api, refactor]
blockedBy: []
blocks: []
created: "2026-05-23"
createdBy: "ck:plan"
source: skill
---

# Configure Turborepo for multi-app monorepo and future API

## Overview

Turn the current single-package Vite app into a conventional Turborepo workspace. The repo will keep one root `turbo.json`, one canonical package manager, a moved web app at `apps/web`, and a future-ready `apps/api` + `packages/contracts` split for shared request/response shapes.

Assumption for phase 1: keep npm as the canonical package manager because the repo already has `package-lock.json`. If the team wants pnpm instead, switch that decision before implementation starts.

## Context Links

- [Turborepo minimal workspace layout report](../reports/2026-05-23-turborepo-monorepo-minimal-workspace-layout-research.md)
- [API bootstrap research report](../reports/research-20260523-minimal-api-bootstrap-turborepo.md)
- [README](../../README.md)
- [Codebase summary](../../docs/codebase-summary.md)
- [System architecture](../../docs/system-architecture.md)

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Workspace Foundation](./phase-01-workspace-foundation.md) | Complete |
| 2 | [Move Web App Into apps/web](./phase-02-move-web-app-into-apps-web.md) | Complete |
| 3 | [Scaffold API App and Shared Package](./phase-03-scaffold-api-app-and-shared-package.md) | Complete |
| 4 | [Docs and Verification](./phase-04-docs-and-verification.md) | Complete |

## Dependencies

- No unfinished overlapping plan found in `./plans` before creation.
- Root workspace config must land before the app move.
- Shared contracts and API scaffold should come after the workspace root exists.
- Docs must be updated only after the workspace shape is stable.

## Target Shape

```text
.
├── apps/
│   ├── web/
│   └── api/
├── packages/
│   └── contracts/
├── package.json
├── turbo.json
└── package-lock.json
```

## Notes

- Keep the first pass small. No backend framework explosion.
- Keep shared code in `packages/contracts` only when both apps need it.
- Keep `turbo.json` root-first. Add package-level overrides only if a package really needs them.
- Verified with `npm run check`, `npm audit --audit-level high`, and API smoke checks for `/health` and `/grading`.

## Unresolved Questions

- None. npm is now the canonical package manager.
