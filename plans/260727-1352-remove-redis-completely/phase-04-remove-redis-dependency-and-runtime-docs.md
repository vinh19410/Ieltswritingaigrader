---
phase: 4
title: "Remove Redis dependency and runtime docs"
status: pending
priority: P1
effort: "2-3h"
dependencies: [3]
---

# Phase 4: Remove Redis dependency and runtime docs

## Overview

After payment and leaderboard no longer need Redis, remove the remaining dependency, config, compose, and operator documentation references so the repository truth matches runtime reality.

## Requirements

- Functional: local and VPS compose no longer define a Redis service.
- Functional: active env examples and deployment docs no longer require `REDIS_URL`.
- Non-functional: dependency cleanup must leave the workspace buildable and documented accurately.

## Architecture

- Dependency cleanup removes `ioredis` from the API workspace and lets the lockfile converge through the normal package manager flow.
- Runtime cleanup removes Redis from local compose and VPS compose templates.
- Documentation cleanup updates active docs only; historical plans/journals may retain Redis references as archival records.

## Related Code Files

- Modify: `apps/api/package.json`
- Modify: `apps/api/.env.example`
- Modify: `docker-compose.yml`
- Modify: `deploy/vps-docker-compose.yml` (including `depends_on.redis` / healthcheck gates)
- Modify: `README.md`
- Modify: `docs/deployment-guide.md`
- Modify: `docs/docker-hub-vps-deploy-runbook.md`
- Modify: `docs/codebase-summary.md`
- Modify: `docs/system-architecture.md`
- Update via install: `pnpm-lock.yaml`

## Implementation Steps

1. Remove `ioredis` from `apps/api/package.json` and regenerate the lockfile with the project package manager.
2. Delete Redis services and `depends_on`/healthcheck dependencies from local/prod compose templates.
3. Remove `REDIS_URL` from active env examples and operator docs (`deployment-guide`, `docker-hub-vps-deploy-runbook`, README).
4. Update `docs/system-architecture.md` and `docs/codebase-summary.md` so they no longer list Redis as required runtime; document that payment SSE signaling is process-local (do not scale API replicas without a new cross-process transport).
5. Re-scan the repo and clean remaining active-runtime Redis references, intentionally excluding archives/journals/plans unless they have become misleading current docs.
6. Run validation commands and confirm the API still boots without Redis.

## Success Criteria

- [x] `apps/api/package.json` no longer lists `ioredis`; `apps/api/src` has zero `ioredis` imports.
- [x] Active compose/runtime docs describe only API and MongoDB where applicable.
- [x] `REDIS_URL` is removed from active env examples and deployment instructions.
- [x] Ops docs state payment SSE is in-process only (single-process assumption).
- [x] Repo scan of active runtime surfaces is clean; transitive lockfile `ioredis` (e.g. via unrelated packages) and historical `plans/`/`journals/` refs may remain and must be allowlisted, not treated as failure.

## Risk Assessment

The cleanup risk is documentation drift and partial runtime removal. If compose or docs still imply Redis is required, operators can provision or troubleshoot the wrong system even after the code no longer uses Redis.

<!-- Updated: Red Team Session 1 - docs inventory, depends_on, scan allowlist, single-process ops note -->
