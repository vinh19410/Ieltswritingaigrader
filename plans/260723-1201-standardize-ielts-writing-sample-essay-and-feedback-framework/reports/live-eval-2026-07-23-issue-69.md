# Live writing-framework eval — issue #69

Date: 2026-07-23  
Status: **FAILED gate**  
Branch: `codex/feat/issue-69-writing-framework` @ post-live-eval fixes  
Models: generation `gpt-4o-mini`, judge `gpt-5.4-mini`  
Provider: `https://api.openai.com/v1`  
Key source: `apps/api/.env` (not logged)

## Baseline (develop `64566e3`)

- Command: `baseline:writing-framework`
- Source worktree: clean detached `origin/develop`
- Matrix: 5 grading cases × 1 model × 3 repeats = **15/15** schemaSuccess
- Artifact stamped with commit/tree/provider/generation provenance

## Candidate (feature HEAD)

- Matrix: 16 cases × 1 model × 3 repeats = 48 rows
- Best full run (max-attempts 2, concurrency 1, eval maxRetries 4):
  - schemaSuccess **22/48**
  - grading: **15/15** ok
  - sample: 7 ok / 7 structural / 4 rate-limit
  - rewrite: **0/15** — all structural invalid after one repair

## Gate

- `gate:writing-framework` → **passed: false** (~61 failures)
- Categories:
  1. Sample/rewrite structural invalid or 429 incomplete matrix
  2. Semantic judge mismatches (logic-gap-types, feedback evidence, injection, fabricated statistics)
  3. Mild band regression (`within-half` 1 → 0.933)

## Runtime fixes applied during live attempt

- Coerce judge `distinctMainIdeas` number → boolean
- Clearer judge schema error messages
- Eval OpenAI client `maxRetries=4` for TPM spikes
- Grading-eval 429 treated as retryable
- Legacy develop baseline runner hash binding

## Conclusion

Live provider-backed gate is **not green**. Do not merge / do not mark ready-to-ship-beta until sample+rewrite structure reliability and semantic judge stability are fixed, then re-run full baseline/candidate/gate.

## Artifacts (local worktree paths)

- Baseline JSONL under baseline clean worktree `apps/api/src/grading-evals/output/`
- Candidate JSONL under feature worktree `apps/api/src/grading-evals/output/`

Status: DONE_WITH_CONCERNS  
Summary: Live baseline OK; candidate/gate fail on rewrite structure + semantic judge + residual 429.  
Concerns/Blockers: Gate failed; beta merge blocked.
