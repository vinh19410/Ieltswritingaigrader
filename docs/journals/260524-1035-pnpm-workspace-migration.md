---
date: 2026-05-24
topic: pnpm-workspace-migration
---

# pnpm Workspace Migration

## Context

Executed the plan at `plans/260524-1021-migrate-package-management-from-npm-to-pnpm/plan.md`. Goal: make pnpm the only current package-manager workflow for the Turborepo monorepo.

## What Happened

- Root `packageManager` moved from npm to `pnpm@11.2.2`.
- Added root `pnpm-workspace.yaml` for `apps/*` and `packages/*`.
- Replaced `package-lock.json` with `pnpm-lock.yaml`.
- Changed API dev script to build contracts with `pnpm --filter`.
- Changed the API dependency on contracts to `workspace:*` so pnpm resolves the local package.
- Updated README and repo docs to use pnpm commands.

## Verification

- `pnpm install --frozen-lockfile` passed.
- `pnpm run build` passed.
- `pnpm run typecheck` passed.
- `pnpm run check` passed.
- API dev smoke started on `PORT=9901` and printed the startup log.

## Notes

- `pnpm approve-builds --all` was required for pnpm 11 to allow `esbuild` and `@tailwindcss/oxide` install scripts.
- Existing uncommitted Turborepo layout changes predate this package-manager migration.

## Unresolved Questions

- None.
