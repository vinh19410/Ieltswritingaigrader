---
phase: 2
title: "Implement local import CLI pipeline"
status: completed
priority: P1
effort: "3h"
dependencies: [1]
---

# Phase 2: Implement local import CLI pipeline

## Context Links

- [Plan overview](./plan.md)
- [Static writing question shape](../../apps/web/src/app/components/writing-questions.ts)
- [Shared Zod pattern](../../packages/contracts/src/grading-contracts.ts)
- [Brainstorm report](../reports/260525-1404-mongodb-atlas-youpass-writing-importer-brainstorm.md)

## Overview

Parse only local JSON/manual capture files, validate them with Zod, normalize records, compute deterministic `contentHash`, and produce an aggregate dry-run report. No database writes in this phase.

## Key Insights

- Keep schemas API-local for now; shared contracts are premature until the app consumes question-bank data.
- Store `rawPayload` to survive source-shape drift.
- Hash must use normalized question identity, not file path, import time, sample answer, raw payload, or status.

## Requirements

- Functional: accept a top-level array or `{ records: [...] }` input.
- Functional: support fields from brainstorm: `task`, `type`, `title`, `prompt`, `sourceUrl`, `imageUrl`, `difficulty`, `tags`, `sampleAnswer`, raw payload.
- Functional: normalize task to `"task1" | "task2"` and force future document status to `"draft"`.
- Functional: report read/valid/invalid/duplicate-in-file counts.
- Non-functional: logs sanitized summary metadata, aggregate counts, and validation issue paths only; do not print content bodies.

## Architecture

```text
local JSON file
  -> parse-writing-question-import-file.ts
  -> writing-question-import-schema.ts
  -> normalize-writing-question-record.ts
  -> create-writing-question-content-hash.ts
  -> dry-run summary
```

## Related Code Files

| Action | File | Notes |
| --- | --- | --- |
| Create | `apps/api/src/writing-question-importer/writing-question-import-schema.ts` | Zod input and normalized record schemas. |
| Create | `apps/api/src/writing-question-importer/parse-writing-question-import-file.ts` | Local JSON read/parse only. |
| Create | `apps/api/src/writing-question-importer/normalize-writing-question-record.ts` | Trim/canonicalize fields. |
| Create | `apps/api/src/writing-question-importer/create-writing-question-content-hash.ts` | Stable SHA-256 content hash. |
| Modify | `apps/api/src/writing-question-importer/import-writing-questions-cli.ts` | Wire parse + dry-run summary. |

## File Inventory

| File | Action | Rough Size | Test Impact |
| --- | --- | ---: | --- |
| `writing-question-import-schema.ts` | Create | <180 LOC | Schema valid/invalid tests. |
| `parse-writing-question-import-file.ts` | Create | <120 LOC | JSON parse tests. |
| `normalize-writing-question-record.ts` | Create | <150 LOC | Normalization tests. |
| `create-writing-question-content-hash.ts` | Create | <80 LOC | Hash stability tests. |
| `import-writing-questions-cli.ts` | Modify | <160 LOC | Dry-run summary test. |

## Interface Checklist

- [x] `parseWritingQuestionImportFile(path)` returns raw records plus validation issues.
- [x] `normalizeWritingQuestionRecord(raw, sourceName)` returns canonical importer record.
- [x] `createWritingQuestionContentHash(record)` is deterministic across whitespace-only changes and ignores sample-answer changes.
- [x] Dry-run report contains counts only.

## Dependency Map

- Depends on Phase 1 CLI/config.
- Blocks Phase 3 document builder and repository upsert.
- Feeds Phase 4 fixtures and tests.

## Implementation Steps

1. Define Zod schemas for supported local export shapes.
2. Implement file read with `fs/promises.readFile` and `JSON.parse`.
3. Normalize task/type/title/prompt/source fields with trimming and line-ending normalization.
4. Preserve the original row as `rawPayload`.
5. Compute `contentHash` from normalized task, type, title, prompt, source URL, and image URL when present.
6. Detect duplicate hashes inside the same import file before any database work.
7. Update CLI to print dry-run summary and sampled validation paths only, not content values.

## Success Criteria

- [x] Valid Task 1 and Task 2 records normalize successfully.
- [x] Malformed JSON exits non-zero.
- [x] Missing required fields produce validation errors.
- [x] Same normalized content produces same hash.
- [x] No prompt/sample-answer/raw payload text appears in logs.
- [x] API typecheck passes.

## Test Scenario Matrix

| Priority | Scenario | Expected |
| --- | --- | --- |
| Critical | Valid Task 1 row | Normalized row has `task: "task1"` and hash. |
| Critical | Valid Task 2 row | Normalized row has `task: "task2"` and hash. |
| Critical | Malformed JSON | Non-zero parse error, no write attempt. |
| High | Duplicate row in file | Duplicate count increments. |
| High | Whitespace-only prompt change | Same normalized hash. |
| High | Sample answer edit | Same question hash; repository updates the stored sample answer in apply mode. |
| Medium | Unsupported optional fields | Preserved in `rawPayload`, ignored by canonical doc. |

## Todo List

- [x] Add Zod schemas.
- [x] Add parser.
- [x] Add normalizer.
- [x] Add hash function.
- [x] Wire dry-run summary.
- [x] Run focused tests/typecheck.

## Risk Assessment

- Risk: schema too strict for manual captures. Mitigation: allow raw payload, validate only required canonical fields.
- Risk: hash instability causes duplicate docs. Mitigation: test normalization and exclude internal sample-answer/raw-payload fields from hash inputs.
- Risk: accidental copyright leakage in terminal. Mitigation: sanitized summary output without content bodies.

## Security Considerations

- Treat input as untrusted user content.
- Do not execute HTML/JS from source payloads.
- Sample answers remain draft/internal and are not logged.

## Next Steps

- Phase 3 maps normalized rows into MongoDB documents and upserts them.
