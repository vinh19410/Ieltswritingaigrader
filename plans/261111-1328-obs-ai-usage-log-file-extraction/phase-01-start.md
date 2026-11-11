---
phase: 1
title: "Phase 1: Extraction AI usage logging and unit tests"
status: pending
priority: P1
effort: "0.5h"
dependencies: []
---

# Phase 1: Extraction AI usage logging and unit tests

<!-- Updated: Red Team & Validation Session 1 - sanitized provider errors, finite token guard, null-safe userId, deterministic docx/red-phase steps -->

## Goal

Add `'extraction'` to `AiUsageType` and instrument `FileExtractionService.extractWithOpenAi` via TDD so every image OCR and PDF OpenAI call emits a single fire-and-forget `AiUsageLogService.logUsage` record with finite non-negative token counts, latency, canonical model name, null-safe user attribution, and sanitized failure classification, while non-OpenAI paths emit nothing.

## Files to Create / Modify

- Modify: `apps/api/src/ai-usage-log/ai-usage-log.types.ts`
- Create: `apps/api/src/grading/file-extraction-usage.ts`
- Modify: `apps/api/src/grading/file-extraction.service.ts`
- Create: `apps/api/src/grading/file-extraction.service.test.ts`

## Requirements

- [x] Add `'extraction'` to `AiUsageType` union in `apps/api/src/ai-usage-log/ai-usage-log.types.ts`.
- [x] Inject `AiUsageLogService` into `FileExtractionService` constructor (`GradingModule` at `apps/api/src/grading/grading.module.ts:18` already imports `AiUsageLogModule`).
- [x] Accept optional `userId?: string | null` on `extractText(file: Express.Multer.File, userId?: string | null): Promise<string>`, normalizing `undefined`, `null`, and blank/whitespace strings to `'system'`.
- [x] Coerce `response.usage` token fields via `toNonNegativeTokenCount` (`typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.trunc(v) : 0`) so malformed proxy fields never store strings, negatives, or `NaN`.
- [x] Sanitize provider errors via `formatExtractionProviderError` so `ai_usage_logs.error` records bounded structured diagnostics (`OpenAI request timed out`, `OpenAI connection error`, `OpenAI APIError status=... code=... type=...`, or URL/token/data-URI-scrubbed error message) and never leaks `OPENAI_BASE_URL`, bearer tokens, `data:` URIs, `file.originalname`, or essay text.
- [x] Log exactly one fire-and-forget `logUsage` row per `extractWithOpenAi` invocation across success, empty/whitespace 422 output (with billed `response.usage` tokens and `failureCode: 'empty_response'`), and OpenAI thrown errors (`0` tokens and `failureCode: 'timeout' | 'provider'`), without logging on `.docx` or unsupported extensions.

## Tasks & Steps

### Task 1.1 — Write failing TDD unit tests for `FileExtractionService` AI usage logging (Red Phase)
- **Goal:** Create `apps/api/src/grading/file-extraction.service.test.ts` pinning all observability, sanitization, and guard invariants before changing production code.
- **Target files and symbols:**
  - Create `apps/api/src/grading/file-extraction.service.test.ts` testing `FileExtractionService.extractText`.
- **Steps:**
  1. Create `apps/api/src/grading/file-extraction.service.test.ts` using `node:test` (`describe`, `it`) and `node:assert/strict`. Build a helper `createExtractionHarness(envOverrides)` that constructs `new (FileExtractionService as unknown as new (c: unknown, u: unknown) => FileExtractionService)(configStub, usageLogStub)` and exposes `invokeExtract(file, userId?)` calling `(service.extractText as (f: Express.Multer.File, u?: string | null) => Promise<string>).call(service, file, userId)` so Red Phase executes cleanly under `node --import tsx` before Task 1.2 updates TS signatures.
  2. Add test 1 (image OCR success + canonical model): `.png` upload with `userId = 'user-42'` and OpenAI returning `{ model: 'gpt-6-luna-2026-11-01', choices: [{ message: { content: '  Extracted essay body.  ' } }], usage: { prompt_tokens: 1250, completion_tokens: 340, total_tokens: 1590 } }` returns `'Extracted essay body.'` and records 1 `logUsage` call with `{ userId: 'user-42', type: 'extraction', model: 'gpt-6-luna', promptTokens: 1250, completionTokens: 340, totalTokens: 1590, success: true }`, numeric `latencyMs >= 0`, and `error === undefined`, `failureCode === undefined`.
  3. Add test 2 (PDF success + `undefined` / `null` / whitespace `userId` fallback + malformed/missing `usage` coercion): `.pdf` uploads with omitted `userId`, `null`, and `'   '` log `userId: 'system'`; verify `usage: { prompt_tokens: 900, completion_tokens: 210 }` computes `totalTokens: 1110`, and malformed proxy `usage: { prompt_tokens: 'bad' as unknown as number, completion_tokens: -5, total_tokens: Number.NaN }` coerces to `{ promptTokens: 0, completionTokens: 0, totalTokens: 0 }`.
  4. Add test 3 (empty/whitespace OpenAI output — billed tokens preserved on 422, logged once): `.jpg` upload where OpenAI returns `choices: [{ message: { content: '   \n  ' } }]` and `usage: { prompt_tokens: 1400, completion_tokens: 8000, total_tokens: 9400 }` rejects with `UnprocessableEntityException` (`No text could be extracted`) AND records **exactly 1** `logUsage` call with `promptTokens: 1400`, `completionTokens: 8000`, `totalTokens: 9400`, `success: false`, `error: 'No text could be extracted'`, `failureCode: 'empty_response'`.
  5. Add test 4 (OpenAI timeout, `APIError`, and generic proxy URL/secret error sanitization): `.png` upload named `'secret-student-name.png'`:
     - When `completions.create` throws `new OpenAI.APIConnectionTimeoutError()`, rejects with `InternalServerErrorException` and logs 1 entry with `promptTokens: 0, completionTokens: 0, totalTokens: 0, success: false, failureCode: 'timeout', error: 'OpenAI request timed out'`.
     - When `completions.create` throws `new OpenAI.APIConnectionError({ message: 'socket hang up https://secret@proxy.internal' })`, rejects with `InternalServerErrorException` and logs 1 entry with `failureCode: 'provider', error: 'OpenAI connection error'`.
     - When `completions.create` throws `new Error('Failed to parse URL from https://token:secret@gateway.internal/v1 with Bearer sk-live-123 and data:image/png;base64,AAAA')`, rejects with `InternalServerErrorException` and logs `failureCode: 'provider'` where `entry.error` does NOT contain `'secret-student-name.png'`, `'gateway.internal'`, `'sk-live-123'`, or `'base64,AAAA'`.
  6. Add test 5 (non-OpenAI paths emit zero usage logs — deterministic):
     - Unsupported `.txt` upload wrapped in `await assert.rejects(() => invokeExtract(txtFile, 'user-1'), BadRequestException)` records `0` `logUsage` calls.
     - `.docx` upload where `(service as unknown as { extractDocx: (file: Express.Multer.File) => Promise<string> }).extractDocx = async () => 'Docx essay text.'` returns `'Docx essay text.'` and records `0` `logUsage` calls, and a second `.docx` upload with `Buffer.from('not-a-zip')` (using real `extractDocx`) wrapped in `await assert.rejects(..., InternalServerErrorException)` also records `0` `logUsage` calls.
- **Success criteria:** Test file exists and fails against uninstrumented `FileExtractionService` because `logUsage` is not yet called (`0` calls instead of `1`).
- **Verify:** `node --import tsx --test apps/api/src/grading/file-extraction.service.test.ts` exits non-zero with assertion failure on `logs.length`; a passing exit `0` before Task 1.2 is a failure.

### Task 1.2 — Add `'extraction'` to `AiUsageType` and instrument `FileExtractionService` (Green Phase)
- **Goal:** Implement `'extraction'` usage logging, token normalization, and error sanitization in `ai-usage-log.types.ts` and `file-extraction.service.ts` so all Phase 1 unit tests pass and typecheck cleanly.
- **Target files and symbols:**
  - `apps/api/src/ai-usage-log/ai-usage-log.types.ts` (`type AiUsageType`)
  - `apps/api/src/grading/file-extraction-usage.ts` (`resolveExtractionUserId`, `toNonNegativeTokenCount`, `formatExtractionProviderError`)
  - `apps/api/src/grading/file-extraction.service.ts` (`FileExtractionService.constructor`, `FileExtractionService.extractText`, `FileExtractionService.extractWithOpenAi`)
- **Steps:**
  1. In `apps/api/src/ai-usage-log/ai-usage-log.types.ts`, append `| 'extraction'` to `export type AiUsageType`.
  2. Create `apps/api/src/grading/file-extraction-usage.ts` exporting:
     - `resolveExtractionUserId(userId?: string | null): string` returning `typeof userId === 'string' && userId.trim() ? userId.trim() : 'system'`.
     - `toNonNegativeTokenCount(value: unknown): number` returning `typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : 0`.
     - `formatExtractionProviderError(err: unknown): string` checking most-derived OpenAI subclasses BEFORE `OpenAI.APIError` (`APIConnectionError` extends `APIError` in `openai@5.8.0`):
       - If `err instanceof OpenAI.APIConnectionTimeoutError`, return `'OpenAI request timed out'`.
       - If `err instanceof OpenAI.APIConnectionError`, return `'OpenAI connection error'`.
       - If `err instanceof OpenAI.APIError`, return `` `OpenAI APIError status=${err.status ?? 'unknown'} code=${err.code ?? 'unknown'} type=${err.type ?? 'unknown'}` ``.
       - Otherwise format `err instanceof Error ? err.message : String(err)` scrubbed with `.replace(/https?:\/\/\S+/gi, '[redacted-url]').replace(/data:\S+/gi, '[redacted-data-uri]').replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')`.
  3. In `apps/api/src/grading/file-extraction.service.ts`, import `AiUsageLogService` from `'../ai-usage-log/ai-usage-log.service'`, `type { AiFailureCode } from '../ai-usage-log/ai-usage-log.types'`, and `{ formatExtractionProviderError, resolveExtractionUserId, toNonNegativeTokenCount } from './file-extraction-usage'`.
  4. Update `FileExtractionService` constructor to `(private readonly configService: ConfigService, private readonly aiUsageLogService: AiUsageLogService)`.
  5. Update `extractText(file: Express.Multer.File, userId?: string | null): Promise<string>` to compute `const resolvedUserId = resolveExtractionUserId(userId);` and pass `resolvedUserId` into `this.extractWithOpenAi(file, ..., resolvedUserId)` for image and `.pdf` branches, leaving `.docx` and unsupported extension branches unchanged.
  6. In `extractWithOpenAi(file, content, userId)`:
     - Capture `const startTime = Date.now();` before `this.openai.chat.completions.create(...)`.
     - Inside `catch (err)` around `this.openai.chat.completions.create(...)` ONLY: compute `latencyMs = Date.now() - startTime`, set `const failureCode: AiFailureCode = err instanceof OpenAI.APIConnectionTimeoutError ? 'timeout' : 'provider'`, call `this.aiUsageLogService.logUsage({ userId, type: 'extraction', model: this.model, promptTokens: 0, completionTokens: 0, totalTokens: 0, latencyMs, success: false, error: formatExtractionProviderError(err), failureCode })`, log via `this.logger.error(...)`, and throw `new InternalServerErrorException('Failed to extract text from file')`.
     - Outside that `try/catch`: compute `const latencyMs = Date.now() - startTime`, `const promptTokens = toNonNegativeTokenCount(response.usage?.prompt_tokens)`, `const completionTokens = toNonNegativeTokenCount(response.usage?.completion_tokens)`, `const totalTokens = response.usage?.total_tokens !== undefined ? toNonNegativeTokenCount(response.usage.total_tokens) : promptTokens + completionTokens`, and `const extracted = response.choices[0]?.message?.content ?? ''`.
     - Run `this.normalizeExtractedText(extracted)` inside its own `try/catch`: if it throws (`UnprocessableEntityException`), call `this.aiUsageLogService.logUsage({ userId, type: 'extraction', model: this.model, promptTokens, completionTokens, totalTokens, latencyMs, success: false, error: 'No text could be extracted', failureCode: 'empty_response' })` and rethrow `err` unchanged.
     - Otherwise call `this.aiUsageLogService.logUsage({ userId, type: 'extraction', model: this.model, promptTokens, completionTokens, totalTokens, latencyMs, success: true })` and return the normalized text.
  7. Confirm `wc -l apps/api/src/grading/file-extraction.service.ts` is strictly `< 200` lines.
- **Success criteria:** All `file-extraction.service.test.ts` cases pass, `file-extraction.service.ts` is `< 200` lines, and `@writebuddy/api` typechecks with zero errors.
- **Verify:** `node --import tsx --test apps/api/src/grading/file-extraction.service.test.ts && pnpm --filter @writebuddy/api typecheck` exits `0` and prints `# fail 0`.

## Todo

- [x] Task 1.1: Create `apps/api/src/grading/file-extraction.service.test.ts` and observe red-phase failure
- [x] Task 1.2: Add `'extraction'` to `AiUsageType` and instrument `FileExtractionService.extractWithOpenAi` to pass all tests and typecheck

## Verification

- `node --import tsx --test apps/api/src/grading/file-extraction.service.test.ts` exits `0` (`# fail 0`).
- `pnpm --filter @writebuddy/api typecheck` exits `0`.

## Failure Protocol
If any Verify step does not meet its stated pass condition, STOP this phase.
Do not improvise a fix, retry blindly, or reason around the failure.
Spawn the `kongming` subagent for next-step counsel and pass:
- the phase and task id,
- what you attempted (the steps you ran),
- the exact command and its full output,
- the pass condition it failed to meet.
Apply kongming's guidance, then re-run the Verify step.
If `kongming` cannot be spawned in this environment, STOP and report the same
failure evidence to the user. Never continue by self-reasoning.
