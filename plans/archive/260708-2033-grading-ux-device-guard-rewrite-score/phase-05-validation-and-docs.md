---
phase: 5
title: "Validation And Docs"
status: completed
priority: P2
dependencies: [1, 2, 3, 4]
effort: "small"
---

# Phase 5: Validation And Docs

## Context Links

- Root scripts: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/package.json`
- API scripts: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/package.json`
- Web scripts: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/package.json`
- Project docs: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/codebase-summary.md`, `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/system-architecture.md`

## Overview

Run focused and broad validation, perform viewport checks for product device guard and iPad Air landscape split, then update evergreen docs only if implementation changes shipped behavior or architecture.

## Requirements

- Functional: all phase-specific tests pass.
- Functional: web typecheck and API grading tests pass.
- Functional: manual/automated viewport checks cover phone, tablet portrait, iPad Air landscape, and desktop.
- Functional: docs updated if behavior ships.
- Non-functional: do not weaken tests or hide failures.

## Architecture

Validation matrix:

| Area | Gate |
| --- | --- |
| Contracts/API rewrite | `pnpm --filter @writebuddy/api test:grading` |
| API type safety | `pnpm --filter @writebuddy/api typecheck` |
| Contracts type safety | `pnpm --filter @writebuddy/contracts typecheck` |
| Web type safety | `pnpm --filter @writebuddy/web typecheck` |
| Whole workspace | `pnpm run typecheck`, then `pnpm run check` if time/CI parity needed |
| Web targeted tests | `pnpm exec tsx --test apps/web/test/*.test.ts` |
| Device UX | browser viewport checks |

## Related Code Files

- Modify if behavior ships: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/codebase-summary.md` — summarize device guard, rewrite overall score, tab navigation.
- Modify if architecture changed materially: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/system-architecture.md` — mention product route guard and rewrite score metadata.
- Modify if needed: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/design-guidelines.md` — document phone unsupported/tablet landscape expectation only if product design policy is now durable.

## Implementation Steps

### Tests Before

1. Confirm Phase 1-4 focused tests exist and fail before implementation when run individually.
2. Confirm manual viewport checklist is written before visual validation.

### Refactor

3. Run focused API tests and fix failures.
4. Run web typecheck and targeted web tests.
5. Run root typecheck.
6. Run `pnpm run check` if touched contracts or shared behavior create wider risk.
7. Browser/viewport validation:
   - phone 390x844 coarse pointer: unsupported notice;
   - tablet 820x1180 portrait coarse pointer: rotate notice;
   - iPad Air landscape 1180x820 coarse pointer: product UI and split surfaces;
   - desktop 1440x900 fine pointer: normal app.
8. Update docs only after code behavior is verified.

### Tests After

9. Re-run any failed focused checks after fixes.
10. Re-run broad typecheck after docs/code final edits if imports changed.

### Regression Gate

```bash
pnpm --filter @writebuddy/api test:grading
pnpm --filter @writebuddy/web typecheck
pnpm --filter @writebuddy/api typecheck
pnpm --filter @writebuddy/contracts typecheck
pnpm run typecheck
```

## Success Criteria

- [x] Phase 1-4 focused tests pass.
- [x] Web and API typechecks pass.
- [x] Device guard viewport checklist passes.
- [x] iPad Air landscape split verified.
- [x] Docs impact explicitly recorded as none/minor/major.
- [x] Any updated docs cite actual shipped behavior, not planned behavior.

## Risk Assessment

- Risk: no root lint script exists. Mitigation: rely on typecheck/check/test gates available in repo.
- Risk: viewport validation cannot prove all physical tablets. Mitigation: validate media-query logic plus browser emulation, then note residual real-device risk.
- Risk: docs drift if updated before code settles. Mitigation: update docs only after verification.

## Security Considerations

- Ensure no test fixtures or docs include real user essays, tokens, env values, or private logs.

## Open Questions

None.
