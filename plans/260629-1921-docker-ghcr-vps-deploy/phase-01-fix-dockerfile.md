---
phase: 1
title: "Fix Dockerfile"
status: pending
effort: "30m"
---

# Phase 1: Fix Dockerfile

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
4. Also copy `packages/contracts` build output into the pruned deploy stage if it's a workspace dep — `pnpm deploy --prod` handles this automatically via pnpm workspace protocol, so no extra COPY needed
5. Local verification: `docker build -f apps/api/Dockerfile -t writebuddy-api:test .` from repo root

## Fixed Dockerfile (target)

```dockerfile
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.2.2 --activate

FROM base AS build
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
RUN pnpm install --frozen-lockfile

COPY packages/contracts/ packages/contracts/
RUN pnpm --filter @writebuddy/contracts build

COPY apps/api/ apps/api/
RUN pnpm --filter @writebuddy/api build

RUN pnpm deploy --filter @writebuddy/api --prod /app/pruned

FROM node:22-alpine AS production
WORKDIR /app
COPY --from=build /app/pruned ./
EXPOSE 9001
CMD ["node", "dist/main.js"]
```

## Success Criteria

- [ ] `docker build -f apps/api/Dockerfile -t writebuddy-api:test .` completes without error from repo root
- [ ] Final image size is reasonable (< 300MB)
- [ ] `docker run --rm writebuddy-api:test node -e "console.log('ok')"` exits 0
