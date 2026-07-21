---
phase: 1
title: "Define importer contracts and config"
status: completed
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Define importer contracts and config

## Context Links

- [Plan overview](./plan.md)
- [Brainstorm report](../reports/260525-1404-mongodb-atlas-youpass-writing-importer-brainstorm.md)
- [API package scripts](../../apps/api/package.json)
- [API scaffold](../../apps/api/src/index.ts)
- [Git ignore env policy](../../.gitignore)

## Overview

Add the API-local CLI entrypoint, package script, and config loading boundary. This phase must not touch API HTTP routes or web question data.

## Key Insights

- `apps/api` already has `tsx`, ESM, and NodeNext TypeScript.
- Current env handling is minimal, so importer config should be isolated and fail fast.
- Safe default is dry-run; writes require `--apply`.

## Requirements

- Functional: expose one workspace script named `import:writing-questions`.
- Functional: parse `--input`, `--apply`, optional `--source-name`, and optional `--collection`.
- Functional: require `MONGODB_URI` for normal dry-run/apply; support `MONGODB_DB_NAME` fallback to URI database.
- Non-functional: no app behavior change; no network fetch except MongoDB connection in later phase.
- Non-functional: no secret value logged.

## Architecture

```text
package script -> import-writing-questions-cli.ts
  -> parse-import-writing-questions-args.ts
  -> load-writing-question-import-config.ts
  -> later phases run parse/dry-run/apply
```

## Related Code Files

| Action | File | Notes |
| --- | --- | --- |
| Modify | `apps/api/package.json` | Add `import:writing-questions`; add `mongodb` dependency later if preferred in this phase. |
| Create | `.env.example` | Add `MONGODB_URI=`, `MONGODB_DB_NAME=ielts_writing_ai_grader`. |
| Create | `apps/api/src/writing-question-importer/import-writing-questions-cli.ts` | CLI entrypoint; no business logic. |
| Create | `apps/api/src/writing-question-importer/parse-import-writing-questions-args.ts` | Node `util.parseArgs` wrapper. |
| Create | `apps/api/src/writing-question-importer/load-writing-question-import-config.ts` | Env/config validation and defaults. |
| Do not modify | `apps/api/src/index.ts` | HTTP API stays scaffold-only. |
| Do not modify | `apps/web/src/app/components/writing-questions.ts` | UI remains static first round. |

## File Inventory

| File | Action | Rough Size | Test Impact |
| --- | --- | ---: | --- |
| `apps/api/package.json` | Modify | tiny | CLI script smoke. |
| `.env.example` | Create/modify | tiny | Manual review. |
| `import-writing-questions-cli.ts` | Create | <100 LOC | CLI invocation test. |
| `parse-import-writing-questions-args.ts` | Create | <120 LOC | Unit tests for flags/errors. |
| `load-writing-question-import-config.ts` | Create | <120 LOC | Unit tests for missing env/defaults. |

## Interface Checklist

- [x] `parseImportWritingQuestionsArgs(argv)` returns `{ inputPath, apply, sourceName, collectionName }`.
- [x] `loadWritingQuestionImportConfig(env)` returns Mongo URI, DB name, collection name, timeout/app name defaults.
- [x] CLI exits non-zero for missing input/config.
- [x] CLI default mode is dry-run.

## Dependency Map

- Blocks Phase 2 parser entry.
- Blocks Phase 3 Mongo config.
- Phase 5 docs must reflect final script/env names.

## Implementation Steps

1. Add `.env.example` placeholders without real credentials.
2. Add `import:writing-questions` script to `apps/api/package.json`.
3. Create importer folder under `apps/api/src/writing-question-importer/`.
4. Implement args parsing with Node built-ins; avoid `commander`/`yargs`.
5. Implement config loader with safe defaults and redacted error messages.
6. Wire CLI entrypoint to print only mode/input/count placeholders until later phases fill runner.

## Success Criteria

- [x] Command fails clearly without `--input`.
- [x] Command defaults to dry-run and requires `--apply` for future writes.
- [x] Missing `MONGODB_URI` fails before normal dry-run/apply work.
- [x] No HTTP route or web data changes.
- [x] `pnpm --filter @ielts-writing-ai-grader/api typecheck` passes.

## Test Scenario Matrix

| Priority | Scenario | Expected |
| --- | --- | --- |
| Critical | Missing `--input` | Non-zero exit, concise usage. |
| Critical | No `MONGODB_URI` | Non-zero exit before import, no secret logging. |
| High | No `--apply` | Dry-run mode selected. |
| High | `--collection custom` | Config uses override. |
| Medium | Unknown flag | Non-zero exit. |

## Todo List

- [x] Add package script.
- [x] Add env placeholders.
- [x] Add args parser.
- [x] Add config loader.
- [x] Add CLI entrypoint.
- [x] Run API typecheck.

## Risk Assessment

- Risk: accidental Atlas writes. Mitigation: explicit `--apply` gate and dry-run default.
- Risk: DB ambiguity. Mitigation: clear `MONGODB_DB_NAME` handling and command summary.
- Risk: scope creep into API routes. Mitigation: no changes to `apps/api/src/index.ts`.

## Security Considerations

- Real `.env` stays ignored; commit only `.env.example`.
- Redact MongoDB URI in all errors/logs.
- No YouPass network requests or browser automation.

## Next Steps

- Phase 2 adds input schema, normalization, and hash generation.
