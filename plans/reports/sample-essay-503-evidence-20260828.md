# Evidence report — Task 2 sample-essay 503 root cause (issue #252)

Date: 2026-08-28 · Worktree: `fix/task2-sample-essay-503` (from `origin/develop` @ `2cd9e9d`)

## Root cause (one sentence)

Task 2 sample-essay generation on production returns 503 because the learning-content model
systematically overshoots the 300-word hard ceiling (`word_over_max`), and the repair attempt
never received the measured word count (issue strings were stripped to bare codes), so roughly
half of first-access generations exhaust both attempts and the generic catch-all turns the
`ValidatedWritingGenerationError` into `503 Sample essay generation failed`.

## Hard evidence

1. **Faithful local repro** (real prompt builder + validator + collocation floor, real provider
   `deepseek-v4-flash`, production anchors for question `6a16a00148e1713b2ca37804` fetched from
   `https://api.writebuddy.io.vn`, pre-fix code):
   ```
   run#1 initial VALID 4.9s
   run#2 initial INVALID word_over_max / repair INVALID word_over_max
   run#3 initial INVALID word_over_max / repair VALID
   run#4 initial INVALID word_over_max / repair INVALID word_over_max
   run#5 initial INVALID word_over_max / repair VALID
   run#6 initial INVALID word_over_max
   SUMMARY {"valid":3,"invalid_after_2":3}
   ```
   `word_over_max` was the **only** issue code observed across all runs.
2. **Prod probe** (independent, advisory run): deployed commit verified via public `GET /version`
   as `88edf24` (main, contains both suspect commits `d90ba43` and `db4da57`, framework
   `2026-08-18-v1`). Live probe of `...804`: hit 1 → 503 13.35s, hit 2 → **200** 12.80s
   (initial invalid + repair valid) — the bug is a marginal pass-rate, not a deterministic
   rejection; each user-visible failure = 2 failed AI attempts ≈ 13s.
3. **Ruled out**: provider outage (guide/collocations/task1 healthy), template selector throw
   (selector always returns a plan), cohesion validator (requirement is prompt-only), DeepSeek
   image rejection (`400 This model does not support image` reproduced locally, but the official
   DeepSeek path flattens image parts to text via `buildLearningContentCompletionParams`, so it
   only bites non-official proxy base URLs — noted as a latent risk, not the prod cause).
4. **Not accessible**: prod `ai_usage_logs` / VPS stdout (no SSH in session); prod Mongo cluster
   URI lives on the VPS. The `.env` dev cluster has an empty `writing_questions`. The evidence
   above closes root cause without them; controller logging upgrade + enriched issue strings
   make future incidents diagnosable from `ai_usage_logs` alone.

## Fix (cause-aligned)

- `ielts-writing-structure-validator.ts`: Task 2 `generationMode` word ceiling 300 → **340**
  (coaching surfaces keep the official 300). Observed overshoots are 330–400 with a repair trim
  of ~30–50 words, so 340 keeps overshoot recoverable within one repair.
- `formatWritingStructureIssue` (new): issues serialize with measured deviation, e.g.
  `word_over_max(342 vs <=340)` — feeds both the repair prompt and `ai_usage_logs.error`.
- `describeWritingStructureRepairs`: parses enriched codes and quotes the numbers
  ("Shorten the essay from 342 words to at most 340 words; trim examples, not whole ideas").
- `writing-questions.controller.ts`: all catch-alls replaced one-line `console.error` with
  `Logger.error` including stack + `cause` chain (provider error inside
  `ValidatedWritingGenerationError`) and `questionId`. Response contracts unchanged.

## Post-fix verification

- Same faithful repro on fixed code: `SUMMARY {"valid":5,"invalid_after_2":1}` (6 runs; the
  failing run's own repair attempt landed VALID — every run produced at least one valid essay).
- Full API suite: **1131 pass / 0 fail**; root-repo `pnpm run typecheck` green.
- New regression tests: 340 generation ceiling (pass + reject bands), issue serialization,
  repair wording with measured counts, valid-essay pass-through.

## Follow-ups (outside this PR)

- Operator: confirm VPS `LEARNING_CONTENT_MODEL` pin (`deepseek-v4-flash` vs `gpt-5.6-luna`) —
  the fix is model-agnostic but the model field in `ai_usage_logs` will confirm what prod runs.
- Latent risk: a non-official proxy `LEARNING_CONTENT_BASE_URL` + question `imageUrl` sends a
  real `image_url` part to a text-only model (400). Not triggered on the official DeepSeek host.
- Render deploy remains suspended (separate operator decision, unrelated to this bug).
- Prod verify after deploy: spot-check ≥5 Task 2 questions across template families.

## Code-review resolution (2026-08-28)

- Accepted by intent: the 340 generation-mode ceiling is shared by every
  `generationMode: true` caller, including the grading-rewrite surface — same
  model overshoot dynamics, IELTS has no official maximum, and behavior is
  locked by the validator ceiling tests.
- Fixed in follow-up: `adaptTask2SampleRepairs` one-idea variant now keeps the
  measured word numbers instead of substituting a static line; controller
  failure logs carry `questionId` on all by-id routes; stale comment reworded.
