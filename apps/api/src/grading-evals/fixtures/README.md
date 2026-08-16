# Grading Eval Fixtures

Use this folder for safe smoke fixtures only. Put real learner essays in `fixtures/private/`, which is ignored by git.

## Minimum Private Dataset

- 20 cases minimum, 30 preferred.
- Task 1: at least 8 cases.
- Task 2: at least 12 cases.
- Band coverage: 4.5 to 8.0 if available.
- Every case needs overall band plus all four criterion bands.

## Redaction Checklist

- Remove names, emails, phone numbers, social handles, school IDs, and locations that identify a learner.
- Replace personal stories with neutral equivalents when possible.
- Preserve IELTS-relevant language errors.
- Keep teacher notes private unless they are sanitized and intended for internal review.
- Do not commit raw learner essays, API keys, or raw model outputs.

## Commands

```bash
pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/sample-cases.json --dry-run
pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini,gpt-5.4-mini --repeat 2
pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/private/cases.json --runs src/grading-evals/output/<run>.jsonl --report-dir ../../plans/260630-1117-grading-eval-first-ab-model-decision/reports
pnpm --filter @writebuddy/api eval:writing-framework -- --input src/grading-evals/fixtures/writing-framework-cases.json --models gpt-4o-mini --judge-model gpt-5.4-mini --repeat 3 --dry-run
```

`writing-framework-cases.json` uses checked-in, internally generated PNG visuals under `visuals/`. The loader rejects path traversal, files over 5 MiB, and non-PNG bytes before hydrating them as multimodal data URLs. Keep exact visual facts out of the matching question text so Task 1 success proves visual consumption.

## Grading fixture shape split (baseline vs mirror)

The same grading case lives in two files with different shapes, by design:

- `writing-framework-grading-baseline-cases.json` (run input): `{id, task, type, question, essay, target}` plus optional `expectedIssueTags`/`teacherNotes`. NEVER add `expectations` here — a case with `expectations` makes the runner demand `--baseline-runs`/`--judge-model`/`--provider-base-url` (run-grading-eval.ts arg validation) and `stamp-writing-framework-baseline.ts` spawns the runner without those flags, so a re-stamp would break.
- `writing-framework-cases.json` (gate input, grading subset): the same case plus `surface: "grading"`, `expectations`, and the provenance triple (`provenance: "synthetic"`, `piiReviewed: true`, `sourceLicense`). Without `expectations` the gate silently drops the case from metrics.

The two files are coupled by the six core fields the case-set hash covers (`essay`, `id`, `question`, `target`, `task`, `type` — see `createFrameworkGradingCaseSetHash`), not by byte-identity; `writing-framework-fixtures-sync.test.ts` guards the pairing.

## Authoring planted-flaw grading cases

- Gold `target` bands must be reasoned from the official May 2023 band descriptors (ielts.org PDF) and from the cap table in the grading prompt; record the one-or-two-sentence rationale in `teacherNotes`. Quote the descriptor sentence that justifies the cap.
- `expectedIssueTags` must contain ONLY taxonomy codes (Task 1 taxonomy + Task 2 TR codes). Legacy kebab-case tags on `sample-cases.json` are excluded from the detection metric and reported explicitly by `score:grading-eval`.
- Include false-positive guards: cases with empty `expectedIssueTags` and gold band 7+ where no critical/major taskResponse error may be fabricated, plus one under-cap guard (a lone `OVERGENERALIZATION` that must not cap below gold TR 7).
- Match the essay language to the claimed band: a gold TR 5 essay must not carry band-7 prose, or MAE becomes noise.

Framework grading regression needs `baseline:writing-framework` to execute the exact beta-target runner with `writing-framework-grading-baseline-cases.json` into a fresh output. The command rejects a dirty/wrong-commit source worktree or existing output, re-checks identity after the provider run, and only stamps when runner-written `providerConfigHash`/`generationConfigHash` match the CLI provider and generation limits. Obtain `--expected-commit` independently from the release target, not from the baseline worktree itself. Pass the same explicit `--provider-base-url` to baseline and candidate so a source-worktree `.env` cannot silently redirect only one side. The candidate also requires the same generation config plus `--judge-model` distinct from every generation model, and receives the stamped JSONL through `--baseline-runs`; the SHA-256 artifact identity plus live candidate commit/tree are persisted into every candidate row. The gate requires `--baseline-commit <target-sha>`, runner/source hash agreement, and rejects self-baseline when candidate commit or tree equals the baseline.
