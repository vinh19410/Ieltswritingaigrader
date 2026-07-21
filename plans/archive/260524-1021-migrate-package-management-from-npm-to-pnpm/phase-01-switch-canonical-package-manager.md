---
phase: 1
title: "Switch Canonical Package Manager"
status: completed
priority: P2
effort: "3h"
dependencies: []
---

# Phase 1: Switch Canonical Package Manager

## Context Links

- `package.json:5-15`
- `apps/api/package.json:6-10`
- `.gitignore:35-38`
- `README.md:15-46`
- `docs/codebase-summary.md:7-15`
- `docs/codebase-summary.md:71-75`
- `docs/project-overview-pdr.md:7`
- `docs/system-architecture.md:7`
- `docs/code-standards.md:7`
- `docs/deployment-guide.md:11-14`
- `docs/project-roadmap.md:14`
- `plans/20260523-2020-turborepo-multi-app-api/plan.md:4-23`
- Root file check on 2026-05-24: `package-lock.json` present; `pnpm-workspace.yaml` absent; `pnpm-lock.yaml` absent.

## Overview

Switch contributor and workspace package-management flows from npm to pnpm without changing runtime code or public contracts. Priority `P2`; single-phase because file ownership is shared across root config, one workspace script, and repo docs.

## Key Insights

- Root task scripts already proxy through Turbo at `package.json:11-15`; command names can stay stable while callers switch from `npm run` to `pnpm run`.
- The only repo-local script hardcoded to npm workspace syntax is `apps/api/package.json:8`.
- Acceptance will fail unless `.gitignore:37` stops excluding `pnpm-lock.yaml`.

## Requirements

- Functional: set root `packageManager` to pinned pnpm, add `pnpm-workspace.yaml` for `apps/*` and `packages/*`, remove `package-lock.json`, generate and track `pnpm-lock.yaml`, replace npm-specific workspace commands, and rewrite repo docs to pnpm wording.
- Non-functional: no dependency upgrades beyond lockfile resolution, no app/API/schema behavior changes, one atomic migration commit to avoid mixed-lockfile state.

## Architecture

Data flow:
1. Inputs: root manifest/config, workspace manifests, lockfiles, and repo docs.
2. Transform: update package-manager metadata, add pnpm workspace manifest, swap npm workspace syntax to pnpm filter syntax, regenerate dependency graph via `pnpm install`, rewrite operator docs.
3. Outputs: tracked `pnpm-workspace.yaml` and `pnpm-lock.yaml`, removed `package-lock.json`, pnpm-based setup/run docs, unchanged runtime source tree.

Backwards compatibility:
- Keep existing package names and Turbo script names.
- Keep `package.json.workspaces` unless pnpm tooling proves it harmful; `pnpm-workspace.yaml` becomes canonical while the existing field remains safe for tool compatibility.
- Runtime/API/contracts stay backward compatible because no files under `apps/*/src` or `packages/contracts/src` should change.

## Related Code Files

- Create: `pnpm-workspace.yaml`, `pnpm-lock.yaml`
- Modify: `package.json`, `apps/api/package.json`, `.gitignore`, `README.md`, `docs/codebase-summary.md`, `docs/project-overview-pdr.md`, `docs/system-architecture.md`, `docs/code-standards.md`, `docs/deployment-guide.md`, `docs/project-roadmap.md`
- Delete: `package-lock.json`

## Implementation Steps

1. Update root package-manager metadata: pin pnpm in `package.json`, add `pnpm-workspace.yaml`, and stop ignoring `pnpm-lock.yaml` before generating any new lockfile.
2. Replace npm-only workspace syntax in `apps/api/package.json:8` with pnpm filter/run syntax; grep repo-owned scripts for any missed npm-specific invocations.
3. Remove `package-lock.json`, run `pnpm install` at repo root, and inspect the diff to confirm only expected lockfile and install-metadata changes landed.
4. Rewrite repo-facing docs so install/run/build/typecheck/check instructions and workspace wording all point to pnpm.
5. Verify with `pnpm run build`, `pnpm run typecheck`, `pnpm run check`, plus a short `pnpm run dev` or API dev smoke start to catch workspace-script regressions.

## Todo List

- [x] Update root config and ignore rules
- [x] Migrate workspace script syntax
- [x] Replace lockfiles with pnpm equivalents
- [x] Rewrite README and repo docs
- [x] Run pnpm verification commands and inspect changed file set

## Test Matrix

- Unit: none added; config-only migration, no runtime logic change expected.
- Integration: `pnpm install`, `pnpm run build`, `pnpm run typecheck`, `pnpm run check`.
- End-to-end smoke: start `pnpm run dev` long enough to confirm Turbo can fan out and the API dev script no longer depends on npm.

## Success Criteria

- [x] `package.json` declares pnpm as canonical package manager.
- [x] Root `pnpm-workspace.yaml` includes `apps/*` and `packages/*`.
- [x] `.gitignore` allows `pnpm-lock.yaml` to be tracked; `package-lock.json` is gone.
- [x] Repo docs use pnpm commands and pnpm/Turborepo wording.
- [x] `pnpm run build`, `pnpm run typecheck`, and `pnpm run check` exit `0`.
- [x] No runtime code or contract files changed as part of this pnpm migration.

## Risk Assessment

| Risk | Likelihood x Impact | Mitigation |
| --- | --- | --- |
| `pnpm-lock.yaml` stays ignored and never lands in git | High x High | Update `.gitignore` first; confirm `git status` shows the lockfile before finishing |
| API dev flow breaks because `apps/api/package.json:8` still assumes npm workspace flags | Medium x High | Replace with pnpm filter syntax and smoke-start the API or root dev graph |
| Lockfile regeneration changes transitive resolution in a way that breaks builds | Medium x Medium | Do no manual dependency upgrades; inspect the lockfile diff; gate on `build`, `typecheck`, `check` |
| Docs drift leaves contributors using npm commands | Medium x Medium | Update every repo-owned npm mention listed above in the same commit |

## Security Considerations

- No auth, secrets, or runtime data paths change.
- Treat the new lockfile as a supply-chain control artifact; it must be committed and reviewable.
- Do not introduce postinstall hooks or new package manager side effects beyond normal pnpm installation.

## Rollback Plan

- Revert the migration commit as one unit.
- Restore `package-lock.json`, remove `pnpm-workspace.yaml` and `pnpm-lock.yaml`, and revert docs/package-manager metadata.
- Reinstall with npm to recover the prior workspace state before any follow-up work.

## Next Steps

- After merge, tell contributors to switch local install/run commands to pnpm.
- CI/deploy changes stay out of scope for this plan; handle them later only if those pipelines exist and still assume npm.
