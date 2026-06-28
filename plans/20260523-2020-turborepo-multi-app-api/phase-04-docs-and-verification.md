---
phase: 4
title: "Docs and Verification"
status: complete
priority: P2
effort: 4h
dependencies: [1, 2, 3]
---

# Phase 4: Docs and Verification

## Overview

Bring the repo docs back in sync with the new workspace shape and prove the monorepo is usable. This phase is the cleanup and truth pass after the structural migration.

## Context Links

- [README](../../README.md)
- [Project roadmap](../../docs/project-roadmap.md)
- [Codebase summary](../../docs/codebase-summary.md)
- [System architecture](../../docs/system-architecture.md)
- [Deployment guide](../../docs/deployment-guide.md)

## Requirements

- Functional: docs describe the real workspace layout and commands.
- Functional: root verification commands work across web and api workspaces.
- Non-functional: keep docs factual, not aspirational.

## Architecture

This phase does not change runtime behavior. It updates the human contract around the runtime so the workspace can be maintained without guessing.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/README.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/project-roadmap.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/codebase-summary.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/system-architecture.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/code-standards.md`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/package.json`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/turbo.json`

## Implementation Steps

1. Rewrite the README commands so they match the workspace root and the new app locations.
2. Update the repo docs to describe `apps/web`, `apps/api`, and `packages/contracts`.
3. Add the verification scripts needed for the new workspace: typecheck, lint, test, and a root aggregate check once those scripts exist.
4. Run the build and workspace commands from the root and confirm they route through Turborepo correctly.
5. Update the roadmap to mark the monorepo groundwork complete and note the API path as the next active step.
6. Keep the docs honest about what is still scaffold-only versus real product logic.

## Todo List

- [x] Update README commands.
- [x] Refresh architecture docs.
- [x] Refresh roadmap status.
- [x] Add root verification scripts.
- [x] Run workspace checks from the root.

## Success Criteria

- [x] Repo docs match the actual workspace layout.
- [x] Root commands work end to end.
- [x] Verification commands catch workspace regressions.
- [x] No doc still describes the repo as a single-package app.

## Verification

- `npm run check` passed.
- `npm audit --audit-level high` reported no vulnerabilities.
- API smoke checks passed after running the server on `PORT=3031`.

## Risk Assessment

- Docs can drift again if they are not updated in the same change set.
- Verification scripts can become noisy if added before the workspace packages expose matching scripts.
- Overstating API readiness would mislead future work.

## Security Considerations

- Keep deployment and env guidance aligned with the actual API boundary.
- Do not document placeholders as production endpoints.

## Next Steps

- After this phase, the repo should be ready for actual API feature work instead of more workspace reshaping.
