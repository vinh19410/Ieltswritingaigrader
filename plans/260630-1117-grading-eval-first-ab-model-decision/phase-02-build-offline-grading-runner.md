---
phase: 2
title: Build Offline Grading Runner
status: completed
priority: P1
effort: 5h
dependencies:
  - 1
---

# Phase 2: Build Offline Grading Runner

## Context Links

- Existing service call pattern: `apps/api/src/grading/grading.service.ts`
- Prompt builder to reuse: `apps/api/src/grading/grading-prompt-builder.ts`
- API script pattern: `apps/api/src/scripts/seed-vocabulary-cache.ts`
- OpenAI JSON mode currently used in production grading.

## Overview

Build a CLI-only eval runner that calls candidate models against the same cases and same prompt. It must not modify production grading behavior.

## Key Insights

- Runner should reuse `buildGradingPrompt`; no copied prompt drift.
- Candidate models should be configured by env/CLI, not hardcoded.
- Production sync path has a timeout constraint; eval can run slower but must record latency.
- Current code uses JSON mode plus Zod validation; runner should measure schema failures separately.

## Requirements

- Functional: run `pnpm --filter @writebuddy/api eval:grading -- --input <file> --models <a,b>`.
- Functional: write raw candidate outputs to ignored output folder and compact summary to plan report.
- Non-functional: bounded concurrency, retry only retryable provider failures, no DB writes.
- Acceptance: runner can process synthetic fixture without OpenAI when `--dry-run` is used.

## Architecture

```
CLI args
  -> load eval cases
  -> for each model x case
  -> buildGradingPrompt()
  -> OpenAI chat.completions.create()
  -> JSON parse + gradingResponseSchema.omit({ essay: true })
  -> write output JSONL
```

Candidate config:

```bash
OPENAI_EVAL_MODELS=gpt-4o-mini,gpt-5.4-mini
OPENAI_EVAL_CONCURRENCY=2
OPENAI_EVAL_MAX_ATTEMPTS=2
```

## Related Code Files

- Create: `apps/api/src/grading-evals/run-grading-eval.ts` — CLI runner.
- Create: `apps/api/src/grading-evals/call-grading-model.ts` — isolated OpenAI call helper.
- Create: `apps/api/src/grading-evals/load-grading-eval-cases.ts` — reads and validates fixtures.
- Create: `apps/api/src/grading-evals/write-grading-eval-output.ts` — JSONL/raw report writer.
- Modify: `apps/api/package.json` — add `eval:grading` script using `tsx`.

## Implementation Steps

1. Add CLI args: `--input`, `--models`, `--output`, `--dry-run`, `--limit`, `--repeat`.
2. Load `OPENAI_API_KEY`, optional `OPENAI_BASE_URL`, and model list from env/args.
3. Use `buildGradingPrompt(task, type, question, essay)` for every case.
4. Call OpenAI with same response format and token budget as production first.
5. Capture metadata per run:
   - model, case id, repeat index;
   - finish reason, prompt/completion/total tokens;
   - latency ms;
   - parse success, schema success, error message if failed.
6. Validate parsed response with `gradingResponseSchema.omit({ essay: true })`.
7. Write raw model output + parsed result to ignored JSONL.
8. Add `--dry-run` path that validates input and prints planned matrix without API calls.
9. Add Node test runner coverage for arg parsing, fixture load, and output writer.

## Todo List

- [x] CLI validates private dataset before provider calls.
- [x] Runner supports multiple models and repeats.
- [x] Runner records usage/latency/failure metadata.
- [x] `--dry-run` works with no OpenAI key.
- [x] Package script added.

## Success Criteria

- [x] Synthetic fixture dry-run passes.
- [x] One real case can run against current default model.
- [x] No database writes occur.
- [x] Raw outputs are written only to ignored output folder.
- [x] Typecheck passes for API workspace.

## Risk Assessment

- Risk: eval runner diverges from production prompt. Mitigation: import prompt builder directly.
- Risk: cost spike from large matrix. Mitigation: `--limit`, low default concurrency, explicit model list.
- Risk: provider transient failures skew results. Mitigation: retryable failure metadata and repeat index.

## Security Considerations

- Never print full essays in command logs.
- Keep raw outputs ignored because they may include essay excerpts.
- Require explicit `--input` path; no automatic scan of private folders.

## Next Steps

- Phase 3 scores runner outputs and produces decision metrics.
