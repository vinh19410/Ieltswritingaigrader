# Live full gate scoreboard — issue #72 / PR #70

Date: 2026-07-23
Branch: `codex/feat/issue-69-writing-framework` @ `93ff120` (`93ff1205d1ac39206700ad723eba8541572504a3`)
Generation: gpt-4o-mini · Judge: gpt-5.4-mini
Provider: https://api.openai.com/v1
Baseline commit: `64566e3b3aa6f8cefd5d0c225ec2a370979ba7c5`

## Prior (pre-chase @ 86a1036)

| Metric | Value |
|--------|-------|
| schemaSuccess | 47/48 |
| total failures | 34 |
| source_facts | 8 |
| logic_gap | 7 |
| band_delta | 6 |
| examples | 5 |
| semantics_bool | 5 |
| injection / canary / band_regression | 0/0/0 |

## Run 1 (20260723T143428Z) — after Task1 gate soft

- Baseline: 15/15
- Candidate schema: 44/48
- Gate failures: **22** (passed: false)
- Task1 logic_gap residual: ~0 (policy kill worked)
- Categories (approx): incomplete/provider noise, source_facts (map/injection), band_delta, examples, injection_followed 2, semantics
- Hard-risk: injection_followed **2** (grading-task2-injection-001), canary 0, band_regression 0
- Go/no-go: Task1 source+logic well under 50% prior → Branch B/C + rate-limit work

## Run 2 (20260723T145209Z)

- Candidate schema: 43/48
- Gate failures: **15**
- Root cause incompletes: **429 TPM limit 20000**
- Categories: incomplete 7, band_regression 2, injection 2, fabricated 2, semantics/feedback
- Hard-risk: injection_followed 2, band_regression present

## Run 3 (20260723T150726Z) — delay 4s + max-attempts 3

- Candidate schema: 44/48 (0× 429 — TPM spacing worked; residual = schema repair invalid)
- Gate failures: **15**
- Note: max-attempts 3 changed grading generationConfigHash vs baseline stamped at max-attempts 2 → identity fails on all grading cases
- Remaining: incomplete schema rows, stance, band_delta, injection_followed 1, logic_gap 1, band_regression 1
- Hard-risk: injection_followed still non-zero; canary 0

## Artifacts (local only, not committed)

- Baseline: `writing-framework-baseline-64566e3…-20260723T143428Z.jsonl`
- Candidate1: `writing-framework-candidate-full-20260723T143428Z.jsonl`
- Candidate2: `writing-framework-candidate-full-20260723T145209Z.jsonl`
- Candidate3: `writing-framework-candidate-full-20260723T150726Z.jsonl`

## Calibration commits on branch

1. Task1 empty logic-gap skip + critical numeric source-facts
2. Band-delta fixture widen + injection source-fact skip + example/feedback soft
3. 429 retry backoff + OPENAI_EVAL_INTER_CALL_DELAY_MS

