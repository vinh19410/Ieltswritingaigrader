---
title: "Migrate package management from npm to pnpm"
description: "Switch the monorepo's canonical package manager, lockfile, workspace config, and docs from npm to pnpm without changing runtime behavior."
status: completed
priority: P2
effort: 3h
branch: main
tags: [infra, monorepo, pnpm, turbo]
blockedBy: []
blocks: []
created: 2026-05-24
createdBy: "ck:plan"
source: skill
---

# Migrate package management from npm to pnpm

## Overview

Make one atomic infra change: move root package-manager metadata, lockfile workflow, workspace invocation, and contributor docs from npm to pnpm. Keep Turbo task names, package names, app behavior, and shared runtime contracts unchanged.

## Context Links

- Root package-manager pin and workspace scripts: `package.json:5-15`
- npm-specific workspace invocation in API dev flow: `apps/api/package.json:6-10`
- `pnpm-lock.yaml` is currently gitignored: `.gitignore:35-38`
- Repo docs that still claim npm/package-lock is canonical: `README.md:15-46`, `docs/codebase-summary.md:7-15`, `docs/codebase-summary.md:71-75`, `docs/project-overview-pdr.md:7`, `docs/system-architecture.md:7`, `docs/code-standards.md:7`, `docs/deployment-guide.md:11-14`, `docs/project-roadmap.md:14`

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Switch Canonical Package Manager](./phase-01-switch-canonical-package-manager.md) | Done |

## Dependencies

- No unfinished overlapping plan found in `./plans`; the prior Turborepo migration plan is already complete at `plans/20260523-2020-turborepo-multi-app-api/plan.md:4`.
- Internal order is strict: root config + ignore rules -> workspace script migration -> lockfile regeneration -> doc updates -> verification.

## Completion Notes

- Completed on 2026-05-24.
- `pnpm install --frozen-lockfile`, `pnpm run build`, `pnpm run typecheck`, and `pnpm run check` passed.
- API dev smoke started on `PORT=9901` with pnpm filter syntax and was stopped after the startup log.
- Existing uncommitted Turborepo workspace changes remain in the worktree; this plan only changed package-manager config, lockfile, scripts, and docs.

## Success Gate

- Root canonical package manager is pnpm, with `pnpm-workspace.yaml` covering `apps/*` and `packages/*`.
- `package-lock.json` is removed and `pnpm-lock.yaml` exists without being gitignored.
- npm-specific repo scripts/docs are replaced by pnpm equivalents.
- `pnpm run build`, `pnpm run typecheck`, and `pnpm run check` pass.
- No changes land in `apps/web/src/**`, `apps/api/src/**`, or `packages/contracts/src/**`.
