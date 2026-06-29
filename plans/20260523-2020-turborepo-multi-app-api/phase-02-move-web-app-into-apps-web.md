---
phase: 2
title: "Move Web App Into apps/web"
status: complete
priority: P1
effort: 6h
dependencies: [1]
---

# Phase 2: Move Web App Into apps/web

## Overview

Rehome the existing Vite app under `apps/web` without changing product behavior. This is the structural move that makes room for an API app and future shared packages.

## Context Links

- [Codebase summary](../../docs/codebase-summary.md)
- [System architecture](../../docs/system-architecture.md)
- [Current Vite entry flow](../../README.md)

## Requirements

- Functional: the current web app runs from `apps/web`.
- Functional: `npm run dev` and `npm run build` still work from the root through Turborepo.
- Functional: app-specific config lives with the app.
- Non-functional: keep the move mechanical; do not refactor UI behavior in the same phase.

## Architecture

The web app becomes one workspace package. Its Vite config, source tree, and app-local dependencies live together. The root only orchestrates it.

## Related Code Files

- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/package.json`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/tsconfig.json`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/index.html`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/vite.config.ts`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/postcss.config.mjs`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/**`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/package.json`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/README.md`
- Delete: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/index.html`
- Delete: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/src/**`
- Delete: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/vite.config.ts`
- Delete: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/postcss.config.mjs`
- Review: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/default_shadcn_theme.css`
- Review: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/release-manifest.json`
- Review: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/ATTRIBUTIONS.md`

## Implementation Steps

1. Create `apps/web` and move the current Vite app into it.
2. Give the web workspace its own `package.json` with explicit React and Vite dependencies.
3. Add a per-app `tsconfig.json` that extends the shared root base config.
4. Keep the existing app code and styling behavior intact after the move.
5. Classify generated Figma artifacts and move only files required by the runtime.
6. Update the root scripts and workspace references so root-level `dev` and `build` still reach the web app.
7. Update the README so the documented commands match the new workspace layout.
8. Run a production build from the workspace root and verify the web app still boots.

## Todo List

- [x] Move the web app into `apps/web`.
- [x] Add app-local package metadata.
- [x] Add app-local TypeScript config.
- [x] Preserve current UI behavior.
- [x] Update root command docs.

## Success Criteria

- [x] The app runs from `apps/web`.
- [x] The old root web entry files are gone.
- [x] Root orchestration still reaches the web app.
- [x] No behavior drift in the UI shell.

## Verification

- `npm run check` built and typechecked the moved web workspace.
- The production web build completed through Turborepo.

## Risk Assessment

- Path changes can break relative asset or config references if any root assumptions remain.
- Moving app files without a local `package.json` leaves the repo half-migrated.
- Mixing app code and root orchestration again later will undo the workspace benefit.

## Security Considerations

- No API exposure yet.
- Keep browser-facing env usage local to `apps/web`.

## Next Steps

- Phase 3 can add `apps/api` and `packages/contracts` once the web app lives cleanly in its own workspace.
