---
phase: 3
title: "Verification, observability check, manual repro"
status: pending
priority: P2
effort: "1h"
dependencies: [1, 2]
---

# Phase 3: Verification, observability check, manual repro

## Overview

Prove the fix on a real grading run against the dev API/DB and confirm the sanitizer log actually appears when a leak happens. No production data is touched — dev MongoDB only (see README "Dev Database" section).

## Requirements

- Functional
  - Reproduce a language-leak locally by pre-filling the parser's response text with a fixture that includes a Hebrew word in an otherwise Vietnamese `upgradeHint`, running the parser directly in a scratch script or existing test harness, and observing rejection then strip on final attempt.
  - Submit one end-to-end grading request via `pnpm run dev` and confirm no regressions in normal (clean) output — bands, strengths, weaknesses, and Vietnamese diacritics render intact in the web UI.
- Non-functional
  - Never point local dev at production Mongo (README explicitly warns; use local Docker Mongo or dev Atlas).
  - Do not commit `.env` or any credential.

## Architecture

Verification runs entirely against local dev. No new code committed for this phase beyond the test additions from Phase 1 & 2. This phase is a checkoff, not a code phase.

## Related Code Files

- No new files. Verification uses:
  - `apps/api/src/grading/grading-output-script-sanitizer.test.ts` (Phase 1)
  - `apps/api/src/grading/grading-response-validation.test.ts` (Phase 2)
  - `apps/api/src/grading/grading.service.spec.ts` (Phase 2)
  - `docker compose up mongodb -d` for local Mongo
  - `pnpm run dev` for the full stack

## Implementation Steps

1. Start dev stack: `docker compose up mongodb -d` then `pnpm run dev`.
2. Run the full grading suite: `pnpm --filter @writebuddy/api test`.
3. Run the whole workspace typecheck: `pnpm run typecheck`.
4. Manually submit a normal essay via `http://localhost:9000` and confirm the grading result renders correctly (Vietnamese intact, no missing hints).
5. Confirm the warn log line `grading.script.sanitized` appears when — and only when — a leak is present, by piping API stdout and inspecting.
6. Open one shared-link view locally (`/shared/<code>` — the same surface the production bug was reported on) after a fresh grade completes; confirm no regression on the UI cells that would go blank if strip-to-empty ever slipped past the final-attempt re-validate guard from Phase 2.
7. Optional read-only Mongo probe on dev (NOT production): count of persisted `grading_results` docs whose serialized JSON contains any code point outside `\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}` AND whose corresponding essay does not — establishes the historical leak baseline (informational only, no backfill).
8. Update `plans/reports/plan-260812-2012-scrub-non-vietnamese-scripts-from-grading-output.md` with the verification result and any surprising findings.

## Success Criteria

- [ ] `pnpm --filter @writebuddy/api test` green.
- [ ] `pnpm run typecheck` green.
- [ ] Manual grading submission via web UI returns Vietnamese feedback intact — no visible regression on clean output.
- [ ] Sanitizer log line observed at least once when a synthetic leak is injected; not observed on clean runs.
- [ ] Diff introduced by THIS plan does not touch `packages/contracts/` (verify against the pre-Phase-1 baseline commit — the working tree may still carry unrelated in-flight contract changes from the subCriteria-cap work).
- [ ] Shared-link view renders sanitized grade without blank UI cells.
- [ ] Report written under `plans/reports/`.

## Risk Assessment

- **Risk:** Dev environment shares SePay/Resend/R2 tokens with production per README caveat; a stray write could hit real endpoints. **Signal:** unexpected email or payment webhook fires during verification. **Response:** grading submission does not touch payment or R2 write paths in the normal flow; keep the essay submission short and standard. Do not trigger PDF/email flows during verification.
- **Risk:** Log line format hard to grep across the actual production log aggregator. **Signal:** ops cannot alert on it. **Response:** structured warning uses a stable prefix `grading.script.sanitized`; alerting setup is out of scope for this bug fix.
