---
phase: 1
title: "Workspace Foundation"
status: complete
priority: P1
effort: 3h
dependencies: []
---

# Phase 1: Workspace Foundation

## Overview

Create the Turborepo root scaffolding and remove the current package-manager ambiguity. This phase makes the repo a real workspace root with one command surface and a clean place for `apps/*` and `packages/*`.

## Context Links

- [Turborepo workspace layout report](../reports/2026-05-23-turborepo-monorepo-minimal-workspace-layout-research.md)
- [README](../../README.md)
- [package.json](../../package.json)

## Requirements

- Functional: root workspace recognizes `apps/*` and `packages/*`.
- Functional: root scripts delegate to Turborepo.
- Functional: root config declares a single canonical package manager.
- Non-functional: keep the config minimal and easy to revert if the team changes package manager choice.

## Architecture

Root owns orchestration only. App/package workspaces own their own scripts and dependencies. Turborepo stays at the root as the task graph, not inside any app.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/package.json`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/.gitignore`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/turbo.json`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/tsconfig.base.json`
- Delete: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/pnpm-workspace.yaml` if npm remains the canonical package manager

## Implementation Steps

1. Pin the root package manager in `package.json` and rename the root package to a neutral monorepo root name.
2. Add npm workspace globs for `apps/*` and `packages/*`.
3. Add `turbo` as a root dev dependency and expose root `dev` and `build` scripts that call `turbo run`.
4. Add a small root `turbo.json` with shared `build` and `dev` tasks only.
5. Add a shared TypeScript base config so future app/package configs can extend one source.
6. Ignore Turborepo cache output in `.gitignore`.
7. Remove `pnpm-workspace.yaml` if npm remains the canonical package manager.
8. Run install once to refresh the lockfile and verify the workspace root resolves cleanly.

## Todo List

- [x] Pin the root package manager.
- [x] Add npm workspaces.
- [x] Add root Turborepo config.
- [x] Add shared TypeScript base config.
- [x] Remove stale pnpm workspace metadata if unused.
- [x] Verify install still resolves.

## Success Criteria

- [x] Root package is a valid workspace root.
- [x] `turbo` is installed and wired from the root.
- [x] `apps/*` and `packages/*` are recognized by the workspace config.
- [x] No mixed package-manager signals remain in the root config.

## Verification

- `npm install` refreshed the npm workspace lockfile.
- `npm run check` passed from the root.

## Risk Assessment

- Package-manager switch can churn the lockfile if chosen carelessly.
- A too-aggressive root script set can break the current single-app flow.
- Leaving both npm and pnpm workspace files around will confuse the next implementation pass.

## Security Considerations

- No auth or data boundary change yet.
- Keep root config free of secrets and env-specific settings.

## Next Steps

- Phase 2 can move the current Vite app into `apps/web` once the workspace root is stable.
