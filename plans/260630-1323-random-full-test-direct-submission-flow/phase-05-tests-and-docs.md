---
phase: 5
title: "Tests and docs"
status: completed
priority: P1
dependencies: [2, 3, 4]
---

# Phase 5: Tests and docs

## Overview

Verify the simplified Full Test flow, direct submission flow, and any new upload boundary. Update docs to match real behavior only.

## Requirements

- Functional: test Full Test random-only behavior and direct typed submission.
- Functional: test upload validation/extraction if Phase 4 is implemented.
- Non-functional: docs must not claim unsupported uploads work.

## Architecture

Use narrow checks first, then broader workspace checks because changes touch web UI and possibly shared contracts/API.

## Related Code Files

- Modify: relevant test files near changed components if existing test setup exists.
- Modify: `docs/codebase-summary.md`
- Modify: `docs/system-architecture.md`
- Modify: `docs/code-standards.md` only if contracts/state standards change.
- Modify: `README.md` only if prototype limits or commands change.

## Implementation Steps

1. Run focused TypeScript check for contracts after schema changes.
2. Run web typecheck after UI changes.
3. Run API typecheck/tests after upload/extraction changes.
4. Run root build when contracts or route generation changes.
5. Update docs:
   - Full Test setup is random-only.
   - Custom/direct submission supports typed text now.
   - Upload support is either implemented with real extraction or explicitly still pending.
6. If any docs mention manual Full Test picker, remove or revise.

## Success Criteria

- [x] `pnpm --filter @writebuddy/web typecheck` passes.
- [x] `pnpm --filter @writebuddy/contracts build` passes if contracts changed.
- [x] `pnpm --filter @writebuddy/api typecheck` passes if API changed.
- [x] `pnpm run build` passes when shared contracts/routes changed broadly.
- [x] Docs reflect actual behavior and do not overstate upload support.

## Risk Assessment

- Risk: no root test script exists. Mitigation: use available workspace typecheck/build commands from docs.
- Risk: docs drift from implementation. Mitigation: read changed code after implementation before docs update.
