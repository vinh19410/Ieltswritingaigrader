# Phase 2 Implementation Report — Rewrite reliability and monitoring

## Executed Phase
- Phase: phase-02-rewrite-reliability-and-monitoring
- Plan: plans/260725-1139-teacher-framing-ux-rewrite-phonetic-pdf-email
- Status: completed

## Files Modified
- apps/api/src/grading/grading-rewrite-prompt-builder.ts (+39/-3): `classifyRepairIssues` + `describeCollocationRepairs`; system-prompt repair block and user-prompt CRITICAL REPAIR block now branch on collocation-vs-framework issues; expand-to-260/160 text gated to framework issues only.
- apps/api/src/grading/grading-generated-rewrite-response.ts (+26/-8... net +18): added `RewriteValidationFailureCode` union and `code` field on every `{ ok: false }` branch (empty_response, invalid_json, schema_invalid, role_mismatch, visible_heading, invalid_paragraph_content, framework_structure, collocation_mismatch).
- apps/api/src/grading/grading-rewrite-generation.ts (+82/-16... rewritten): bumped `REWRITE_MAX_COMPLETION_TOKENS` 3000→4000; added `REWRITE_WALL_BUDGET_MS=90_000`, `RewriteWallBudgetExceededError`, exported `withTimeout` helper; wired 90s wall budget across initial+repair calls (skips the repair call entirely if budget already exhausted, otherwise races the OpenAI call against remaining budget); captures `failureCode` per attempt and persists it on `logUsageAsync`.
- apps/api/src/ai-usage-log/ai-usage-log.types.ts (+14): added `AiFailureCode` union (rewrite codes + `timeout`/`provider`) and optional `failureCode` field on `AiUsageLogEntry` + `LogAiUsageParams`.
- apps/api/src/grading/grading-generated-rewrite-response.test.ts (+58): failure-code assertions for parseGeneratedRewriteResponse; two new `buildFullEssayRewritePrompt` tests for collocation-only vs framework-only repair gating (AC a/b).
- apps/api/src/grading/grading-rewrite-generation.test.ts (new, 6 tests): `withTimeout` unit tests; token-budget assertion; failureCode-logged-per-attempt test; wall-budget-skips-second-call test; in-flight-call-raced-against-budget test.

Not modified: grading-openai-runtime.ts (no change needed — per-request 60s client timeout already existed and composes fine with the new 90s wall budget via `withTimeout`), grading-rewrite.service.ts (no change needed — RewriteGenerationException/frontend contract untouched, failureCode only persisted in ai_usage_logs per AC), packages/contracts, web i18n, PDF code (out of scope, untouched).

## Tasks Completed
- [x] Collocation repair prompt block (`describeCollocationRepairs`) wired into repair branch
- [x] Expand-to-260/160 CRITICAL REPAIR text gated to framework issue codes only (collocation-only repair has zero expand text)
- [x] Token budget bumped 3000→4000
- [x] 90s wall-clock budget enforced across initial+repair OpenAI calls (typed `RewriteWallBudgetExceededError`)
- [x] `validate()` extended to a discriminated `{ ok, code, reason }` (via `parseGeneratedRewriteResponse`)
- [x] `failureCode` persisted on every `ai_usage_logs` entry (not regexed from prose)
- [x] TDD: tests written before implementation for prompt-builder gating, failureCode, and wall budget

## Tests Status
- Type check: PASS — `tsc --noEmit` in apps/api, clean.
- Unit tests (new + related), full grading suite: PASS — `node --import tsx --test src/grading/*.test.ts src/grading/*.spec.ts` → 128/128 pass (includes 6 new tests in `grading-rewrite-generation.test.ts`, 2 new prompt-builder gating tests, 2 new failure-code tests, and all 23 pre-existing `grading-rewrite.service.test.ts` cases including the repair-prompt regression test).
- Contracts build: PASS (`pnpm --filter @writebuddy/contracts build`).

## Issues Encountered
- One `StrReplace` edit to `grading-generated-rewrite-response.ts` silently failed to persist on first attempt (tool reported success but disk content was unchanged) — caught via a failing test assertion, verified with `grep` on disk, and reapplied successfully. No data lost; flagging in case this recurs across the toolchain.
- First test fixture for `grading-rewrite-generation.test.ts` reused a short/unpadded essay from an existing non-framework-enforced fixture, which failed the mandatory 250-300 word / sentence-count framework check inside `generateValidatedGradingRewrite` (it always calls `parseGeneratedRewriteResponse` with `enforceFramework: true`, unlike the raw-schema tests). Fixed by building a framework-valid padded fixture (mirrors the pattern already used in `grading-rewrite.service.test.ts`).

## Deviations From Phase File
- `describeCollocationRepairs` was added inside `grading-rewrite-prompt-builder.ts` (not `ielts-writing-framework.ts`) because collocations are a grading-rewrite-only concept — `ielts-writing-framework.ts` is shared with `sample-essay-framework.service.ts`, which has no collocation concept, and the file is outside this phase's allowed file-ownership list.
- The 90s wall budget and provider-error timeout classification live entirely inside `grading-rewrite-generation.ts` rather than the shared `validated-writing-generation.ts`, since that shared retry engine is also used by `sample-essay-framework.service.ts` and is outside the allowed file list. `generateValidatedGradingRewrite` now accepts an optional `now?: () => number` injection point (defaults to `Date.now`) purely for deterministic unit testing of the budget check — it does not change the exported public shape callers already use.
- Repair-issue classification is regex-based on the raw single-reason string (`/collocation/iu`) rather than threading a structured code through the shared `ValidationResult<T>.issues: string[]` contract, since that contract is defined in the shared (non-owned) `validated-writing-generation.ts` and only ever carries at most one reason string per repair attempt (verified from `runValidatedWritingGeneration`'s two-attempt loop).

## Next Steps
- Phase 3 (phonetic strict schema) and Phase 4 (PDF/email) are unblocked and independent of this phase's scope.
- Optional (not required by this phase's AC): consider surfacing `failureCode` on `RewriteGenerationException` if a future phase wants failure-code-aware frontend messaging.

## Unresolved Questions
None.

Status: DONE
Summary: Collocation-mismatch repairs now get an explicit verbatim-copy repair block instead of empty guidance, the expand-to-260-words text no longer fires for collocation-only repairs (red-team F9 fixed), tokens raised to 4000, a 90s wall-clock budget bounds initial+repair OpenAI calls with a typed timeout error, and every ai_usage_logs entry now carries a stable non-prose `failureCode`. All 128 grading tests pass (TDD: tests written red first, then implementation), typecheck is clean, and no frontend/contracts/PDF files were touched.
