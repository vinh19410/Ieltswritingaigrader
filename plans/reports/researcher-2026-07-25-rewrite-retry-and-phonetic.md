# Research: Rewrite Retry Failures + Phonetic Mandatory Contract

**Date:** 2026-07-25  
**Scope:** Expansion — Topic 1 (rewrite failures), Topic 2 (phonetic mandatory)  
**Work context:** `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader`

---

## Topic 1: "Bài viết cải thiện" Retry Failures

### System Trace

#### Frontend
| File | Line | Observation |
|------|------|-------------|
| `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` | 48–63 | `useQuery` with `retry:false`, `retryOnMount:false`, all refetch opts false, `staleTime:Infinity` |
| same | 65–71 | Uses `errorUpdateCount` (stable across remounts; `failureCount` resets with `retry:false`) |
| `grading-rewrite-section-display-model.ts` | 64–65 | `REWRITE_MAX_ATTEMPTS=2` (1 initial + 1 manual) |
| same | 90–110 | `canRetry = errorUpdateCount < maxAttempts` |

**Plan 260721 already fixed:** `retryOnMount:false` gap, `errorUpdateCount` instead of `failureCount`, sync `useRef` double-click guard. Frontend retry budget is correctly capped at 2 total user-visible attempts.

#### API — Request path
```
POST /grading/:submissionId/rewrite
  → TierAwareQuotaGuard (reserves 1 slot)
  → GradingRewriteService.generateFullEssayRewrite (in-flight dedup Map)
    → resolveGradingRewriteCache  (skip generation if valid cache)
    → resolveGradingRewriteSource (visual for task1 verified questions)
    → generateValidatedGradingRewrite
         → runValidatedWritingGeneration (initial + optional repair)
              → openai.chat.completions.create (json_object, max_tokens=3000, timeout=60s)
              → parseGeneratedRewriteResponse (schema + framework + collocation match)
         → [throws RewriteGenerationException if both attempts fail]
    → db.updateOne (CAS filter)
  → controller: if !providerStarted → releaseQuota
```

Key constants (`grading-openai-runtime.ts:3–4`, `grading-rewrite-generation.ts:15`):
- `GRADING_OPENAI_TIMEOUT_MS = 60_000` ms per individual call
- `REWRITE_MAX_COMPLETION_TOKENS = 3000`
- `GRADING_OPENAI_MAX_RETRIES = 0` (SDK-level, no auto-retry)

---

### Failure Modes (ranked by frequency estimate)

#### F1 — Collocation verbatim mismatch (HIGH probability)
**File:** `grading-generated-rewrite-response.ts:103–108`

```
if (preparedCollocations.missingPhrases.length > 0) {
  return { ok: false, reason: `...collocations did not match improved essay: count=N` };
}
```

The model must produce exactly 10 collocations whose phrases appear **verbatim** (case-insensitive substring) in the joined essay text. Mismatch sources:
- Model generates a phrase like "high-pressure environment" but writes "high pressure environment" (no hyphen) in the essay
- Model writes a collocation with different punctuation/spacing than the essay text
- Repair prompt receives the raw issue string `"Rewrite response collocations did not match improved essay: count=N"` — `describeWritingStructureRepairs()` does NOT handle collocation issues (it only handles framework codes like `word_under_min`). So the repair prompt gives **no actionable guidance** on the collocation mismatch.

**Evidence:** `grading-rewrite-generation.ts:52–55` — `validate` returns `{ ok: false, issues: [result.reason] }`, which feeds `previousIssues` into repair. `buildFullEssayRewritePrompt:52–54` only calls `describeWritingStructureRepairs(context.repairIssues)` — but collocation mismatch reason strings don't match any framework code so the repair block produces nothing useful.

#### F2 — Framework structure rejection (MEDIUM probability)
**File:** `grading-generated-rewrite-response.ts:77–95`, `ielts-writing-structure-validator.ts`

Failure codes:
- `word_under_min`: Task2 prose < 210 words (generation mode floor). Prompt targets 250–300 but gpt-4o-mini produces short essays frequently.
- `body_sentence_count`: body1/body2 ≠ 4–7 sentences for Task2. Single-claim body paragraphs fail this.
- `introduction_sentence_count` / `overall_sentence_count`: ≠ 2 exact sentences.

Repair prompt does inject `describeWritingStructureRepairs` for these codes (line 52–54 of prompt builder), so framework failures have a better repair path than collocation failures.

#### F3 — Provider timeout (MEDIUM probability, high user impact)
**File:** `grading-openai-runtime.ts:3`, `validated-writing-generation.ts:36–77`

The rewrite runs up to **2 sequential OpenAI calls** (initial + repair). Each has a 60s timeout. In the repair path total wall time can approach 120s — far beyond typical user patience. The OpenAI client catches `APIConnectionTimeoutError` and wraps in `ValidatedWritingGenerationError` with `providerStarted: true`.

Controller releases quota only if `!providerStarted` — so **a timeout still consumes quota**. User sees generic 500 error.

#### F4 — Token budget truncation (LOW-MEDIUM probability)
`max_completion_tokens = 3000` for a rewrite that includes: 4 paragraph objects, 10 collocation objects, bands, wordCount. A verbose essay rewrite can approach this limit. Truncated JSON → `JSON.parse` error → `"Rewrite response was not valid JSON"` schema reject. This gets a repair attempt but the repair is then starting fresh without the truncation signal.

#### F5 — Cache bypass & re-generation loop (LOW probability)
**File:** `grading-rewrite-cache.ts:41–92`

Cache is skipped when:
- `improvedEssayCollocations` missing/malformed (schema fail on `improvedEssayCollocationsCacheSchema`)
- Any collocation phrase not in essay
- `upgradedBands` or `wordCount` missing

When cache is skipped, generation runs again and faces F1/F2/F3. A submission that has a stored `fullEssayRewrite` but invalid `improvedEssayCollocations` will re-generate every time — potentially hitting quota repeatedly.

#### F6 — Quota consumed, generation failed, user sees 429/500 on retry
Quota guard reserves on entry. `providerStarted=true` → quota NOT released on failure. User retries → second quota slot consumed → if quota exhausted → 429. This is noted as out-of-scope for plan 260721 but is a real UX failure path.

---

### What plan 260721 Fixed vs Still Open

| Item | Status |
|------|--------|
| Auto-retry on remount (`retryOnMount: false`) | ✅ Fixed |
| `failureCount` reset bug (→ `errorUpdateCount`) | ✅ Fixed |
| Double-click guard | ✅ Fixed |
| Terminal error state (no button after 2 failures) | ✅ Fixed |
| Repair prompt: no collocation guidance | ❌ Still open |
| No structured error code from API | ❌ Still open |
| No monitoring for validation failure rates | ❌ Still open |
| Token budget for long rewrites | ❌ Still open |
| Quota consumed on failed rewrite | ❌ Out of scope (acknowledged) |

---

### Recommended Fixes (ranked by impact)

#### R1 — Add collocation repair instructions to repair prompt (HIGH impact, LOW effort)
**File:** `apps/api/src/grading/grading-rewrite-prompt-builder.ts:52–54`

When `repairIssues` contains a collocation mismatch string, inject explicit instructions: "Check your topicCollocations: each phrase must appear verbatim (exact substring) in the paragraph content you return. Remove any collocation whose phrase does not appear word-for-word in the text, and replace it with a phrase that does appear."

```typescript
// In buildFullEssayRewritePrompt repair block:
const collocationRepair = context.repairIssues?.some(i => i.includes('collocations did not match'))
  ? `- Collocation repair: every phrase in topicCollocations MUST appear verbatim in the combined paragraph content. Compare each phrase character-by-character against the text. Remove any that do not match and replace with phrases that ARE present.\n`
  : '';
```

#### R2 — Increase max_completion_tokens or add truncation guard (MEDIUM impact, LOW effort)
**File:** `apps/api/src/grading/grading-rewrite-generation.ts:15`

Raise `REWRITE_MAX_COMPLETION_TOKENS` from 3000 → 4000. The max essay (300 words) + 10 collocations + metadata in JSON is ~1200–1500 tokens of completion; 3000 has no headroom for verbose models. 4000 is safe for gpt-4o-mini cost.

#### R3 — Emit structured validation failure reason in AI usage log (MEDIUM impact, LOW effort)
**File:** `apps/api/src/grading/grading-rewrite-generation.ts:75–78`

The `error` field in `ai_usage_log` already captures the issue string (truncated to 300 chars). Add a `validationCode` field extracted from the issue string (collocation_mismatch, framework_invalid, schema_invalid, etc.). This enables a MongoDB aggregation query to surface failure distribution without reading logs.

#### R4 — Add NestJS request timeout for rewrite endpoint (MEDIUM impact, MEDIUM effort)
No server-level timeout wraps the rewrite handler. With 2 × 60s OpenAI calls, total request can be ~130s. Add a `setTimeout`-based abort or `Promise.race` wrapper in `GradingRewriteService.generateFullEssayRewriteAttempt` that aborts and throws `RewriteGenerationException` after 90s total, freeing the HTTP connection and preventing gateway-level timeout errors.

#### R5 — Classify error response: return `retryable` flag (MEDIUM impact, MEDIUM effort)
`RewriteGenerationException` exists but all errors surface as generic 500. Add an HTTP-level `X-Retry-Hint: no` header or a structured error body `{ retryable: boolean }` so the frontend can distinguish "permanent" (e.g. submission not found) from "transient" (provider error). Currently all errors show the same UI.

#### R6 — Monitor collocation mismatch rate via admin query (LOW effort)
No code change needed for monitoring query. Add a `plans/scripts/` MongoDB query to group `ai_usage_logs` by `validationOutcome=invalid` + `error` prefix → produce weekly failure type distribution. Set alert threshold at >20% initial-attempt failure rate.

---

## Topic 2: Phonetic Mandatory `/...` Wrapping

### Current Contract (post-issue 63)

| Surface | Schema | Phonetic field | Behavior |
|---------|--------|---------------|----------|
| Rewrite collocations (generation) | `improvedEssayCollocationSchema` → `phoneticSchema` | Required, transform normalizes to `/${core}/` | Zod rejects missing or empty |
| Rewrite collocations (cache read) | `improvedEssayCollocationsCacheSchema` | `tryNormalizePhonetic(value) !== null` — looser | Allows un-slashed values; normalizes on output via `normalizeImprovedEssayCollocation` |
| Vocabulary lookup (contract) | `vocabularyResultSchema` → `phoneticSchema` | Required, transform | Same as above |
| Vocabulary lookup (cache read) | raw MongoDB doc → `vocabularyResultSchema.safeParse` | Throws "Cached vocabulary entry is invalid" for `//` | Strict — fails closed |

**Key function:** `normalizePhonetic` (`phonetic-contracts.ts:7–9`) strips outer slashes then re-adds one pair. So `//ˌækəˈdemɪk//` → `/ˌækəˈdemɪk/`, `ˌækəˈdemɪk` → `/ˌækəˈdemɪk/`. Empty core (`//`) → `''` → refine `length > 2` fails → rejected.

---

### Gaps

#### G1 — No IPA character validation (schema layer)
**File:** `packages/contracts/src/phonetic-contracts.ts:17–20`

`phoneticSchema` only checks: non-empty string between slashes. It does NOT validate that the content is actual IPA. So `/WAH-ching/`, `/thuh/`, `/kuhm-PEHRZ/` all pass the schema while being English respelling (violating prompt rules). This is a semantic gap that cannot be detected without an IPA character allowlist.

#### G2 — Collocation mismatch can be triggered by phonetic failure path
When `generatedGradingRewriteResponseSchema.safeParse` fails because a collocation has a missing phonetic field, the error reads `"Rewrite response schema invalid: topicCollocations.N.phonetic: ..."`. This triggers a repair attempt. But the repair prompt (see R1 above) doesn't inject phonetic-specific repair instructions either. The repair may succeed or fail the same way.

#### G3 — `REQUIRED_PHONETICS` map is incomplete
**File:** `packages/contracts/src/improved-essay-collocation-alignment.ts:4–6`

```typescript
const REQUIRED_PHONETICS = new Map<string, string>([
  ['pay attention to', 'peɪ əˈtɛn.ʃən tuː'],
])
```

Only one hardcoded correction. Any other systematically mis-transcribed common phrase is not corrected. The map is maintainable but not scalable.

#### G4 — Prompt example format is correct but not enforceable
**File:** `grading-rewrite-prompt-builder.ts:100–124`, `vocabulary-prompt-builder.ts:36–38`

Both prompts show `"/fəˈnet.ɪk/"` example and prohibit English respelling. However, gpt-4o-mini still occasionally produces English respelling or omits the field entirely under high-load/short-budget conditions. The schema catches the missing field but not the English respelling (G1).

#### G5 — No malformed phonetic rate monitoring
The `ai_usage_log.error` field would capture schema rejection messages that contain "phonetic" substring. But no query/alert specifically tracks phonetic validation failure rate across `grading_rewrite` type logs. This means the rate of phonetic-caused retries is unknown.

---

### What "Mandatory" Currently Means

| Layer | Behavior |
|-------|----------|
| Generation schema | Hard reject (Zod safeParse fails, triggers repair attempt) |
| Cache read | Normalize on output; malformed cache → skip cache, regenerate |
| Vocabulary cache | Strict — throws for malformed entries |
| UI display | `col.phonetic` rendered in `<span>` — if normalization produced `''`, renders empty |

The contract is: **reject at generation time; normalize at read time**. This is correct. The gap is that normalization doesn't validate IPA content.

---

### Recommended Expansion (ranked by impact)

#### P1 — Add IPA character allowlist validation (MEDIUM impact, LOW effort)
**File:** `packages/contracts/src/phonetic-contracts.ts`

Add a refine step after the existing refine that checks the core contains at least one IPA-specific character (ə ɪ æ ɒ ɔ ʊ ʃ tʃ ð θ ŋ ˈ ˌ ː etc.) OR digits are absent (excludes `/kuhm-PEHRZ/`):

```typescript
.refine(
  (value) => !/[A-Z]{2,}|[A-Za-z]+-[A-Z]+/.test(value),
  'Phonetic looks like English respelling (ALL-CAPS or hyphenated-CAPS not allowed)'
)
```

This catches the most common English respelling patterns without requiring a full IPA character set.

#### P2 — Inject phonetic repair instruction when schema rejects phonetic field (LOW effort)
**File:** `apps/api/src/grading/grading-rewrite-prompt-builder.ts`

Similar to R1, when `repairIssues` contains `topicCollocations.N.phonetic`, inject: "Fix all phonetic values: each must be `/IPA notation/` using IPA symbols only (ə ɪ æ ˈ ˌ etc.), never English respelling."

#### P3 — Add phonetic failure counter to AI usage log aggregation (LOW effort)
No code change required. Document a MongoDB aggregation query in `plans/scripts/`:

```js
db.ai_usage_logs.aggregate([
  { $match: { type: 'grading_rewrite', validationOutcome: 'invalid' } },
  { $project: { isPhonetic: { $regexMatch: { input: '$error', regex: /phonetic/ } } } },
  { $group: { _id: '$isPhonetic', count: { $sum: 1 } } }
])
```

---

## Summary Table

| ID | Topic | Issue | Impact | Effort | Recommended Action |
|----|-------|-------|--------|--------|--------------------|
| R1 | Rewrite | Collocation mismatch gets no repair guidance | HIGH | LOW | Add collocation repair block to prompt |
| R2 | Rewrite | Token budget too tight (3000) | MEDIUM | LOW | Raise to 4000 |
| R3 | Rewrite | No failure type classification in logs | MEDIUM | LOW | Add structured error code to ai_usage_log |
| R4 | Rewrite | No server-side request timeout (can reach 130s) | MEDIUM | MEDIUM | Add 90s total timeout to service |
| R5 | Rewrite | All errors surface as generic 500 | MEDIUM | MEDIUM | Add retryable flag to error response |
| P1 | Phonetic | English respelling passes schema | MEDIUM | LOW | Add IPA allowlist refine |
| P2 | Phonetic | No phonetic-specific repair guidance | LOW | LOW | Inject phonetic repair instruction |
| P3 | Phonetic | No monitoring for phonetic failure rate | LOW | LOW | Add aggregation query/script |

---

## Open Questions

1. **Quota on failed rewrite**: Is releasing quota for failed rewrites (F6) acceptable scope? Currently intentional design but causes user frustration when 2 retries each consume quota before hitting the terminal error.
2. **gpt-4o-mini vs larger model for rewrite**: Is the default model `gpt-4o-mini` (from `OPENAI_MODEL` env)? If so, framework + collocation failure rate may be significantly lower with `gpt-4o`. What is the production model config?
3. **IPA allowlist scope**: Should the allowlist be a validation error (reject) or just a warning logged to monitoring? Rejection means cache misses regenerate, which may cause more failures during transition.
4. **Repair attempt logging granularity**: The `ai_usage_log` captures `attemptKind: 'initial' | 'repair'`. Is there a MongoDB index on `{type, validationOutcome, createdAt}` to make failure rate queries fast?
