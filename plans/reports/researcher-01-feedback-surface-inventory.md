# FAB "Góp ý" — inventory surface + ID trace

Date: 2026-08-22
Scope: authenticated product surfaces where global FAB can appear; IDs admin can use to map "screen + exercise".
Sources: `global-feedback-fab.tsx`, `feedback-visibility.ts`, `app-shell.tsx`, `_fullscreen.tsx`, listed routes, `app-flow-store.ts`, `revision-flow.ts`, `packages/contracts/src/feedback-contracts.ts`, `apps/api/src/feedback/feedback.service.ts`.
Drills: **not** a live product surface. "Bài tập" = writing question / custom checker / full-test pair / saved submission.

## 1. Mount + visibility (verified)

FAB mounts in **exactly 2 layouts**:

| Layout | File | Visibility |
|---|---|---|
| `_app` | `apps/web/src/app/app-shell.tsx:82` | always render `GlobalFeedbackFab` |
| `_fullscreen` | `apps/web/src/routes/_fullscreen.tsx:22-58` | `shouldShowGlobalFeedbackFab` |

Hide rule (`feedback-visibility.ts`): **only** `pathname === "/full-test" && hasFullTestQuestions` (`task1Question && task2Question` in store). `/full-test/results` still shows FAB. Test: `apps/web/test/feedback-visibility.test.ts`.

Grep: `GlobalFeedbackFab` **not** in admin, onboarding, auth, share, landing, privacy/terms.

API persist (`feedback.service.ts`): strips query+hash from `context.path`. `/questions?tab=custom` stored as `/questions`.

## 2. Table: pathname → FAB → IDs → recommended context

Legend: FAB = visible to signed-in user on that layout. Store IDs = **currently in client state**, may be stale vs URL.

| pathname | FAB? | route params / search | store IDs available | recommended context fields |
|---|---|---|---|---|
| `/questions` | yes (`_app`) | search: `tab?` (`custom` / `full-test` / default), `revise?` | `selectedQuestion.id/title/task/type` (may be leftover); on full-test tab start: `task1Question.id`, `task2Question.id` | `screen=questions\|questions_custom\|questions_full_test`; `tab`; `revise`; **do not** attach leftover `selectedQuestion` unless tab=custom+revise |
| `/submit/:questionId` | yes (`_fullscreen`) | param `questionId` (UUID **or** `"custom"`); search `revise?`, `fullTestTask2Retry?` | standard: URL id + fetched question `id/title/task/type`; custom: store `selectedQuestion` iff `id==="custom"` else redirect | `screen=submit\|submit_custom\|submit_revise`; `questionId`; `questionTitle`; `questionTask`; `questionType`; `revise`; `fullTestTask2Retry`; `isCustom` |
| `/results` | yes (`_app`) | none | `selectedQuestion.id/title/task/type`; `resultQuestionSummary` (**title/task/type, no id**); `gradingResult` is **display** result — `essay` stripped so `questionId`/`prompt` gone | `screen=results`; `questionId` from `selectedQuestion.id` if matches current result; `questionTitle/task/type`; `isCustom`; `isRevision` if `previousGradingResult` set. **No submissionId in store after strip** |
| `/submissions` | yes (`_app`) | none (page in component state) | leftover `selectedQuestion*` (stale) | `screen=submissions_list` only. Do **not** send store question |
| `/submissions/:submissionId` | yes (`_app`) | param `submissionId` | query detail: `id`, `questionId?` (history contract); leftover store | `screen=submission_detail`; `submissionId` (URL); `questionId` from **detail query**, not store |
| `/tracking` | yes (`_app`) | none | leftover store | `screen=tracking` only |
| `/leaderboard` | yes (`_app`) | none (tab/period/task/page local) | leftover store | `screen=leaderboard` only. Optional UI filters are not exercise IDs |
| `/profile` | yes (`_app`) | none | leftover store | `screen=profile` only |
| `/full-test` | **no** if session questions in store; **yes** if store empty (redirects to `/questions?tab=full-test`) | none | `task1Question.id/title/task`, `task2Question.id/title/task`, `fullTestSessionId` | N/A while hidden. If flash-visible: `screen=full_test_session`; `fullTestSessionId`; `task1QuestionId`; `task2QuestionId` |
| `/full-test/results` | yes (`_fullscreen`) | none | `task1Question.id/title`, `task2Question.id/title`, `fullTestSessionId`; display results (essay stripped) | `screen=full_test_results`; `fullTestSessionId`; `task1QuestionId`; `task2QuestionId`; titles/tasks. No submission IDs in display result |
| `/plans` | yes (`_fullscreen`) | none | leftover store | `screen=plans` only |
| `/checkout` | yes (`_fullscreen`) | search `tier`, `period` | leftover store; local `order` | `screen=checkout`; `tier`; `period`. Not an exercise. Do not send question store |

### Surfaces with **no FAB** (not in `_app` / `_fullscreen`)

| pathname | FAB? | note |
|---|---|---|
| `/` landing | no | public |
| `/sign-in` `/sign-up` `/sso-callback` | no | `_auth` |
| `/onboarding` | no | separate layout; authenticated funnel, no FAB |
| `/admin` `/admin/feedback` `/admin/questions/:id` `/admin/users/:id` … | no | ops console; inbox already on `/admin/feedback` |
| `/shared/:shareToken` | no | public share; `shareToken` must **not** be collected as exercise id via FAB (no FAB anyway) |
| `/privacy` `/terms` | no | legal |

Quota-blocked submit still lives on `/submit/:questionId` → FAB **yes**.

## 3. What FAB sends today

`GlobalFeedbackFab` (`global-feedback-fab.tsx` handleSubmit):

```
{ type, message, allowContact, context: { path: pathname, locale, appVersion } }
```

- `path` = TanStack `useLocation().pathname` **only** — no search, no params parsed into fields.
- Contract allowlist (`feedbackContextSchema`): `path | locale | appVersion`. Extra keys would fail Zod unless schema widened.
- Server (`feedback.service.ts`): keep path sans `?`/`#`; derive `userId`/`createdAt`. Never stores essay text.
- User-typed `message` can contain anything; product must not auto-attach essay/prompt/uploads/grading payload.

Admin today can answer "which path + which user + app version", **not** "which question / submission / full-test pair".

## 4. Gaps vs admin-trace (screen + exercise)

| Gap | Why it hurts |
|---|---|
| Pathname collides | `/questions` = library / custom checker / full-test picker. Server strips `?tab=`. |
| Submit id in path, not structured | `/submit/abc` vs `/submit/custom` is parseable from path, but `revise` + `fullTestTask2Retry` are search → dropped. |
| `/results` has **zero** URL id | Exercise only in store; `resultQuestionSummary` has title but **no questionId**. `gradingResult` dropped `essay` (and thus `questionId` / likely `submissionId`). |
| `/full-test/results` has **zero** URL id | Pair only in store (`task1Question`/`task2Question`/`fullTestSessionId`). |
| Custom `questionId="custom"` | Path cannot distinguish which custom prompt. Title in store is the only safe differentiator (not prompt). |
| Stale store | `selectedQuestion` survives navigation to tracking/profile/leaderboard/plans. Blindly sending store ids mis-attributes bugs. |
| No `submissionId` on results | History detail has it in URL; live results flow does not keep it in display store. |
| Dual FAB instances | `_app` vs `_fullscreen` are exclusive layouts; no double-mount. Fine. |
| Active full-test hide | Correct; bugs during timed session cannot be reported until results (or after abort). Acceptable. |

## 5. Recommended ID allowlist (IDs/titles only)

Widen `feedbackContextSchema` with **optional** fields. Client fills **only if current route owns them**. Never send prompt, `imageUrl`, essay content, sections, grading JSON, uploads, `shareToken`.

| Field | Source | When |
|---|---|---|
| `path` | `useLocation().pathname` | always (keep) |
| `locale` | i18n | always (keep) |
| `appVersion` | `__APP_VERSION__` | always (keep) |
| `screen` | derived enum from pathname + `questions.tab` + submit flags | always; **primary** admin facet after path collision |
| `tab` | `/questions` search `tab` | questions only |
| `questionId` | submit param **or** `selectedQuestion.id` if route-owned **or** submission detail `questionId` | submit / results (if store matches) / submission detail |
| `isCustom` | `questionId === "custom"` | submit/results custom |
| `questionTitle` | `selectedQuestion.title` or fetched question title or history title | same as questionId; **not** prompt |
| `questionTask` | `task1` / `task2` | when question known |
| `questionType` | question type string | when question known |
| `revise` | submit/questions search | revision flow |
| `fullTestTask2Retry` | submit search | T2 retry from full-test results |
| `submissionId` | **URL param only** on `/submissions/:id` | detail. Do not invent from stripped grading result |
| `fullTestSessionId` | store `fullTestSessionId` | `/full-test/results` (and hidden session) |
| `task1QuestionId` | store `task1Question.id` | full-test results |
| `task2QuestionId` | store `task2Question.id` | full-test results |
| `task1QuestionTitle` / `task2QuestionTitle` | store titles | full-test results |
| `checkoutTier` / `checkoutPeriod` | checkout search | `/checkout` only |

**Screen enum (suggested):**
`questions`, `questions_custom`, `questions_full_test`, `submit`, `submit_custom`, `submit_revise`, `results`, `submissions_list`, `submission_detail`, `tracking`, `leaderboard`, `profile`, `full_test_session` (rarely visible), `full_test_results`, `plans`, `checkout`.

**Ownership rule (anti-stale):** attach exercise ids only when:

1. URL contains them (`/submit/:questionId`, `/submissions/:submissionId`), or
2. Path is `/results` **and** `selectedQuestion` is non-null (results route already redirects if no result), or
3. Path is `/full-test/results` **and** `task1Question`/`task2Question` present.

Never copy `selectedQuestion` onto `/tracking|/profile|/leaderboard|/plans|/checkout|/submissions`.

## 6. Edge cases

**Custom (`id="custom"`).** URL `/submit/custom`. Store must hold `selectedQuestion.id==="custom"` or route bounces to `/questions?tab=custom`. Admin cannot look up a catalog row. Send `isCustom=true` + `questionTitle` + `questionTask` + `questionType`. Do **not** send `prompt` / `imageUrl`. Revise-custom lives on `/questions?tab=custom&revise=true` (not submit) — path collision unless `screen=questions_custom` + `revise`.

**Stale store vs URL.** Zustand flow store is global. After a graded essay, `selectedQuestion` remains while user opens history/tracking/profile. URL is source of truth on submit/submission-detail. Results/full-test-results have no URL ids — store **is** the truth **on those paths only**. Persist full-test session in `localStorage` (`wb_full_test_session`) can outlive UI; still only attach on full-test routes.

**Share page `/shared/:shareToken`.** No FAB. Do not add. Token is a capability URL, not an exercise id for bug reports.

**Admin pages.** No FAB. Admins use `/admin/feedback` inbox. Do not mount product FAB in ops console (noise + wrong user context).

**Onboarding.** Authenticated, no FAB. If a bug happens there, today it cannot be reported via Góp ý. Out of current product-FAB scope unless explicitly added later with `screen=onboarding` and no exercise ids.

**Auth / landing / legal.** No FAB. Correct.

**Active `/full-test`.** FAB hidden by design. User can report after `/full-test/results` (has question pair + `fullTestSessionId`). Brief show if store empty (`hasFullTestQuestions=false`) then redirect — ignore.

**`/results` missing submissionId.** Display store strips `essay`; `submissionId` on grading contract is optional on response root (`grading-contracts.ts`). Confirm before promising it — do not send essay payload to recover it. Prefer URL on history detail.

**Checkout/plans.** FAB visible; not exercises. Keep screen-only (+ tier/period on checkout).

## Ranked recommendation

1. **Do this:** add `screen` + route-owned IDs/titles allowlist above. Smallest change that makes admin-trace work. Keep existing `path/locale/appVersion`.
2. **Do not:** dump whole store, search string, prompt, essay, grading, or `shareToken`.
3. **Defer:** recovering `submissionId` on `/results` until grading display store keeps a top-level id (separate change). History detail already has URL id.

## Limitations

- Did not re-read full `_app.tsx` / onboarding / admin layout bodies (truncated). FAB mount conclusion is from **grep**: only `app-shell.tsx` + `_fullscreen.tsx`.
- Did not confirm whether `gradingResult` still has top-level `submissionId` after `essay` omit — treat as **unavailable** until verified in `GradingResponse` shape.
- Tracking UI internals not fully read; no URL exercise id observed.
- No runtime check of admin inbox UI columns (assumed they render `context` as stored).

## Unresolved questions

1. Should `/results` grow a `submissionId` in display store / URL so grading-experience bugs link to the saved row?
2. For custom questions, is `title` (user-provided?) stable enough for admin, or do we need a client-generated `customQuestionFingerprint` that is **not** the prompt text?
3. Product: allow FAB during active full-test after all, or keep hide (current, tested)?

Status: DONE
Summary: FAB lives on `_app` + `_fullscreen` (hidden only during active `/full-test`). Today context is path/locale/appVersion only; admin cannot see which exercise. Recommend allowlisted `screen` + route-owned question/submission/full-test IDs and titles, never prompt/essay.
Concerns/Blockers: `/results` and `/full-test/results` have no URL ids; custom id is always `"custom"`; store is stale off-flow. Schema must be widened before client can send new fields.
