---
phase: 1
title: "Fix Dockerfile"
status: completed
effort: "30m"
---

# Phase 1: Fix Dockerfile

> Superseded context: the Dockerfile fix remains historical implementation evidence, but the GHCR deploy path is no longer canonical. Use [`Docker Hub VPS Deploy Migration`](../260702-2135-docker-hub-vps-deploy-migration/plan.md) for current deploy work.

## Overview

The current `apps/api/Dockerfile` uses the old package scope `@ielts-writing-ai-grader/*` but the actual package names are `@writebuddy/*` (see `apps/api/package.json` and `packages/contracts/package.json`). Fix filter names so the multi-stage build succeeds.

## Related Code Files

- Modify: `apps/api/Dockerfile`

## Current Dockerfile (broken)

```dockerfile
RUN pnpm --filter @ielts-writing-ai-grader/contracts build
RUN pnpm --filter @ielts-writing-ai-grader/api build
RUN pnpm deploy --filter @ielts-writing-ai-grader/api --prod /app/pruned
```

## Implementation Steps

1. Open `apps/api/Dockerfile`
2. Replace all `@ielts-writing-ai-grader/contracts` → `@writebuddy/contracts`
3. Replace all `@ielts-writing-ai-grader/api` → `@writebuddy/api`
4. Copy root `tsconfig.base.json` so the contracts package can build inside Docker
5. Local verification: `docker build -f apps/api/Dockerfile -t writebuddy-api:test .` from repo root
6. Use `pnpm deploy --legacy` for pnpm 11 workspace deploy behavior, then prune source/env/build-only files before final image copy

## Implemented Dockerfile

```dockerfile
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.2.2 --activate

FROM base AS build
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
RUN pnpm install --frozen-lockfile

COPY packages/contracts/ packages/contracts/
RUN pnpm --filter @writebuddy/contracts build

COPY apps/api/ apps/api/
RUN pnpm --filter @writebuddy/api build

RUN pnpm deploy --filter @writebuddy/api --prod --legacy /app/pruned
# Prunes source/env/build-only files before final image copy.

FROM alpine:3.22 AS production
RUN apk add --no-cache nodejs
WORKDIR /app
COPY --from=build /app/pruned ./
EXPOSE 9001
CMD ["node", "dist/main.js"]
```

## Success Criteria

- [x] `docker build -f apps/api/Dockerfile -t writebuddy-api:test .` completes without error from repo root
- [x] Final image size is reasonable (< 300MB): `268MB`
- [x] `docker run --rm writebuddy-api:test node -e "console.log('ok')"` exits 0
- [x] Final image excludes API-local `.env`, `.env.*`, `local-export*.json`, app `src`, and first-party contracts source files
