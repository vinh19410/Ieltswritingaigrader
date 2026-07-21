---
phase: 4
title: "Add verification fixtures and scripts"
status: completed
priority: P2
effort: "2h"
dependencies: [1, 2, 3]
---

# Phase 4: Add verification fixtures and scripts

## Context Links

- [Plan overview](./plan.md)
- [Root scripts](../../package.json)
- [API package scripts](../../apps/api/package.json)
- [Code standards](../../docs/code-standards.md)

## Overview

Add focused importer tests and scrubbed fixtures without broadening repo test infrastructure. Unit tests cover args/config/schema/hash; Atlas integration checks are gated behind env vars and use a non-production collection.

## Key Insights

- Root has no test script today; keep first test surface API-local.
- Node has a built-in test runner; `tsx` can execute TypeScript tests.
- Fixtures must not commit real YouPass datasets or copyrighted sample answers.

## Requirements

- Functional: add `test:writing-questions-importer` API script.
- Functional: include scrubbed sample JSON fixture.
- Functional: unit tests run without MongoDB credentials.
- Functional: optional integration tests run only when explicit env flags are present.
- Non-functional: no fake production data; fixture content must be original/synthetic.

## Architecture

```text
unit tests
  -> args/config/schema/normalizer/hash/document builder

optional integration tests
  -> gated env
  -> dedicated test DB/collection
  -> dry-run + apply + rerun
```

## Related Code Files

| Action | File | Notes |
| --- | --- | --- |
| Modify | `apps/api/package.json` | Add importer test script. |
| Create | `apps/api/src/writing-question-importer/__fixtures__/youpass-writing-sample.json` | Synthetic fixture only. |
| Create | `apps/api/src/writing-question-importer/*.test.ts` | Focused tests for importer modules. |
| Optional create | `apps/api/src/writing-question-importer/writing-question-repository.integration.test.ts` | Env-gated Atlas test. |

## File Inventory

| File | Action | Rough Size | Test Impact |
| --- | --- | ---: | --- |
| `__fixtures__/youpass-writing-sample.json` | Create | tiny | Parser/CLI tests. |
| `parse-import-writing-questions-args.test.ts` | Create | <150 LOC | Args coverage. |
| `normalize-writing-question-record.test.ts` | Create | <180 LOC | Schema/normalization. |
| `create-writing-question-content-hash.test.ts` | Create | <100 LOC | Hash stability. |
| `run-writing-question-import.test.ts` | Create | <180 LOC | Dry-run counts. |
| `writing-question-repository.integration.test.ts` | Optional create | <180 LOC | Atlas apply idempotency. |

## Interface Checklist

- [x] API package script runs unit tests.
- [x] Unit tests need no real Atlas credentials.
- [x] Integration test requires explicit env gate, test DB, and test collection.
- [x] Test fixture is synthetic and small.

## Dependency Map

- Depends on Phases 1-3.
- Can run in parallel with Phase 5 after Phase 3, if docs owner does not edit test files.

## Implementation Steps

1. Add synthetic fixture with one Task 1 and one Task 2 record.
2. Add Node test runner script in API package.
3. Write args/config/parser/normalizer/hash/document unit tests.
4. Add dry-run runner test that asserts zero writes through a repository stub.
5. Add optional Atlas integration test behind env flags if feasible.
6. Run `pnpm --filter @ielts-writing-ai-grader/api test:writing-questions-importer`.
7. Run `pnpm run typecheck` and `pnpm run check`.

## Success Criteria

- [x] Importer unit test suite passes without Atlas credentials.
- [x] Dry-run test proves no repository write call.
- [x] Hash stability test passes.
- [x] Optional integration test documents required env and uses non-production collection.
- [x] `pnpm run typecheck` passes.

## Test Scenario Matrix

| Priority | Scenario | Expected |
| --- | --- | --- |
| Critical | Unit suite no env | Passes without MongoDB. |
| Critical | Dry-run runner | No write/index method called. |
| High | Apply integration same file twice | No duplicate documents. |
| High | Invalid fixture row | Counted invalid, no content logged. |
| Medium | Custom collection in integration | Writes to test collection only. |

## Todo List

- [x] Add fixture.
- [x] Add test script.
- [x] Add unit tests.
- [x] Add optional integration test or documented manual smoke if credentials unavailable.
- [x] Run test/typecheck/check commands.

## Risk Assessment

- Risk: live DB tests flaky. Mitigation: gate integration tests and keep unit tests default.
- Risk: fixture rights issue. Mitigation: synthetic text only.
- Risk: adding broad test infra delays feature. Mitigation: keep scripts API-local.

## Security Considerations

- Never commit real Atlas URI or real source exports.
- Integration tests must refuse production-like collection names unless explicitly allowed.
- Test logs remain aggregate-only.

## Next Steps

- Phase 5 documents commands, env, safety constraints, and rollback.
