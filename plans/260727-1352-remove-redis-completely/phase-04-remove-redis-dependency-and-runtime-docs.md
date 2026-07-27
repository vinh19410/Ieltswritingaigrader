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
- Modify: `deploy/vps-docker-compose.yml`
- Modify: `README.md`
- Modify: `docs/deployment-guide.md`
- Modify if needed: `docs/codebase-summary.md`
- Modify if needed: `docs/system-architecture.md`
- Update via install: `pnpm-lock.yaml`

## Implementation Steps

1. Remove `ioredis` and regenerate the lockfile with the project package manager.
2. Delete Redis services and healthcheck dependencies from local/prod compose templates.
3. Remove `REDIS_URL` from active env examples and operator docs.
4. Re-scan the repo and clean remaining active-runtime Redis references, intentionally excluding archives/journals unless they have become misleading current docs.
5. Run validation commands and confirm the API still boots without Redis.

## Success Criteria

- [ ] `apps/api/package.json` and lockfile no longer include `ioredis` as a workspace dependency.
- [ ] Active compose/runtime docs describe only API and MongoDB where applicable.
- [ ] `REDIS_URL` is removed from active env examples and deployment instructions.
- [ ] Repo scan confirms only intentional historical Redis references remain.

## Risk Assessment

The cleanup risk is documentation drift and partial runtime removal. If compose or docs still imply Redis is required, operators can provision or troubleshoot the wrong system even after the code no longer uses Redis.
