---
phase: 2
title: "Client context collector and FAB"
status: pending
priority: P2
effort: 2.5h
dependencies: [1]
---

# Phase 2: Client context collector and FAB

## Overview

Add a **pure** `buildFeedbackContext` helper that derives `screen` + route-owned IDs from pathname + allowlisted tab + id slices. Wire `GlobalFeedbackFab` to send it. Do not use leaf `useParams`. Do not stringify `location.search`. Helper is the ownership gate so leftover Zustand / `wb_full_test_session` cannot leak onto tracking/profile/etc.

## Context links

- FAB submit payload: `apps/web/src/app/components/global-feedback-fab.tsx:80-92`
- Mounts: `apps/web/src/app/app-shell.tsx:82`, `apps/web/src/routes/_fullscreen.tsx:58`
- Tab allowlist: `apps/web/src/app/revision-flow.ts:47-58` (`parseQuestionsSearch` → `custom` \| `full-test` only)
- AppShell already reads `search.tab`: `app-shell.tsx:22-24` — reuse that allowlist, do not invent new tab values
- Store: `GradingResult = Omit<GradingResponse, "essay">` — `app-flow-store.ts:15,78-80`
- `submissionId` top-level: `packages/contracts/src/grading-contracts.ts:329` (available on `/results`)
- `questionId` is on `essay` (`grading-contracts.ts:55`) — **gone after omit**. On `/results` use `selectedQuestion.id` only if `gradingResult` present
- `resultQuestionSummary` has `prompt` — `app-flow-store.ts:19-25,86-107`. Never spread
- Custom titles useless: `custom-question-setup.tsx:94` `"Custom question"`, `EssaySubmission.tsx:290` `"Custom"`
- Visibility (do not change): `apps/web/src/app/feedback-visibility.ts`
- Visibility tests: `apps/web/test/feedback-visibility.test.ts`
- Web test glob already includes `test/*.test.ts`

## Requirements

- Functional:
  - Create `apps/web/src/app/feedback-context.ts` with pure `buildFeedbackContext`
  - Always keep `path` = pathname (no search/hash), `locale`, `appVersion`
  - Always set `screen` from the locked enum
  - Ownership invariant (anti-stale):
    1. URL contains id → URL wins (`/submit/:questionId`, `/submissions/:submissionId`)
    2. Store only when path owns it: `/results` if `gradingResult` present; `/full-test/results` if pair present
    3. Never copy `selectedQuestion` / persisted full-test session onto tracking, profile, leaderboard, plans, checkout, submissions list, questions bank tab
    4. `/questions?tab=custom` → `screen=custom`, `questionId="custom"`. Do not send leftover bank id
    5. `/questions?tab=full-test` → `screen=full_test_picker`. No question ids
  - Custom stays `questionId="custom"` (picker + `/submit/custom`)
  - FAB reads `useLocation()` pathname + search object → `parseQuestionsSearch`; pass only id **slices** into helper (not full `GradingResult`, not `selectedQuestion`, not `resultQuestionSummary`)
- Non-functional:
  - No leaf `useParams` in FAB or helper
  - Do not stringify `location.search`
  - Omit empty / >64-char ids (schema max 64)
  - FAB file stays under 200 lines (helper extraction)
  - Do not change hide rule; do not mount FAB on onboarding/admin

## Architecture

```
GlobalFeedbackFab
  useLocation() → pathname, search
  parseQuestionsSearch(search) → tab?: "custom" | "full-test"
  useAppFlowStore slices:
    gradingResult?.submissionId
    selectedQuestion?.id
    fullTestSessionId
    task1Question?.id
    task2Question?.id
  → buildFeedbackContext(input)   // PURE, ownership inside
  → submitFeedback({ ..., context })
```

Helper **ignores** leftover store values unless the path owns them. FAB may always pass slices.

### Helper signature

```ts
import type { FeedbackContext } from "@writebuddy/contracts"

export type FeedbackQuestionsTab = "custom" | "full-test"

export type BuildFeedbackContextInput = {
  pathname: string
  questionsTab?: FeedbackQuestionsTab
  locale: string
  appVersion: string
  /** True only when `gradingResult` is non-null on `/results`. Required boolean — do not infer from slices. */
  hasGradingResult: boolean
  /** Slice only — never pass full GradingResult (scores/rewrite). */
  gradingSubmissionId?: string | null
  selectedQuestionId?: string | null
  fullTestSessionId?: string | null
  task1QuestionId?: string | null
  task2QuestionId?: string | null
}

export function buildFeedbackContext(input: BuildFeedbackContextInput): FeedbackContext
```

Do **not** import `parseQuestionsSearch` into the helper. FAB parses tab via `parseQuestionsSearch(search as Record<string, unknown>)` and passes `questionsTab`. Keep helper free of router types.

`opaqueId(value)`: return the trimmed string only if it is a non-empty string of length 1..64. Treat `null`, `undefined`, non-string, `""`, and length >64 as omit. Never put `null` on the returned object — `JSON.stringify` keeps `"questionId": null` and Zod without `.nullish()` would 400; even with `.nullish()`, skip the key.

Normalize pathname before matching: `pathname.replace(/\/+$/, "") || "/"` — same as `getAppSectionFromPathname` (`app-section-routes.ts:17`). Then parse segments with `split("/").filter(Boolean)` + `safeDecode`.

`safeDecode(segment)`: `try { return decodeURIComponent(segment) } catch { return null }` (omit id). Do **not** let `decodeURIComponent` throw out of `handleSubmit`.

### Ownership matrix (implement + test exactly)

Parse **normalized** pathname with `split("/").filter(Boolean)` + `safeDecode`. URL ids only when segment count matches.

| pathname | questionsTab | store leftovers present? | screen | IDs |
|----------|--------------|--------------------------|--------|-----|
| `/questions` | undefined | selectedQuestionId + full-test pair | `questions` | none |
| `/questions` | `custom` | selectedQuestionId = bank id | `custom` | `questionId="custom"` (not bank) |
| `/questions` | `full-test` | task1/task2/session | `full_test_picker` | none |
| `/submit/abc` | — | selectedQuestionId=`other` **and** leftover ft/t1/t2/session | `submit` | `questionId=abc` only (URL wins; **no** ft/t1/t2) |
| `/submit/custom` | — | leftover pair | `submit` | `questionId=custom` only |
| `/submit/fallback-task1-housing` | — | — | `submit` | that id only |
| `/submit/abc/` | — | leftovers | `submit` | `questionId=abc` (trailing slash stripped) |
| `/results` | — | gradingSubmissionId + selectedQuestionId + full-test pair | `results` | `questionId` from selected; `submissionId` from grading slice; **no** ft/t1/t2 |
| `/results` | — | `hasGradingResult=true`, `gradingSubmissionId` missing, `selectedQuestionId` set | `results` | `questionId` only |
| `/results` | — | `hasGradingResult=false`, all slices present | `results` | none |
| `/submissions` | — | leftover question + session + pair | `submissions` | none |
| `/submissions/sid` | — | leftover question + leftover ft/t1/t2 | `submissions` | `submissionId=sid` only (no questionId from store, **no** ft/t1/t2) |
| `/full-test/results` | — | pair + session + selectedQuestion | `full_test_results` | ft + t1 + t2 if pair present; no selectedQuestion |
| `/full-test/results` | — | pair missing | `full_test_results` | no ids |
| `/tracking` `/profile` `/leaderboard` `/plans` `/checkout` `/full-test` | leftovers including `wb_full_test_session` | `other` | none |
| `/questions/` `/results/` | as matching rows above | same screen/IDs as unsashed twin | same |
| anything else | leftovers | `other` | none |

**Default-deny:** attach an ID only when that matrix cell lists it. Do not "copy every defined slice onto non-`other` screens". `/submit` and `/submissions/:id` in particular must ignore leftover `fullTestSessionId` / `task1QuestionId` / `task2QuestionId` (`resetFlow` does not clear them — `app-flow-store.ts:357-365`; Task 2 retry lands on `/submit/$id` — `full-test-results.tsx:81-88`).

**`/results` ownership (locked):** store only if `gradingResult` present. FAB:

```ts
const gradingResult = useAppFlowStore((s) => s.gradingResult)
buildFeedbackContext({
  pathname,
  questionsTab,
  locale: i18n.language,
  appVersion: __APP_VERSION__,
  hasGradingResult: Boolean(gradingResult),
  gradingSubmissionId: gradingResult?.submissionId ?? null,
  selectedQuestionId: gradingResult ? (selectedQuestionId ?? null) : null,
  fullTestSessionId,
  task1QuestionId,
  task2QuestionId,
})
```

Helper still must ignore `selectedQuestionId` unless normalized pathname is `/results` **and** `hasGradingResult === true`.

**`/full-test/results` pair:** present means both `task1QuestionId` and `task2QuestionId` non-empty. Attach those + `fullTestSessionId` only then. Do not attach `gradingSubmissionId` here (not in locked field set as the primary results id; full-test uses the pair).

**Tab applies only when normalized pathname is `/questions`.** Ignore `questionsTab` on other paths.

**Omit keys** that are empty. Do not send `questionId: undefined`.

**Banned output keys** (assert none exist): `prompt`, `title`, `essay`, `questionTitle`, `questionTask`, `questionType`, `tab`, `revise`, `search`, `query`, `hash`, `shareToken`, `checkoutTier`, `isCustom`.

## Related Code Files

- Create:
  - `apps/web/src/app/feedback-context.ts`
  - `apps/web/test/feedback-context.test.ts`
- Modify:
  - `apps/web/src/app/components/global-feedback-fab.tsx` — `useLocation` search + store slices + helper
- Delete: none

Do **not** modify `app-shell.tsx`, `_fullscreen.tsx`, `feedback-visibility.ts`, `app-flow-store.ts`, `revision-flow.ts` (import `parseQuestionsSearch` only).

## Implementation Steps

1. Add `feedback-context.ts` with `opaqueId` (`null`/non-string/empty/>64 → omit), `normalizePathname` (strip trailing `/`), `safeDecode`, screen map, **default-deny** ownership gates. Keep file focused; no React. No `parseQuestionsSearch` import.

2. Screen mapping:

   After `normalizePathname`:
   - `/questions` + tab `custom` → `custom`
   - `/questions` + tab `full-test` → `full_test_picker`
   - `/questions` else → `questions`
   - first segment `submit` + one id segment → `submit`
   - first segment `submissions` → `submissions` (list or detail)
   - pathname `/results` → `results`
   - pathname `/full-test/results` → `full_test_results`
   - else → `other`

3. URL id parse:

   - `/submit/:id` → `questionId` from segment (decode). Wins over store.
   - `/submissions/:id` → `submissionId` from segment. Do **not** add `questionId` from store.
   - `/submit` or `/submissions` with extra nested segments → still `screen` from first segment; only take id when exactly one id segment.

4. Write `apps/web/test/feedback-context.test.ts` covering **every row** of the ownership matrix, plus:

   - leftover store on `/tracking` produces `{ path, locale, appVersion, screen: "other" }` only
   - leftover `fullTestSessionId`+t1+t2 on `/submit/abc` and `/submissions/sid` → **no** ft/t1/t2
   - `/questions` + tab `custom` never emits leftover bank id
   - `/submit/abc` wins over `selectedQuestionId: "stale"`
   - `/results` with `hasGradingResult: true` + missing `gradingSubmissionId` still includes `questionId`
   - `/results` with `hasGradingResult: false` includes no ids even if slices passed
   - trailing slash `/results/` and `/questions/` match the unsashed rows
   - `opaqueId(null)` and `%` malformed segment omitted; helper does not throw
   - 65-char URL segment omitted; `createFeedbackRequestSchema.parse({ type, message, context: helperOutput })` succeeds
   - returned object has **no** `null` values (`JSON.stringify` must not contain `:null`)
   - `fallback-task1-housing` and `custom` accepted
   - helper must not read a search string
   - output has no banned keys — helper input type has no junk fields

5. Wire FAB (`global-feedback-fab.tsx:44-92`):

   ```ts
   const { pathname, search } = useLocation()
   const questionsTab = parseQuestionsSearch(
     search as Record<string, unknown>,
   ).tab // already "custom" | "full-test" | undefined
   ```

   Select store fields individually (not the whole store). Pass slices as above. Replace the inline `{ path, locale, appVersion }` object with `buildFeedbackContext(...)`.

   Do **not** pass `resultQuestionSummary`. Do **not** pass full `gradingResult`.

6. Run:

```bash
pnpm --filter @writebuddy/web exec node --import tsx --test test/feedback-context.test.ts test/feedback-visibility.test.ts test/feedback-form-validation.test.ts
pnpm --filter @writebuddy/web typecheck
```

## Success Criteria

- [ ] Helper is pure; no `useParams`; no `location.search` string.
- [ ] Ownership matrix tests all pass, including stale-store rows.
- [ ] `/results` can send `submissionId` from grading slice (top-level field).
- [ ] Custom picker sends `questionId="custom"`, never leftover bank id.
- [ ] FAB still hidden only on active `/full-test` (existing visibility tests).
- [ ] No prompt/title/essay in context payload.

## Risk Assessment

| Risk | L×I | Mitigation | Signal it broke | Pre-decided response |
|------|-----|------------|-----------------|----------------------|
| Stale Zustand / `wb_full_test_session` attaches IDs on tracking/profile/plans **or** `/submit` after Task 2 retry | High×High | Default-deny inside helper; FAB may pass leftovers | Inbox (or helper test) shows `ft:` on `/submit/abc` or `q:` on `/tracking` | Fix helper gates; do not add per-route exceptions in FAB |
| `null` slices 400 the POST | High×High | `opaqueId` omits null; schema `.nullish()` | Toast error on `/full-test/results` with `fullTestSessionId: null` | Never emit null keys |
| `decodeURIComponent` throw | Med×High | `safeDecode` try/catch | Submit crashes instead of toast | Catch → omit id |
| Trailing slash drops IDs | Med×Med | `normalizePathname` | `/results/` → `screen=other`, no chips | Strip slash first |
| Passing full `GradingResult` leaks scores into JSON | Med×High | Input is `gradingSubmissionId` string only | Payload contains `overallBand` / `errors` | Stop passing object; keep string slice |
| Spreading `resultQuestionSummary` (contains `prompt`) | Med×High | Never pass it; banned-key test | Context has `prompt`/`title` | Remove; use `selectedQuestionId` only |
| Leaf `useParams` in FAB (breaks on layout, not leaf) | Med×Med | Parse pathname in helper | FAB on AppShell cannot see submit params | Keep pathname parse |
| Stringifying `search` reintroduces `?token=` | Med×High | `parseQuestionsSearch` on search object only | Context.path or extra field contains `?` | Do not send search string; server still strips path |
| `/results` without `submissionId` (unsigned / failed persist) | Low×Low | Optional field; still send `questionId` if `hasGradingResult` | Chip missing `s:` | Accept; questionId + path still trace |

Rollback: revert FAB context object to `{ path, locale, appVersion }`; delete helper + tests. Phase 1 schema remains compatible (optional fields unused).
