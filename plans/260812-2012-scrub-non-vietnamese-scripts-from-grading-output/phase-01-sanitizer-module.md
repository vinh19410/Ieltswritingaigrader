---
phase: 1
title: "Sanitizer module + unit tests"
status: pending
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Sanitizer module + unit tests

## Overview

Build a small pure module that walks a `GeneratedGradingResponse` (parsed, schema-valid) and reports/removes glyphs whose Unicode script is neither Latin, Common (digits, punctuation), nor Inherited (combining marks). Learner-supplied input (essay + question) forms an allowlist of characters that are always permitted, so a legitimately non-Latin quote in the essay never triggers a false positive.

The module returns *two* results per call:
- `foreignFieldPaths: string[]` — dot paths of fields where non-allowed glyphs were found (for retry-vs-strip decision + logging).
- `sanitized: GeneratedGradingResponse` — deep-cloned copy with foreign glyphs stripped and orphan-punctuation cleanup applied.

The caller decides whether to *use* `sanitized` (final attempt) or *reject* based on `foreignFieldPaths` (non-final attempt). Deep clone means the input is never mutated.

## Requirements

- Functional
  - Detect any code point whose Unicode script is NOT in { Latin, Common, Inherited } and NOT present anywhere in learner input (essay `content` + `question`).
  - Traverse every string leaf in a `GeneratedGradingResponse` value — arrays, nested objects, `strengths[].text/upgradeHint`, `weaknesses[]`, `suggestions[].{problem,fix,explanation}`, `errors[].category`, `errors[].examples[].{text,correction,explanation,instructorGuidance,ieltsSuggestion,errorType}`, `paragraphFeedback[].{quote,comment,rewrite}`, `logicAnalysis[].{currentLogic,problem,recommendedLogic,flawType}`, `sentenceCorrections[].{original,problem,rewrite}`, `strengthsSummary[]`, `vocabularyEnhancements[].*`, `taskResponse/coherenceCohesion/lexicalResource/grammaticalRange.description`.
  - Cleanup after strip: replace `\s+([.,;:!?…])` with `$1`; collapse `\s{2,}` → single space; trim leading/trailing whitespace.
  - Return `foreignFieldPaths` as human-readable dot paths (e.g. `taskResponse.strengths[0].upgradeHint`) so the log line names what leaked.
- Non-functional
  - Pure, sync, no I/O, no logger dep — the caller logs.
  - No new npm dep. Use JS built-in `\p{Script=...}` regex (ES2018 Unicode property escapes; Node ≥ 22).
  - Deep clone input before writing (structured clone or manual — no mutation of caller's object).

## Architecture

New file: `apps/api/src/grading/grading-output-script-sanitizer.ts` (kebab-case, self-documenting).

Two exported symbols:
```ts
export type ScriptSanitizeResult = {
  foreignFieldPaths: string[];
  sanitized: GeneratedGradingResponse;
};

export function sanitizeGeneratedGradingResponse(
  response: GeneratedGradingResponse,
  learnerInput: { essay: string; question: string },
): ScriptSanitizeResult;
```

Internal helpers (not exported):
- `buildAllowedCodePointSet(essay, question): Set<number>` — walks input strings once, collects every code point whose script is NOT Latin/Common/Inherited. These are the essay-origin exemptions.
- `isForeign(codePoint, allowedForeignSet): boolean` — true when script ∉ {Latin, Common, Inherited} AND code point ∉ allowedForeignSet.
- `stripForeign(text, allowedForeignSet): string` — walks code points (not UTF-16 units), drops foreign ones, runs cleanup regex.
- `walkStrings(node, visit)` — recursive traversal yielding `(path, text)` for every string leaf; used both to build `foreignFieldPaths` and to rewrite via deep-clone assignment.

**Regex core:**
```
/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/gu
```
Runs on code points using `for...of` string iteration to avoid splitting surrogate pairs.

Data flow:
1. Compute `allowedForeignSet` from `essay + '\n' + question`.
2. Deep-clone response.
3. Walk clone strings; for each string, run `stripForeign`; if the result differs, record path and write the stripped value back.
4. Return `{ foreignFieldPaths, sanitized: clone }`.

## Related Code Files

- Create: `apps/api/src/grading/grading-output-script-sanitizer.ts`
- Create: `apps/api/src/grading/grading-output-script-sanitizer.test.ts`
- Reference (read only): `packages/contracts/src/grading-contracts.ts` (for `GeneratedGradingResponse` type import)

## Implementation Steps

1. Create the module skeleton with the two exported symbols and type imports from `@writebuddy/contracts`.
2. Implement `buildAllowedCodePointSet`: iterate `essay + '\n' + question` code points, add any whose Unicode script isn't Latin/Common/Inherited (single regex test per code point) to a `Set<number>`.
3. Implement `stripForeign` using a per-code-point loop (`for (const ch of text)`), skipping foreign chars, then the cleanup regex passes.
4. Implement `walkStrings` — recursive walker over `unknown` that visits objects and arrays and yields `(path, string)` for every string leaf. Path uses `key` for objects and `[index]` for arrays.
5. Implement `sanitizeGeneratedGradingResponse`: deep-clone (`structuredClone`), build allowed set, walk clone, rewrite strings, collect paths, return.
6. Write unit tests (see Success Criteria).

## Success Criteria

- [ ] Fixture `strengths[0].upgradeHint = "...của một bên בלבד."` with essay containing only Latin → `foreignFieldPaths = ['taskResponse.strengths[0].upgradeHint']`, sanitized text = `"...của một bên."` (period, no orphan space).
- [ ] Fixture where essay quotes "בלבד" and same string appears in a suggestion → `foreignFieldPaths = []`, sanitized === input structurally.
- [ ] Fixture with multiple leaks across `weaknesses[1]` and `errors[0].examples[0].explanation` → both paths reported; both cleaned.
- [ ] Empty string, missing optional arrays (`paragraphFeedback` undefined, `logicAnalysis` undefined) → no throw, no paths.
- [ ] `structuredClone`-based deep clone: mutating the returned `sanitized` does not mutate the input (assert by reference-comparing a nested array).
- [ ] Emoji (Script=Common / SO in some cases) and Vietnamese diacritics preserved (`á à ả ã ạ ă â đ ê ô ơ ư`).
- [ ] Cleanup regex idempotent: running strip on an already-clean string is a no-op.
- [ ] Typecheck passes; no eslint warnings.

## Risk Assessment

- **Risk:** `structuredClone` fails on unexpected non-cloneable value (functions). **Signal:** unit tests throw. **Response:** the input is a `z.infer<...>` of Zod object of strings/numbers/arrays — non-cloneable values cannot appear post-parse. If ever seen, fall back to `JSON.parse(JSON.stringify(x))`.
- **Risk:** `\p{Script=Common}` includes some CJK punctuation (fullwidth comma etc.) that a human might not want. **Signal:** sanitizer lets fullwidth punctuation through. **Response:** accept for this phase — leak we are fixing is Hebrew *letters*, not fullwidth punctuation; extending later is trivial.
- **Risk:** Emoji classification varies (many are `\p{Script=Common}`, some sequences use ZWJ). **Signal:** existing emoji in a grading result gets stripped. **Response:** grading prompts do not emit emoji today; if a future feature does, whitelist `\p{Extended_Pictographic}` at that time.
