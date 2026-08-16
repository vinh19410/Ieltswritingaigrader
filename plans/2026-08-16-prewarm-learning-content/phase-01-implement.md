# Phase 1 — Implementation detail

Context links:
- `apps/api/src/writing-questions/writing-guide.service.ts` (`prewarmGuides` batching pattern, version gate)
- `apps/api/src/writing-questions/collocation.service.ts` (serve-stale path is why `prewarmQuestion` must re-read the doc)
- `apps/api/src/writing-questions/sample-essay-framework.service.ts` (`prewarmQuestion`, `hasCurrentEntry` private)
- `apps/api/src/commands/prewarm-writing-guide.command.ts` (CLI option pattern)
- `apps/api/src/ielts-writing-framework/sample-source-identity.ts` (essay cache hashes guide + collocation)

## Steps

1. `CollocationService.prewarmQuestion(questionId): Promise<'cached' | 'generated'>`
   - Throws `Invalid question id` / `Question not found` (orchestrator catches → `failed`).
   - Cached when `version === COLLOCATION_PROMPT_VERSION` AND groups parse.
   - Calls the in-flight-deduped `generateAndPersistSuggestions`; then re-reads the doc: version not current ⇒ throw `Collocation regeneration failed; stale cache still served` (serve-stale must count as prewarm failure, reason preserved).
2. `SampleEssayFrameworkService.isEntryCurrent(question, version): boolean` — public wrap of `hasCurrentEntry` (hash + parse check) for dry-run inventory; no behavior change.
3. `learning-content-prewarm-report.ts`: record/summary types, `buildMarkdownReport` (per-kind totals table + failed/error listings), `writePrewarmReports` (mkdir -p, timestamped `.json` + `.md`), `resolveDefaultReportDir` (walk up to `pnpm-workspace.yaml` → `plans/reports`).
4. `learning-content-prewarm.service.ts` (`LearningContentPrewarmService`):
   - `assertLocalOnlyRun()` throws when `NODE_ENV=production`.
   - Enumerate `{status:'published'}` (+ optional task filter) once, full docs (essay hash needs guide/collocation fields).
   - Dry-run: per-kind inventory `cached`/`wouldGenerate` (guide/collocation by version, essay via `isEntryCurrent`).
   - Apply: 3 sequential phases (guide → collocations → essay). Guide phase checks `writingGuide.version === GUIDE_SCHEMA_VERSION` from the enumerated doc (skip AI) else `getOrGenerateGuide`; collocation phase `collocationService.prewarmQuestion`; essay phase `frameworkService.prewarmQuestion(id, essayVersion)` with `essayVersion = IELTS_WRITING_FRAMEWORK_VERSION` default.
   - Error classification: `ValidatedWritingGenerationError`/domain `Error` ⇒ `failed` (message); `OpenAI.APIError` ⇒ `error` (provider).
   - Batching per phase: p-limit `batchSize`, `batchDelayMs` sleep between batches, stderr progress lines (stdout stays clean for final JSON).
   - Records carry `durationMs`.
5. Command `prewarm-learning-content` (options `--apply`, `--task`, `--batch-size`, `--batch-delay-ms`, `--essay-version`, `--report-dir`): prints summary JSON (without records) + report paths to stdout, writes report files in apply mode, sets `process.exitCode = 1` when failed/error > 0. Docblock: run only ONE prewarm at a time; local-only.
6. Register command in `commands.module.ts`; add `prewarm:learning-content` script to `apps/api/package.json`.
7. README: short "Learning content prewarm (local)" subsection.

## Tests

See `apps/api/src/writing-questions/learning-content-prewarm.service.test.ts` + additions to `collocation.service.test.ts`, listed in plan.md acceptance #6. Validation commands:

```bash
pnpm --filter @writebuddy/api typecheck
pnpm --filter @writebuddy/api test
```

## Rollback

Single additive commit; revert restores prior behavior. No migration, no data write beyond the existing versioned cache fields the feature prewarms.
