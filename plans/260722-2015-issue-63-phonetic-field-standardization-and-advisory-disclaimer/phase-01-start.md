---
phase: 1
title: "Shared phonetic contract and TDD baseline"
status: completed
priority: P1
effort: "1.5h"
dependencies: []
---

# Phase 1: Shared phonetic contract and TDD baseline

## Context Links

- Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/63
- Contract source: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/packages/contracts/src/`
- Existing alignment tests: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/packages/contracts/test/improved-essay-collocation-alignment.test.ts`

## Overview

Introduce the single shared parser/normalizer used by vocabulary and grading collocations. Lock current failures with tests before changing contracts.

## Requirements

- Functional: trim input, remove duplicate outer slashes, emit exactly `/${core}/`, reject non-string/empty/only-slash values.
- Functional: vocabulary output field becomes `phonetic`; improved-essay collocation schema uses the same canonical schema.
- Non-functional: normalization idempotent; no long-term legacy public field or fallback.

## Architecture

`phonetic-contracts.ts` owns `normalizePhonetic`, safe nullable normalization, and the Zod schema. Both vocabulary and grading schemas import it; alignment logic reuses it so model, cache, replay, and UI-bound data converge on one invariant.

## File Inventory

| Action | Absolute file | Change | Test impact |
|---|---|---|---|
| Create | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/packages/contracts/src/phonetic-contracts.ts` | Shared helper and schema | New unit matrix |
| Create | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/packages/contracts/test/phonetic-contracts.test.ts` | Canonical/rejection tests | Direct |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/packages/contracts/src/vocabulary-contracts.ts` | Rename field and apply schema | Contract regression |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/packages/contracts/src/grading-contracts.ts` | Apply canonical schema | Rewrite regression |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/packages/contracts/src/improved-essay-collocation-alignment.ts` | Normalize overrides and cached values | Existing alignment tests |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/packages/contracts/src/index.ts` | Export helper/schema | Build/typecheck |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/packages/contracts/test/improved-essay-collocation-alignment.test.ts` | Expect slash-wrapped values | Existing regression |

## Dependency Map

`phonetic-contracts.ts` → vocabulary/grading schemas → API parsers and cache logic in Phases 2-3. No reverse dependency into applications.

## Tests Before

1. Add failing tests for raw, wrapped, double-wrapped, whitespace, empty, and only-slash values.
2. Add failing contract assertions that vocabulary emits `phonetic` and collocation normalization wraps the hard-coded pronunciation.

## Refactor

1. Implement shared helper/schema with a non-empty core check after outer-slash removal.
2. Replace duplicated string validation in both schemas.
3. Route `REQUIRED_PHONETICS` and incoming collocations through the helper.

## Tests After

| Scenario | Expected |
|---|---|
| `fəˈnet.ɪk` | `/fəˈnet.ɪk/` |
| `/fəˈnet.ɪk/` | unchanged |
| `//fəˈnet.ɪk//` | `/fəˈnet.ɪk/` |
| spaces around value | trimmed canonical output |
| empty, whitespace, `/`, `//`, non-string | schema failure |
| alignment override without slashes | canonical slash-wrapped output and `changed=true` |

## Implementation Steps

1. Write tests first and confirm targeted failure.
2. Add helper/schema and exports.
3. Update vocabulary and grading contracts.
4. Update alignment logic and expectations.

## Todo

- [x] Tests fail for missing canonical helper/field.
- [x] Shared contract implemented and exported.
- [x] Both contract families use it.
- [x] Existing alignment behavior preserved except canonical slash output.

## Regression Gate

`pnpm --filter @writebuddy/contracts test && pnpm --filter @writebuddy/contracts typecheck`

## Success Criteria

- [x] One shared invariant owns every runtime pronunciation value.
- [x] No empty or only-slash output can pass schema parsing.
- [x] Contract tests pass with canonical output.

## Risk Assessment

- Zod transforms change parsed output; enumerate API consumers in Phase 2 before shipping.
- Over-stripping internal slashes would corrupt data; remove only leading/trailing slash runs.

## Security Considerations

No auth change. Treat model/cache values as untrusted strings and validate before response/persistence.
