---
phase: 3
title: "Scaffold API App and Shared Package"
status: complete
priority: P1
effort: 1d
dependencies: [1, 2]
---

# Phase 3: Scaffold API App and Shared Package

## Overview

Add the first backend workspace and a shared contract boundary. The goal is not a full product API yet; the goal is a clean, tiny API app plus a reusable package for request and response shapes.

## Context Links

- [API bootstrap research report](../reports/research-20260523-minimal-api-bootstrap-turborepo.md)
- [System architecture](../../docs/system-architecture.md)
- [Code standards](../../docs/code-standards.md)

## Requirements

- Functional: `apps/api` starts as a separate workspace app.
- Functional: `packages/contracts` exports shared schemas or DTO types.
- Functional: the API has at least a health endpoint and one placeholder grading route shape.
- Non-functional: keep the framework small and obvious.

## Architecture

`apps/api` owns HTTP handling. `packages/contracts` owns the data boundary. The web app depends only on the exported contracts, never on API internals.

Recommended stack for the first pass:
- `Hono` for the API app.
- `zod` or equivalent runtime schema support in `packages/contracts`.
- local workspace package linking between web, api, and contracts.

## Related Code Files

- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/package.json`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/tsconfig.json`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/index.ts`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/package.json`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/tsconfig.json`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/index.ts`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-contracts.ts`

## Implementation Steps

1. Scaffold `apps/api` with its own package metadata, start script, and build script.
2. Add a minimal Hono server with `/health` and a placeholder grading route.
3. Create `packages/contracts` with exported request/response schemas and inferred types.
4. Wire the API to consume the shared contracts directly from the workspace package.
5. Add local workspace dependency references from the web app only if a real shared boundary is needed now.
6. Keep the API response honest: placeholder routes should say they are placeholders, not fake production grading.
7. Verify the API package compiles and starts independently from the web app.

## Todo List

- [x] Scaffold the API workspace.
- [x] Scaffold the contracts workspace.
- [x] Export shared schemas or DTOs.
- [x] Wire package dependencies through the workspace.
- [x] Add a clear placeholder health route.

## Success Criteria

- [x] `apps/api` exists as a real workspace package.
- [x] `packages/contracts` exists and can be imported by the API.
- [x] The API compiles without depending on the web app.
- [x] Shared types live in one place instead of being duplicated.

## Verification

- `npm run check` built and typechecked the API and contracts workspaces.
- Local API smoke checks passed for `GET /health` and placeholder `POST /grading`.

## Risk Assessment

- Choosing a heavy API framework too early will create unused ceremony.
- Skipping a shared contract package will force duplicate request/response shapes later.
- Faking a real grading endpoint would make the API look complete when it is not.

## Security Considerations

- Validate inbound payloads at the API boundary.
- Keep CORS and env handling explicit once the web app starts calling the API.
- Do not expose secrets or private config through the contracts package.

## Next Steps

- Phase 4 can document the new workspace shape and add the verification commands that prove the monorepo works end to end.
