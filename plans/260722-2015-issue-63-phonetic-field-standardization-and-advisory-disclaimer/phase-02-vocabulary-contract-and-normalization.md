---
phase: 2
title: "Vocabulary and grading API boundaries"
status: completed
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: Vocabulary and grading API boundaries

## Context Links

- Shared contract: `./phase-01-start.md`
- Vocabulary API: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/vocabulary/`
- Rewrite path: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/grading/`

## Overview

Make every new/runtime response use `phonetic`, validate cache documents rather than casting, and require canonical slash output from vocabulary and rewrite prompts.

## Requirements

- Vocabulary prompt JSON key is `phonetic` and explicitly requests `/.../`.
- Vocabulary lookup parses cache through `vocabularyResultSchema`; no raw `as any` response or runtime legacy fallback.
- Seed validates normalized contract output before insert and does not regenerate existing rows during this change.
- Seed and migration select the same explicit `MONGODB_DB_NAME`; no hard-coded database remains in the writer path.
- Rewrite prompt removes legacy terminology and requires canonical phonetic pronunciation.
- Cached/fresh rewrite data continues through shared normalization and persists repairs.
- Malformed rewrite collocations become a cache miss/regeneration path (or replay omission), never an uncaught normalizer exception.

## Architecture

Prompts improve generation quality, but schemas/service boundaries remain authoritative. `VocabularyService` strips storage metadata then parses the result. Grading generated response and replay paths keep using `prepareImprovedEssayCollocationsForRewrite`, which now enforces slashes from Phase 1.

## File Inventory

| Action | Absolute file | Change | Test impact |
|---|---|---|---|
| Create | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/vocabulary/vocabulary-prompt-builder.test.ts` | Prompt contract tests | API test glob |
| Create | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/vocabulary/vocabulary.service.test.ts` | Cache response validation tests | API test glob |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/vocabulary/vocabulary-prompt-builder.ts` | New key/format | Prompt tests |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/vocabulary/vocabulary.service.ts` | Parse response and remove cast | Service tests |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/scripts/seed-vocabulary-cache.ts` | Store canonical parsed output | API typecheck |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/grading/grading-rewrite.service.ts` | Schema-parse cached collocations before normalization; recover invalid cache | Invalid-cache tests |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/grading/grading-rewrite-prompt-builder.ts` | Require `/.../` | Grading tests |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/grading/grading-rewrite.service.test.ts` | Canonical cache repair expectations | Existing tests |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/grading/grading-generated-rewrite-response.test.ts` | Raw/wrapped parser cases | Existing tests |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/submissions/submission-rewrite-cache.ts` | Parse replay collocations with shared schema | Replay tests |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/submissions/submission-rewrite-cache.test.ts` | Raw/double-slash/invalid replay cases | Existing tests |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/package.json` | Include vocabulary and migration tests | Root CI |

## Dependency Map

Phase 1 schema → vocabulary service/seed and rewrite normalizer. Phase 3 migration must produce documents accepted by this boundary.

## Tests Before

1. Add prompt tests that fail while old JSON key/legacy wording remains.
2. Add service tests proving raw cache leaks storage shape and unwrapped values before parsing.
3. Change rewrite expectations to canonical slashes and confirm failure.
4. Add malformed cache cases (`null`, number, mixed array) and verify cache miss/regeneration/replay omission instead of throwing.

## Refactor

1. Update both prompts.
2. Parse stripped vocabulary cache documents through the shared contract.
3. Parse rewrite collocation arrays through `improvedEssayCollocationsSchema` before alignment; preserve CAS persistence on repair.
4. Keep seed insert data sourced only from validated output and configured DB name.
5. Extend the API test command so new suites run in CI.

## Tests After

| Scenario | Expected |
|---|---|
| migrated cache with raw phonetic | response contains canonical `phonetic` only |
| cache missing/invalid phonetic | explicit validation failure; no legacy response |
| vocabulary/rewrite prompt | canonical key and slash instruction, no legacy runtime term |
| cached rewrite with raw value | response and persistence update use slash-wrapped value |
| already wrapped rewrite | unchanged; no double slash |
| malformed rewrite cache | cache miss/regeneration or omitted replay; no 500 from `.trim()` |

## Implementation Steps

1. Add prompt/service tests and update API test glob.
2. Update vocabulary prompt, service, and seed boundary.
3. Update rewrite prompt and regression expectations.
4. Run contract/API focused suites.

## Todo

- [x] New tests run under package/root CI.
- [x] Vocabulary response never uses `as any`.
- [x] New model output requests canonical `phonetic`.
- [x] Rewrite cache self-repair remains intact.
- [x] Submission-history replay uses the same schema and has malformed-cache coverage.
- [x] Seed and migration use the runtime-configured database name.

## Regression Gate

`pnpm --filter @writebuddy/contracts test && pnpm --filter @writebuddy/api test:grading && pnpm --filter @writebuddy/api test`

## Success Criteria

- [x] Public API and model prompts expose one field/format.
- [x] Corrupt/unmigrated cache cannot silently leak old shape.
- [x] Fresh and cached grading collocations are canonical.

## Risk Assessment

- New strict parsing makes rollout order observable; Phase 3 and production runbook are mandatory.
- API tests currently omit vocabulary; package script change must land with tests.

## Security Considerations

Do not log full model/cache documents. Validation errors may identify fields but must not expose secrets or user essay content.
