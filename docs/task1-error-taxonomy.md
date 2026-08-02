# Task 1 Error Taxonomy Reference

Source of truth for Task 1 grading error types: `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts`.

This taxonomy drives:

1. Prompt generation (allowed error types + default severity)
2. Server-side criterion derivation from `errorType`
3. Severity ranking for dedupe / UI sort
4. Eval metrics that depend on stable `errorType` codes

Do **not** hardcode a second copy of these mappings in prompts or UI.

## Severity levels

| Severity | Meaning | UI badge |
|----------|---------|----------|
| `critical` | Blocks Task Achievement / major communication failure | `C` (red) |
| `major` | Clear band-descriptor impact | `M` (orange) |
| `minor` | Noticeable but secondary | `m` (yellow) |
| `low` | Polish / edge / `OTHER` escape hatch | hidden |

Legacy stored results without `severity` / `errorType` still parse. UI treats missing severity as low and omits the badge.

## Band-adaptive coverage (server)

| Overall band | Errors kept after post-process |
|--------------|--------------------------------|
| ≤ 6.0 | `critical` + `major` only |
| ≥ 6.5 | all four levels |

Filtering runs on the server after `overallBand` is computed. It is not left to the model.

## Error types

| Code | Criterion | Default severity | Vietnamese label | Descriptor anchor (summary) |
|------|-----------|------------------|------------------|-----------------------------|
| `SVA` | grammaticalRange | critical | Lỗi chủ-động từ | Band 6 grammar accuracy |
| `TENSE` | grammaticalRange | major | Lỗi thì động từ | Band 7 grammar control |
| `ARTICLE` | grammaticalRange | major | Lỗi mạo từ | Band 6 grammar accuracy |
| `PREPOSITION` | grammaticalRange | minor | Lỗi giới từ | Band 7 grammar control |
| `WORD_ORDER` | grammaticalRange | major | Lỗi trật tự từ | Band 6 grammar accuracy |
| `COMPARISON_STRUCTURE` | grammaticalRange | major | Lỗi cấu trúc so sánh | Band 6 grammar accuracy (comparative/superlative & preference structures: "prefer/rather X to Y", "X times as many", "compared with") |
| `SPELLING` | lexicalResource | minor | Lỗi chính tả | Band 7 word formation |
| `WORD_FORM` | lexicalResource | minor | Lỗi hình thức từ | Band 6 word formation |
| `WORD_CHOICE` | lexicalResource | major | Lỗi lựa chọn từ | Band 6 less-common vocabulary |
| `COLLOCATION` | lexicalResource | minor | Lỗi cụm từ | Band 8 collocation accuracy |
| `COHESIVE_DEVICE` | coherenceCohesion | minor | Lỗi phương tiện liên kết | Band 6 cohesive devices |
| `REFERENCING` | coherenceCohesion | minor | Lỗi thay thế từ | Band 6 referencing |
| `PARAGRAPHING` | coherenceCohesion | major | Lỗi phân đoạn | Band 6 progression / paragraphing |
| `MISSING_OVERVIEW` | taskResponse | critical | Thiếu tổng quan | Band 6 overview |
| `NO_KEY_FEATURE` | taskResponse | critical | Thiếu tính năng chính | Band 6 key features |
| `DATA_INACCURACY` | taskResponse | major | Dữ liệu không chính xác | Band 6 data accuracy |
| `OTHER` | grammaticalRange | low | Lỗi khác | Escape hatch for unmapped issues |

## Enforcement (fresh AI output only)

For Task 1 responses only, after taxonomy defaults are applied:

1. Missing `severity` is filled from `errorType` → `defaultSeverity` when the code is known.
2. `validateGeneratedGradingResponse` then requires:
   - `critical` / `major` examples have non-empty `explanation` (Vietnamese guidance)
   - `correction` differs from `text` after normalization

`instructorGuidance` remains optional in the schema (prompt still asks for it for every error via ERROR_QUALITY_RULES) but is not the hard gate.

This runs on **generated** AI output, not on the stored `gradingResponseSchema` used to re-read historical `grading_results`.

## Related files

- Taxonomy: `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts`
- Dedupe / band filter / criterion derive: `apps/api/src/grading/grading-error-normalization.ts`
- Enforcement: `packages/contracts/src/grading-generated-response-enforcement.ts`
- UI sort + badge: `apps/web/src/app/components/grading-error-severity.ts`
- Env hook: `OPENAI_MODEL_TASK1` in `apps/api/.env.example`
