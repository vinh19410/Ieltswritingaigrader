---
phase: 3
title: "Add MongoDB Atlas persistence and indexes"
status: completed
priority: P1
effort: "3h"
dependencies: [1, 2]
---

# Phase 3: Add MongoDB Atlas persistence and indexes

## Context Links

- [Plan overview](./plan.md)
- [System architecture: no persistence yet](../../docs/system-architecture.md)
- [API package](../../apps/api/package.json)
- [Brainstorm report](../reports/260525-1404-mongodb-atlas-youpass-writing-importer-brainstorm.md)

## Overview

Add the MongoDB Atlas persistence boundary for the importer. Apply mode ensures indexes and upserts normalized records into `writing_questions` with `status: "draft"` every time.

## Key Insights

- Use official `mongodb` driver in `apps/api`; avoid Mongoose.
- `contentHash` is the unique importer dedupe key agreed in the brainstorm.
- Dry-run connects and checks existing hashes, but performs zero writes or index creation. Apply mode is explicit.

## Requirements

- Functional: connect using `MONGODB_URI` and optional `MONGODB_DB_NAME`.
- Functional: collection defaults to `writing_questions`.
- Functional: create unique index on `contentHash`.
- Functional: create non-unique index on `{ task: 1, status: 1 }`; optional `sourceUrl` index if useful.
- Functional: upsert with `$set` for source-derived fields and `$setOnInsert` for creation metadata.
- Functional: dry-run queries existing `contentHash` values to report would-insert/would-update counts.
- Non-functional: fail non-zero on auth/network/index/write errors.

## Architecture

```text
normalized rows
  -> build-writing-question-document.ts
  -> writing-question-repository.ts
      -> ensure-writing-question-indexes.ts
      -> bulkWrite updateOne upserts
  -> import result counts
```

## Related Code Files

| Action | File | Notes |
| --- | --- | --- |
| Modify | `apps/api/package.json` | Add `mongodb` dependency if not added in Phase 1. |
| Create | `apps/api/src/writing-question-importer/create-mongodb-client.ts` | Client factory and redacted connection errors. |
| Create | `apps/api/src/writing-question-importer/ensure-writing-question-indexes.ts` | Index creation. |
| Create | `apps/api/src/writing-question-importer/build-writing-question-document.ts` | Canonical DB document mapping. |
| Create | `apps/api/src/writing-question-importer/writing-question-repository.ts` | Collection access and bulk upsert. |
| Create | `apps/api/src/writing-question-importer/run-writing-question-import.ts` | Orchestrates dry-run/apply. |
| Modify | `apps/api/src/writing-question-importer/import-writing-questions-cli.ts` | Call runner. |

## File Inventory

| File | Action | Rough Size | Test Impact |
| --- | --- | ---: | --- |
| `create-mongodb-client.ts` | Create | <100 LOC | Config/client smoke or mocked unit. |
| `ensure-writing-question-indexes.ts` | Create | <100 LOC | Index name/spec test. |
| `build-writing-question-document.ts` | Create | <140 LOC | Draft/status mapping test. |
| `writing-question-repository.ts` | Create | <180 LOC | Repository unit/integration. |
| `run-writing-question-import.ts` | Create | <180 LOC | Dry-run/apply orchestration. |
| `apps/api/package.json` | Modify | tiny | Install/typecheck. |

## Interface Checklist

- [x] `createMongoDbClient(config)` uses official driver and timeout/appName options.
- [x] `ensureWritingQuestionIndexes(collection)` is idempotent.
- [x] `buildWritingQuestionDocument(record)` always sets `status: "draft"`.
- [x] `upsertWritingQuestions(records)` uses `bulkWrite` with `ordered: false`.
- [x] `runWritingQuestionImport(options)` returns counts for read/valid/invalid/inserted/updated/skipped.

## Dependency Map

- Depends on Phase 1 config and Phase 2 normalized records.
- Blocks Phase 4 integration verification.
- Blocks Phase 5 accurate operations docs.

## Implementation Steps

1. Add `mongodb` to `@ielts-writing-ai-grader/api`.
2. Implement MongoDB client factory with redacted error handling.
3. Implement document builder with fields: `task`, `type`, `title`, `prompt`, `sourceName`, `sourceUrl`, `imageUrl`, `difficulty`, `tags`, `sampleAnswer`, `status`, `contentHash`, `rawPayload`, `importedAt`, `createdAt`, `updatedAt`.
4. Implement index creation for `contentHash` unique and `{ task: 1, status: 1 }`.
5. Implement repository bulk upsert filtered by `contentHash`.
6. Ensure dry-run mode parses, connects, checks existing hashes, and computes counts without creating indexes or writing.
7. Ensure apply mode connects, creates indexes, writes, and closes the client in `finally`.

## Success Criteria

- [x] `--dry-run` connects, computes existing-match counts, performs zero writes, and creates zero indexes.
- [x] `--apply` writes only `draft` documents to `writing_questions`.
- [x] Rerun of same file does not create duplicate documents.
- [x] Unique `contentHash` index exists.
- [x] `{ task: 1, status: 1 }` index exists.
- [x] Auth/network failures exit non-zero with redacted logs.

## Test Scenario Matrix

| Priority | Scenario | Expected |
| --- | --- | --- |
| Critical | Dry-run valid file | Counts only, Mongo read allowed, no writes/index creation. |
| Critical | Apply valid file | Draft docs upserted. |
| Critical | Apply same file twice | Second run reports skipped/updated, no duplicate. |
| High | Missing Atlas permission | Non-zero, no content leaked. |
| High | Existing doc with same hash | Upsert updates source-derived fields, keeps created metadata. |
| Medium | Custom DB name | Uses configured DB. |

## Todo List

- [x] Add MongoDB driver.
- [x] Add client factory.
- [x] Add document mapper.
- [x] Add indexes.
- [x] Add repository bulk upsert.
- [x] Wire apply runner.
- [x] Run typecheck.

## Risk Assessment

- Risk: wrong DB or collection. Mitigation: centralize config, default collection constant, print redacted target summary.
- Risk: index creation in production by mistake. Mitigation: explicit `--apply`; docs require dev/import DB first.
- Risk: source content becomes public later. Mitigation: status forced to draft and no API integration.

## Security Considerations

- Use least-privilege Atlas user scoped to target database.
- Do not log URI, prompts, sample answers, or raw payload.
- Preserve `sourceUrl` for provenance; preserve `rawPayload` for audit, not public output.

## Next Steps

- Phase 4 adds fixture-driven verification and gated integration tests.
