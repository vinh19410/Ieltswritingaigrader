---
phase: 4
title: "Validation And Docs"
status: completed
priority: P2
dependencies: [1, 2, 3]
---

# Phase 4: Validation And Docs

## Context Links

- Plan: [Auto Lazy Improved Essay Collocations](./plan.md)
- Code standards: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/code-standards.md`
- System architecture: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/system-architecture.md`
- Codebase summary: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/codebase-summary.md`

## Overview

Run focused tests first, then broader workspace gates. Update evergreen docs only after implementation because this changes user-visible result behavior and the API rewrite response contract.

## Requirements

- Functional: tests cover new contract shape, rewrite cache behavior, quota-free endpoint behavior, prompt removal of `vocabularyEnhancements`, persistence/replay, and highlighting helper edge cases.
- Non-functional: keep validation narrow first, then run type/compile checks that cover shared contracts.
- Documentation: update docs that describe result UI/API contract after the behavior ships.

## Architecture

Validation should follow the changed boundaries:

```text
contracts package compile
  -> API grading tests
  -> API typecheck
  -> web helper tests
  -> web typecheck
  -> root typecheck/check when contracts + shared UI are stable
```

Docs sync should not overclaim production readiness. Keep prototype and quota caveats aligned with the existing docs.

## Related Code Files

- Modify docs after implementation: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/codebase-summary.md`
- Modify docs after implementation: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/system-architecture.md`
- Modify docs after implementation: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/project-roadmap.md`
- Modify changelog after implementation if repo practice expects it: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/project-changelog.md`
- Add journal after implementation if using `/ck:journal`: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/journals/`

## Implementation Steps

1. Run the contracts package compile script after contract edits.
2. Run `pnpm --filter @writebuddy/api test:grading` after backend tests are added.
3. Run `pnpm --filter @writebuddy/api typecheck`.
4. Run web helper tests with the existing Node test pattern, adding a package/root command only if the repo already has a suitable pattern; otherwise call the test file directly with `node --import tsx --test`.
5. Run `pnpm --filter @writebuddy/web typecheck`.
6. Run `pnpm run typecheck` and `pnpm run check` once shared contracts, API, and web compile.
7. Manually inspect the result UI in a dev session if auth/API config is available; otherwise note the skipped browser check.
8. Update evergreen docs to reflect: lazy improved essay, rewrite-derived collocations, vocabulary section removed, paragraph feedback hidden on result UI, rewrite endpoint zero-quota.
9. Record any runtime verification limitation in the implementation close-out; do not claim live OpenAI success unless actually tested.

## Success Criteria

- [ ] Contracts package compile passes.
- [ ] API grading tests cover cache/cold-generation/no-quota/prompt-removal paths.
- [ ] Web tests cover highlight segmentation including case-insensitive match, overlap, punctuation, and unmatched phrases.
- [ ] API and web typechecks pass.
- [ ] Root `pnpm run typecheck` and `pnpm run check` pass or failures are documented with exact causes.
- [ ] Docs are updated only for shipped behavior.
- [ ] Final report lists unresolved questions at end; expected value: None.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| OpenAI live test unavailable locally. | Low | Keep unit tests strong and state live verification skipped; do not block compile/test gates on secrets. |
| Existing eval metrics still mention vocabulary enhancements. | Medium | Either update/report them as legacy-only or document that rewrite collocations replace that metric. |
| Docs overstate production readiness. | Medium | Mirror current docs tone: prototype, API-backed, not production-hardened. |
| Broad `pnpm run check` fails due unrelated repo state. | Low | Report exact unrelated failure; do not weaken tests. |
