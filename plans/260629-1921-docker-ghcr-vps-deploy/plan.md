---
title: "Docker Build → GHCR → VPS Deploy Pipeline"
description: ""
status: pending
priority: P2
branch: "develop"
tags: []
blockedBy: []
blocks: []
created: "2026-06-29T12:22:03.982Z"
createdBy: "ck:plan"
source: skill
---

# Docker Build → GHCR → VPS Deploy Pipeline

## Overview

Build a CI/CD pipeline: push to `main` → GitHub Actions builds Docker image → pushes to GHCR → SSH-deploys to VPS via `docker compose pull && up`.

The existing `apps/api/Dockerfile` has **wrong `--filter` names** (`@ielts-writing-ai-grader/*` instead of `@writebuddy/*`) — must fix first before CI can build.

**Flow:**
```
git push main
  → GH Actions: docker build (monorepo context) → push ghcr.io/<owner>/writebuddy-api:latest
  → SSH into VPS → docker compose pull api → docker compose up -d api
```

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Fix Dockerfile](./phase-01-fix-dockerfile.md) | Pending |
| 2 | [GitHub Actions CI/CD](./phase-02-github-actions-ci-cd.md) | Pending |
| 3 | [VPS Setup](./phase-03-vps-setup.md) | Pending |

## Dependencies

None — greenfield pipeline, no existing CI/CD to migrate.
