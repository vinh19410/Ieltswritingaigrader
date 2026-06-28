---
title: Refactor API from Hono to NestJS
description: >-
  Full replacement of apps/api from Hono to NestJS with CJS defaults, nest CLI
  conventions, MongoDB native driver, and CLI commands
status: pending
priority: P1
branch: main
tags:
  - nestjs
  - refactor
  - api
blockedBy: []
blocks: []
created: '2026-05-26T13:34:02.177Z'
createdBy: 'ck:plan'
source: skill
---

# Refactor API from Hono to NestJS

## Overview

Replace the entire `apps/api` Hono scaffold with a NestJS application. Switch to NestJS defaults (CommonJS, `nest start` for dev, NestJS CLI conventions). Migrate all 3 HTTP routes, convert the writing-question importer CLI and YouPass crawler into NestJS standalone commands, and keep the same MongoDB native driver (v7) with proper DI.

## Key Decisions

- **Module system:** CJS (NestJS default) — tsconfig targets CommonJS
- **Dev command:** `nest start --watch` (replaces `tsx watch`)
- **MongoDB:** Native driver via custom provider (no Mongoose)
- **CLI scripts:** NestJS standalone app with `nest-commander` for importer + crawler
- **Port:** 9001 (unchanged)
- **Contracts:** Keep `@ielts-writing-ai-grader/contracts` workspace dependency (ESM package consumed via `esModuleInterop`)

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Remove Hono and scaffold NestJS app](./phase-01-remove-hono-and-scaffold-nestjs-app.md) | Pending | Completed |
| 2 | [Implement MongoDB module and config](./phase-02-implement-mongodb-module-and-config.md) | Pending | Completed |
| 3 | [Migrate HTTP routes to NestJS controllers](./phase-03-migrate-http-routes-to-nestjs-controllers.md) | Pending | Completed |
| 4 | [Convert CLI scripts to NestJS commands](./phase-04-convert-cli-scripts-to-nestjs-commands.md) | Pending | Completed |
| 5 | [Update Turborepo integration and scripts](./phase-05-update-turborepo-integration-and-scripts.md) | Pending | Completed |
| 6 | [Testing and verification](./phase-06-testing-and-verification.md) | Pending | Completed |

## Dependencies

- `@ielts-writing-ai-grader/contracts` must remain ESM — NestJS app consumes it via `esModuleInterop`
- MongoDB Atlas connection string from `.env` (unchanged)
- Turborepo pipeline must still trigger `build` and `dev` correctly
