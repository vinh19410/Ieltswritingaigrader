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
```
