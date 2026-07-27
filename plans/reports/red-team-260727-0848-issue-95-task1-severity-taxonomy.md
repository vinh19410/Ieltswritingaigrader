---
report: red-team-260727-0848-issue-95-task1-severity-taxonomy
date: 2026-07-27
scope: adversarial review of Issue #95 Task 1 Error Severity Taxonomy plan
status: complete
findings_count: 9
blockers: 3
---

# Red-Team Code Review: Issue #95 Task 1 Error Severity Taxonomy

## Executive Summary

Plan has **3 blockers** and **6 important findings**. Critical issues: (1) superRefine cannot access task context because `generatedGradingResponseSchema` lacks `essay` field; (2) retry mitigation claim is false—OpenAI SDK retries only transport errors, not schema rejections; (3) JSON schema strict mode incompatible with existing schema constraints (unions, `.length()`). Recommend blocking plan until these design flaws are resolved.

---

## BLOCKER Issues

### 1. BLOCKER: superRefine Cannot Access Task for Enforcement (Phase 2)

**Claim**: Plan phase 2 states: `generatedGradingResponseSchema.superRefine((data, ctx) => { validateGeneratedGradingResponse(data, data.essay?.task ?? 'task2'); })`

**Evidence**: 
- File: `packages/contracts/src/grading-contracts.ts:205-214`
- `generatedGradingResponseSchema` has NO `essay` field. Fields are: taskResponse, coherenceCohesion, lexicalResource, grammaticalRange, errors, paragraphFeedback, vocabularyEnhancements, strengthsSummary.
- The read schema `gradingResponseSchema:184-203` HAS `essay` field (line 190), but generated schema (AI output) intentionally omits it.

**Why plan fails**: 
- Superrefine on generated schema cannot access `data.essay?.task` because `essay` is not in the generated response shape.
- Accessing undefined field silently falls through to `?? 'task2'`, so ALL Task 1 AI output is assumed task2, and no enforcement happens.
- Enforcement is null-routed.

**Impact**: Task 1 critical/major errors are NOT enforced to have rewrites/guidance. Phase 2 goal completely fails.

**Fix**: Thread task separately. Option A: Export `validateGeneratedGradingResponse(response, task)` and call it in `grading.service.ts` AFTER parsing, BEFORE schema validation (early binding). Option B: Add task field to generated schema (breaks separation). Recommend Option A—task is a runtime context, not part of AI response contract.

---

### 2. BLOCKER: Retry Mitigation Claim is False; Rejection Loop Risk Unmitigated (Phase 3)

**Claim (Phase 3 decision)**: "Schema strictness raises rejection rate; 1 retry + 120s timeout provides recovery margin"

**Evidence**:
- Plan says: raise `maxRetries` 0 → 1 (file: `apps/api/src/grading/grading-openai-runtime.ts:4`)
- OpenAI SDK docs: `maxRetries` only applies to retryable HTTP errors (connection timeout, 5xx), NOT to response validation errors
- Schema strict mode returns HTTP 200 with an invalid response (e.g., missing required field). This is a valid HTTP response, not retryable.
- Current code (line 102-136, `grading.service.ts`) retries only on `APIConnectionTimeoutError`, `APIConnectionError`, or `status >= 500`

**Why plan fails**:
- Schema validation rejection (strict mode) returns HTTP 200 with bad JSON. SDK treats this as success, no retry.
- Raising `maxRetries` 1 only helps transport errors, not schema errors.
- If strict mode schema is incompatible with AI output shape (see blocker #3), rejection rate will be HIGH, and 1 retry does nothing.
- Plan claims mitigation; mitigation does not work.

**Impact**: Rejection rate may be >5%, no recovery. Users see "grading failed" on valid essays. No telemetry to detect this (finishReason is `stop`, not `length`).

**Fix**: 
- Implement application-level retry AFTER schema validation error, not at SDK level.
- Or: Do not use strict mode; validate with looser JSON schema and apply business rules in code.
- Or: Prove via OpenAI API testing that this specific response shape works with strict mode before committing.

---

### 3. BLOCKER: JSON Schema Strict Mode Incompatible with Existing Constraints (Phase 2)

**Claim**: Plan phase 2 says "Switch `response_format` from `json_object` to `json_schema` strict mode"

**Evidence**:
- OpenAI strict mode requires: all properties in `required`, `additionalProperties: false`, no unions, no `.length()` constraints
- Current schema has unions: `z.union([strengthItemSchema, z.string()])` (line 71) and `.length(10)` (line 136, improvedEssayCollocationSchema)
- OpenAI strict mode does NOT support these patterns

**Why plan fails**:
- Attempt to convert schema to OpenAI strict format will fail or strip features
- If stripped, model output will fail validation
- If not converted, OpenAI API rejects the request (invalid schema for strict mode)

**Impact**: Phase 2 cannot land. API call either fails at request time or response validation time.

**Fix**: 
- Validate that current response shape can be expressed in OpenAI's restricted JSON schema format BEFORE committing to strict mode.
- If not compatible, choose one: (A) use json_object (current), keep looser validation, accept any JSON; (B) use strict mode and restructure response to match constraints (remove unions, make all fields required or omit optional ones).
- Add proof test (mock OpenAI call or real API test) that demonstrates the schema works.

---

## Important Issues

### 4. IMPORTANT: Band Filter Missing Implementation; Unclear Order of Operations (Phase 1)

**Claim**: Phase 1 requires "Implement `filterErrorsByBand(errors, overallBand)` helper" but plan does not show WHERE it's called or WHEN relative to alignment/dedupe.

**Evidence**:
- Phase 1 phase-01.md step 5: "Export `filterErrorsByBand` function" (implementation detail, no call site)
- Phase 1 plan.md: "Band filter runs in `grading.service.ts` after schema validation, before persistence"
- Actual code (grading.service.ts:193-204): alignment → dedupe → build result. No filter call.

**Why matters**: 
- If filter runs AFTER dedupe, and dedupe has been upgraded to track severity (Phase 1 step 5), dedupe must handle optional severity field gracefully.
- If filter runs BEFORE dedupe, order changes deduplication logic.
- Current dedupe (grading-error-normalization.ts:11-27) has NO severity tracking; plan step 5 says "upgrade dedupe to keep highest-severity per span". If severity is optional/missing (legacy), dedupe fallback is undefined.

**Impact**: 
- Legacy results (no severity field) may be deduplicated differently or filtered unexpectedly.
- No test specification for filter+dedupe interaction with missing severity.

**Fix**: 
- Specify exact call sequence in grading.service.ts: schema validation → alignment → [**filter by band**] → dedupe → build result
- Document dedupe behavior when severity is absent: treat as "low" (explicit default)
- Add test: legacy error (no severity) at band 5.5 should be filtered out if all errors are minor/low

---

### 5. IMPORTANT: criterion Derivation Silently Fails on Missing errorType (Phase 1 & 2)

**Claim**: Phase 1 says derive `criterion` from `errorType`. Phase 2 says "missing severity field → degrades to 'low'".

**Evidence**:
- Phase 1 step 4: "Export `deriveErrorCriterion(errorType: string): InlineErrorCriterion`"
- Phase 1 architecture: "AI `criterion` field is ignored (defensive; trust taxonomy only)"
- Phase 2 enforcement step 1 test: "Test task1 with missing severity field → degrades to 'low', passes"

**Why plan fails**:
- errorType is OPTIONAL in schema (Phase 1 requirement: "Add `errorType` (optional string) to grammarErrorExampleSchema")
- If errorType is absent and criterion is derived, derivation returns undefined/null
- If criterion is required in schema (still is, line 96 grading-contracts.ts), schema validation WILL reject the whole response
- No test case for "missing errorType" or "missing criterion" in Phase 2 tests

**Impact**: 
- If AI omits errorType, response fails schema validation even if other fields are valid
- Unclear whether missing errorType should be allowed (degradation) or rejected (strict)
- Phase 1 tests do not cover: errorType absent, criterion derivation returns null, schema still requires criterion

**Fix**: 
- Make explicit choice: errorType REQUIRED or OPTIONAL?
- If optional: derivation must have a fallback (e.g., default criterion = "grammaticalRange"); update schema to allow null criterion derivation
- If required: add to schema validation in Phase 2
- Add test: errorType missing → derives default criterion → passes (or rejects if you choose strict)

---

### 6. IMPORTANT: Schema Validation Rejection Path Not Tested; Retryable vs Non-Retryable Unknown (Phase 2)

**Claim**: Phase 2 step 8 says "After AI response parsing, call validator before alignment"

**Evidence**:
- grading.service.ts:179 calls `generatedGradingResponseSchema.safeParse(parsed)` but does NOT throw; it logs and throws InternalServerErrorException
- Phase 2 implementation says validator should "throw ZodError if fails"
- No test specification for: what happens when validator throws mid-grading? Is retry triggered? Does essay still get persisted?

**Why matters**:
- If validator throws AFTER AI response, but BEFORE persistence, user gets 500 error but essay IS inserted (line 73, before grading)
- Retry loop (for attempt 1..2) is for AI call, not for validation. If validation fails on attempt 1, no retry happens.
- No mitigation for high validation-rejection rate (if strict mode is actually strict)

**Impact**: 
- Validation rejection → 500 error → logs error but essay persisted with no grading result
- User cannot retry; grading history shows attempt but no result
- If strict mode incompatibility (blocker #3) exists, many valid essays fail validation

**Fix**: 
- Document retry strategy for validation failures separately from AI transport errors
- Test: fake AI response that passes JSON parse but fails schema validation → verify error handling + no essay orphaning
- Or: move validation into the retry loop (attempt AI → parse → validate; if validation fails, retry up to max attempts)

---

### 7. IMPORTANT: Legacy Results with No severity/errorType Unclear if Parse Succeeds (Phase 1 & 4)

**Claim**: Plan says "Backward-compat verified: existing stored results parse/render without error"

**Evidence**:
- Phase 1 success criteria: "Backward-compat verified: old results without severity/errorType still parse via schema"
- grading-contracts.ts grammarErrorExampleSchema: NEW fields severity + errorType are NOT declared `.optional()` in the plan spec

**Why unclear**: 
- Phase 1 phase-01.md step 4 says "Add `severity` enum (critical, major, minor, low) before line 92" but doesn't say `.optional()`
- If severity IS required, legacy results FAIL to parse (blocking issue)
- If severity is optional (implied but not explicit), plan needs to state it clearly

**Impact**: 
- If not marked optional, existing stored grading_results will fail schema validation on read
- UI, email, and PDF exports break for all pre-plan results
- Plan acceptance criterion "100% backward-compat parse success" fails

**Fix**: 
- Explicitly state in Phase 1 step 4: `severity: z.enum([...]).optional()` and `errorType: z.string().optional()`
- Add unit test: parse legacy result JSON (no severity/errorType fields) → should succeed
- Run against sample of stored results to verify

---

### 8. IMPORTANT: Email/PDF/UI Consumers of errors Not Updated for Filtering (Phase 1-4)

**Claim**: Phase 1 band-adaptive filter removes errors before persistence. Phase 4 updates UI. No mention of email/PDF.

**Evidence**:
- Phase 1 decision: "Band filter runs SERVER-SIDE in post-process using computed `overallBand`, before persistence"
- Implication: stored `errors[]` will be band-filtered already
- grading-email.service.ts, grading-report-email-breakdown.ts, PDF services receive stored result with already-filtered errors
- If filter empties error list (all errors filtered at band 5.5), what happens to email/PDF report?

**Why matters**: 
- Email template may assume non-empty errors (loop over errors, render tables)
- If errors[] is empty due to band filtering, email renders with "no errors" section or breaks
- No test for: band 5.5, only low-severity errors → filter empties errors[] → email/PDF render

**Impact**: 
- Email/PDF may show "no grammar errors" when actually they were filtered for band reasons
- Learner misunderstands feedback (thinks essay has no errors vs. filtered for low band)
- No user visibility into filtering decision

**Fix**: 
- Document that filtered errors are intentional and by design (not a bug)
- Update email/PDF templates to handle empty errors gracefully or show "Grammar review filtered for your band"
- Test: grading result with band 5.5 + only low-severity errors → errors[] is empty → email/PDF render without error

---

### 9. IMPORTANT: Model Resolution in grading.service.ts Not Shown (Phase 3)

**Claim**: Phase 3 step 5 says "Thread task into model selection: `resolveModelForTask(task, configService)` function" and "In constructor (~line 46), add: `this.taskSpecificModel = false;`"

**Evidence**:
- grading.service.ts line 46: `this.model = this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini');`
- Plan shows pseudocode but no actual threading into the AI call (line 105)
- Current code uses `this.model` in request (line 105), not task-specific resolved model

**Why matters**: 
- If resolveModelForTask is not threaded, model stays `this.model` for both task1 + task2
- OPENAI_MODEL_TASK1 env var is read but never used
- Phase 3 goal "Harden Task 1 runtime with increased timeout and recovery margin; allow ops to swap models via env" is not achieved

**Impact**: 
- Task 1 env hook dead code; no effect
- Ops cannot override Task 1 model via env

**Fix**: 
- Store task in a way accessible at AI call time (already available: `essay.task` from function arg)
- Resolve model at call time: `const model = resolveModelForTask(essay.task, this.configService);`
- Pass resolved model to request (line 105): `model: model` instead of `model: this.model`
- Test: set OPENAI_MODEL_TASK1 to different model, call gradeEssay with task1 essay, verify request uses overridden model

---

## Positive Observations

- Phase 1 taxonomy + dedupe upgrade is sound architecture (low risk)
- Backward-compat intent is clear; fields marked optional (assuming implementation follows spec)
- Test-driven approach reduces bugs; but test cases for critical paths are missing (see findings 5, 7, 8)

---

## Summary of Findings

| # | Severity | Headline | Fix Effort |
|---|----------|----------|-----------|
| 1 | BLOCKER | superRefine cannot access task; enforcement null-routed | High (design change) |
| 2 | BLOCKER | Retry mitigation false; rejection loop unmitigated | High (application-level retry or strict mode removal) |
| 3 | BLOCKER | JSON schema strict mode incompatible with unions/length constraints | Medium (compatibility testing or redesign) |
| 4 | Important | Band filter call site and order vs dedupe unclear | Low (clarify in code comments + tests) |
| 5 | Important | errorType derivation fails silently on missing field | Medium (make choice: required or optional, test it) |
| 6 | Important | Validation rejection path not retried; mid-grading failures not handled | Medium (retry loop or validation move) |
| 7 | Important | Legacy result parse success unclear; severity/errorType not explicitly optional | Low (update spec, add test) |
| 8 | Important | Email/PDF consumers not updated for empty errors due to band filtering | Low (document, handle in templates) |
| 9 | Important | Task-specific model resolution not threaded into AI call | Low (wire up resolveModelForTask call) |

---

## Unresolved Questions

1. Does OpenAI strict mode support the existing response shape (unions, `.length()`), or must schema be restructured? → Needs proof test before Phase 2 lands.
2. Is errorType REQUIRED or OPTIONAL? → Plan ambiguous; must choose and document.
3. Should empty errors array (band-filtered) be visible to learner in email/PDF, or silently omitted? → Product decision needed.
4. How is task threaded to `grading.service.ts` for model resolution at AI call time? → Phase 3 pseudocode incomplete.

---

**Report Status**: DONE_WITH_CONCERNS

Recommend: **Block plan merge until blockers 1–3 are resolved.** Blockers 1 + 2 represent design flaws that make enforcement non-functional and rejection recovery impossible. Blocker 3 is a real API compatibility risk. All other findings are clarifications/tests that can be fixed during implementation.
