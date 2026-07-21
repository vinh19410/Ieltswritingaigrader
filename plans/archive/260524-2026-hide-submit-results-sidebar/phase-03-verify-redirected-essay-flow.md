---
phase: 3
title: "Verify redirected essay flow"
status: completed
priority: P2
effort: "45m"
dependencies: [2]
---

# Phase 3: Verify redirected essay flow

## Context Links

- [Plan](./plan.md)
- [Phase 2](./phase-02-update-sidebar-route-model.md)
- `package.json`
- `apps/web/package.json`
- `docs/codebase-summary.md`
- `docs/system-architecture.md`
- `docs/project-changelog.md`
- `docs/project-roadmap.md`

## Overview

Validate that hiding sidebar items did not break the essay submission route flow, then update docs if the user-facing navigation model changed.

## Key Insights

- Repo has `pnpm run typecheck`, `pnpm run build`, and `pnpm run check`.
- No test script exists yet.
- Docs currently mention Submit and Results as URL routes, which remains true; wording may need to say they are internal flow routes, not sidebar menu items.

## Requirements

- Functional: flow works from question selection through results.
- Non-functional: docs stay honest about transient state and mock grading.

## Architecture

Verification path:

```text
pnpm run typecheck -> pnpm run build -> browser smoke flow
```

Smoke flow:

```text
/questions -> choose prompt -> /submit -> submit essay -> /results
```

## Related Code Files

- Modify if needed: `docs/codebase-summary.md`
- Modify if needed: `docs/system-architecture.md`
- Modify if needed: `docs/project-changelog.md`
- Modify if needed: `docs/project-roadmap.md`
- Do not modify: `apps/web/src/routeTree.gen.ts` by hand

## Implementation Steps

1. Run `pnpm run typecheck`.
2. Run `pnpm run build`.
3. Run `pnpm run check` if time permits; it duplicates build + typecheck through Turbo.
4. Start the dev server only if browser smoke testing is needed.
5. In browser, verify sidebar does not show `Submit` or `Results`.
6. Verify choose-question redirects to `/submit`.
7. Verify submit redirects to `/results`.
8. Verify `/tracking`, `/drills`, and `/plans` sidebar navigation still works.
9. Update docs and changelog only if navigation description changed materially.

## Todo List

- [x] Run typecheck.
- [x] Run build.
- [x] Smoke test sidebar items by static component inspection.
- [x] Smoke test question-to-submit redirect by route-flow inspection.
- [x] Smoke test submit-to-results redirect by route-flow inspection.
- [x] Update docs/changelog if needed.

## Success Criteria

- [x] Compile/typecheck passes.
- [x] Sidebar has no `Submit` or `Results` menu entries.
- [x] `/submit` and `/results` still render as internal flow screens.
- [x] Docs either remain accurate or are updated.

## Verification Notes

- `pnpm run typecheck`, `pnpm run build`, and `pnpm run check` passed.
- Browser automation was unavailable in this session, so smoke checks used route/component inspection plus tester and code-reviewer validation.

## Risk Assessment

- Risk: visual smoke testing not possible in the environment. Mitigation: report limitation and rely on typecheck/build plus route/component inspection.
- Risk: docs overstate sidebar behavior. Mitigation: update docs to distinguish visible sidebar sections from route-only flow screens.

## Security Considerations

- No new data collection, storage, auth, or network calls.

## Next Steps

- After verification, run code review if implementation touches code.
