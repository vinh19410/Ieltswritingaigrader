# Red-team: Failure Mode Analyst

Plan: `plans/260822-1543-feedback-context-admin-trace/`
Date: 2026-08-22
Roles: Fact Checker + Contract Verifier
Posture: Murphy — race, data loss, cascade, recovery, deploy, rollback

## Code Review Summary

### Scope
- Files: 3 phase docs + `plan.md`
- LOC: plan ~130, phase-01 ~180, phase-02 ~230, phase-03 ~160
- Focus: production failure of optional context IDs on existing `POST /feedback`
- Scout findings: Zod reject 400s whole body; web/API deploy clocks independent; trailing-slash normalize exists but helper spec ignores it; `decodeURIComponent` added with no catch; `wb_full_test_session` hydrates unbounded IDs; dual FAB mounts disagree on visibility; admin 404 bubbles to root error boundary

### Overall Assessment
Plan correctly keeps same endpoints/collection and optional fields. It still ships several ways to **lose the Góp ý itself**, **permanently lose the new IDs**, or **mis-trace** the user. Phase 1 tests lock in the worst 400. Phase 2 helper is a single gate over stale localStorage. Deploy/rollback story is inverted.

### Contract map (verified)

| Symbol | Callers |
|--------|---------|
| `FeedbackService.create` | `apps/api/src/feedback/feedback.controller.ts:30`; tests `feedback.service.test.ts` |
| `FeedbackService.listForAdmin` | `apps/api/src/admin/admin.controller.ts:51`; tests `feedback.service.test.ts:155,197` |
| `createFeedbackRequestSchema.safeParse` | controller `feedback.controller.ts:23`; client form **type+message only** `feedback-form-validation.ts:8-11` (does not parse `context`) |
| `fetchAdminFeedback` | `admin-feedback-inbox.tsx:27` — raw `res.json()`, no Zod (`api-client.ts:631-644`) |
| `AdminFeedbackInbox` | `apps/web/src/routes/admin/feedback.tsx:2,9` |
| `GlobalFeedbackFab` | `app-shell.tsx:82` (always); `_fullscreen.tsx:58` (gated) |

---

## Finding 1: Zod reject 1 ID field 400s the whole Góp ý POST
- **Severity:** Critical
- **Location:** Phase 1, sections "Requirements" + "Implementation Steps" 1/3/4
- **Flaw:** `feedbackIdSchema = z.string().trim().min(1).max(64)` lives inside `createFeedbackRequestSchema`. One oversize / blank-after-trim ID fails **the entire body**. Controller turns that into `BadRequestException`. Client `isFeedbackFormValid` never sends `context`, so the Submit button stays enabled. Phase 1 step 4 **requires a test that rejects length 65**. Phase 1 step 3 says "omit if empty or length > 64 — Zod should already reject" — those two clauses contradict. `normalizeContext` omit never runs: Zod fails first at `feedback.controller.ts:23-29`.
- **Failure scenario:** User writes 1000-char bug report on `/submit/<65+ char segment>` (errorComponent still mounts FAB in `_fullscreen`). Helper forgets omit on that path, **or** stale `wb_full_test_session` hydrates a long `task1Question.id` / `fullTestSessionId` (store hydrate has **no** max-length check). POST 400. Toast `feedback.error`. Message discarded. Recovery = none; retry with same ID keeps 400ing.
- **Evidence:**
  - `apps/api/src/feedback/feedback.controller.ts:23-29` — `safeParse` whole body → 400
  - `apps/web/src/app/feedback-form-validation.ts:8-11` — validates `{ type, message }` only
  - `apps/web/src/app/components/global-feedback-fab.tsx:57,83-92` — mutate after formValid; context not validated
  - `apps/web/src/app/app-flow-store.ts:173-191` — persist hydrate copies `id` / `fullTestSessionId` as any string
  - Phase 1 lines 29, 113, 142 — max 64 + "Zod should already reject" + "Reject ID length 65"
- **Suggested fix:** Per-field `.catch(undefined)` / preprocess drop invalid IDs **inside** `feedbackContextSchema` so `type`+`message` still persist. Do **not** add a contract test that 400s the parent request on a bad ID. Keep client `opaqueId` omit as first line of defense. Service copy stays allowlist-only.

---

## Finding 2: Deploy order inverted — FAB-before-API permanently drops IDs
- **Severity:** High
- **Location:** Phase 1 Risk table "Deploy schema without FAB"; plan.md Constraints "No migration, no backfill"
- **Flaw:** Plan fears API schema without FAB (safe: old client still sends 3 fields, all new keys optional). Real race is **web first**. Unknown keys on current `z.object` are **stripped**, not stored. No backfill → rows in the deploy window never get `screen`/IDs. Web is **manual static** (`docs/deployment-guide.md:33-38`). API is **separate** GH Action → VPS (`docs/deployment-guide.md:40-55`; only `deploy-api.yml` exists). "Ship phase 1+2 together" is a git wish, not a deploy atomic.
- **Failure scenario:** Merge PR. Operator uploads `apps/web/dist/` while `deploy-api.yml` still building. New FAB sends `screen`+IDs. Old API `feedbackContextSchema` (path/locale/appVersion only, `feedback-contracts.ts:11-15`) strips extras. `normalizeContext` (`feedback.service.ts:86-99`) copies 3 keys. User gets 201. Admin later sees path only. Cannot reconstruct. Rollback of web does not restore lost keys.
- **Evidence:**
  - `packages/contracts/src/feedback-contracts.ts:11-15` — current 3-field object (strip unknown)
  - `apps/api/src/feedback/feedback.service.ts:91-98` — copy path/locale/appVersion only
  - `docs/deployment-guide.md:33-55` — static web vs Docker API, independent clocks
  - Phase 1 risk row rates this Low×Low and mitigates the **opposite** order
- **Suggested fix:** Gate web publish on API `/version` that includes the widened schema, **or** accept ID-less rows in the window and document it. Do not treat "no crash" as "no data loss". Rollback note must say: already-stripped inserts are unrecoverable.

---

## Finding 3: Trailing slash → screen=`other`, IDs dropped (code already normalizes)
- **Severity:** High
- **Location:** Phase 2, "Ownership matrix" + "Screen mapping" (`pathname === "/results"` / `"/full-test/results"` / `"/questions"`)
- **Flaw:** Helper spec uses **exact** pathname equality for the routes that matter most (`results`, `full-test_results`, `questions`+tab). Submit/submissions use `split("/").filter(Boolean)` (slash-tolerant). Existing app already strips trailing slashes for sidebar: `getAppSectionFromPathname` does `pathname.replace(/\/+$/, "")` (`app-section-routes.ts:17`). Router has **no** `trailingSlash` config (`router.tsx:4`). Static host SPA fallback keeps `/results/` as-is (`deployment-guide.md:33-38`). Tests in phase 2 list matrix rows without a slash case.
- **Failure scenario:** User on `/results/` (bookmark, Caddy, paste). `pathname === "/results"` false → `screen: "other"`, no `hasGradingResult` gate, no `questionId`/`submissionId`. Same for `/questions/?tab=custom` (no `questionId=custom`) and `/full-test/results/`. Admin traces a results bug to `other` with empty chips. Submit `/submit/abc/` still gets URL id (segment parse) — **asymmetric by layout**.
- **Evidence:**
  - `apps/web/src/app/app-section-routes.ts:16-17` — trailing-slash normalize **already exists**
  - `apps/web/src/router.tsx:4` — `createRouter({ routeTree })` only
  - `apps/web/src/app/feedback-visibility.ts:10` — hide also exact `"/full-test"` (same landmine)
  - `apps/web/src/app/app-shell.tsx:23` — `pathname === "/questions"` exact
  - Phase 2 lines 107-115, 161-168 — exact pathname map
- **Suggested fix:** Normalize once (`replace(/\/+$/, "") || "/"`) **before** screen + ownership. Reuse `getAppSectionFromPathname` style, not invent a second exact-match table. Add `/results/`, `/questions/`, `/full-test/results/` to helper tests.

---

## Finding 4: `decodeURIComponent` throw aborts submit (new crash vs current FAB)
- **Severity:** High
- **Location:** Phase 2, "Ownership matrix" intro: `split("/").filter(Boolean)` + `decodeURIComponent`
- **Flaw:** Current FAB assigns `path: pathname` with no decode (`global-feedback-fab.tsx:87-90`). Plan **adds** `decodeURIComponent` with **zero** try/catch. `decodeURIComponent("%")`, `"%2"`, `"%ZZ"` throw `URIError`. If helper runs in `handleSubmit`, mutation never fires — no `onError` toast (`global-feedback-fab.tsx:68-70` only handles mutation errors). If helper runs during render (architecture sketch is ambiguous), FAB throw takes `_app` / `_fullscreen` with it; only root `errorComponent` exists (`__root.tsx:8-13`) → full-page reload CTA.
- **Failure scenario:** User opens `/submit/100%` or a crawler id containing `%`. Clicks Góp ý, types message, submits. Helper throws. Dialog stays open (or whole shell dies). Feedback never inserted. Retry loops. Message lost on reload.
- **Evidence:**
  - Phase 2 line 98 — "Parse pathname with `split("/").filter(Boolean)` + `decodeURIComponent`"
  - `apps/web/src/app/components/global-feedback-fab.tsx:80-92` — context built in submit; no try/catch
  - `apps/web/src/routes/__root.tsx:8-13` — only error boundary; reset = `window.location.reload()`
  - `apps/web/src/routes/_fullscreen/submit.$questionId.tsx:57` — IDs are URI-encoded in returnUrl; malformed leftovers possible
- **Suggested fix:** `try { decodeURIComponent(seg) } catch { omit id }`. Never let decode fail the POST. Prefer TanStack already-decoded `pathname` segments; do not double-decode.

---

## Finding 5: Stale `wb_full_test_session` is a process-lifetime leftover; helper is the only gate
- **Severity:** High
- **Location:** Phase 2 Ownership invariant; matrix row `/submit/abc` (leftover listed as `selectedQuestionId` only, **not** full-test pair)
- **Flaw:** Full Test session hydrates at **module load** from localStorage (`app-flow-store.ts:28,173-216`). `resetFlow` does **not** clear it (`:357-365`). UI reset is **only** `handleNewTest` → `resetFullTest` (`full-test-results.tsx:76-78`). `handleRetryTask2` (`:81-88`) navigates to `/submit/$questionId` **keeping** `task1Question` / `task2Question` / `fullTestSessionId`. FAB "may always pass slices" (phase 2 line 68). Phase 2 tests omit 65-char **URL** segment; they do **not** require omit on store slices. Combined with Finding 1: a corrupt long id in localStorage 400s every later Góp ý until clear.
- **Failure scenario A (mis-trace):** User finishes Full Test, does not click New Test, retries Task 2. On `/submit/<t2>` leftover pair still in store. Implementer reads matrix "URL wins" as questionId-only vs selectedQuestion and still copies `ft/t1/t2`. Admin thinks submit bug is a full-test session.
- **Failure scenario B (leak):** Same leftovers on `/checkout` or `/plans` (both `_fullscreen`, matrix lumps them with tracking). Miss one path in the switch → inbox shows `ft:` on a billing complaint.
- **Failure scenario C (400 loop):** Tampered/corrupt `wb_full_test_session` with 65-char ids hydrates forever. Every FAB POST 400s (Finding 1). User cannot send feedback from any screen.
- **Evidence:**
  - `apps/web/src/app/app-flow-store.ts:28,173-216,357-365` — persist key, hydrate, `resetFlow` leaves FT state
  - `apps/web/src/app/components/full-test-results.tsx:76-88` — only New Test resets; Task 2 retry keeps session
  - `apps/web/test/app-flow-store-full-test-session.test.ts:37-64` — hydrate from `wb_full_test_session` is intended
  - Phase 2 lines 14, 68, 102, 177 — leftover warning vs submit row not listing FT pair; 65-char test is URL-only
- **Suggested fix:** `opaqueId` **all** slices (URL + store). Matrix tests: `/submit/abc` with leftover FT pair → **no** `ft/t1/t2`; `/checkout` + `/plans` + `/tracking` same; 65-char **store** id omitted. Do not rely on FAB to filter.

---

## Finding 6: Dual FAB layouts — two mounts, two visibility policies, one fragile path table
- **Severity:** High
- **Location:** Phase 2 "Related Code Files" (do not modify `app-shell.tsx` / `_fullscreen.tsx`); plan architecture sketch
- **Flaw:** Same component, two parents:
  1. `_app` `AppShell` **always** mounts FAB (`app-shell.tsx:82`) — no `shouldShowGlobalFeedbackFab`
  2. `_fullscreen` mounts FAB **only** if hide rule passes (`_fullscreen.tsx:16-25,58`) using `useRouterState` pathname, **not** `useLocation`
  Screen map is exact-string. Submit/full-test-results live in fullscreen; results/questions/submissions live in AppShell. Trailing-slash (Finding 3) then behaves **differently per layout**: `/submit/abc/` still extracts id; `/results/` drops ids. Phase 2 tests are pure helper — they never mount either layout. Hide rule itself is exact `"/full-test"` (`feedback-visibility.ts:10`); `/full-test/` **shows FAB during a timed test** (existing), and helper would tag `other`. Plan forbids changing hide rule **and** forbids touching the two layouts, so helper must be slash-safe on its own — spec is not.
- **Failure scenario:** QA tests `/results` (AppShell) and `/submit/abc` (fullscreen) without slashes. Production user hits `/results/` (AppShell) → no chips. User hits `/full-test/` with active pair (fullscreen) → hide fails, FAB appears mid-exam, context `other`. Two FAB instances also mean dialog state dies on layout switch (`/submit` → `/results`): user types on submit, navigation unmounts fullscreen FAB, AppShell FAB is a new instance, draft gone — amplified because phase 2 now makes "which screen" depend on the **post-nav** instance.
- **Evidence:**
  - `apps/web/src/app/app-shell.tsx:82` — unconditional FAB
  - `apps/web/src/routes/_fullscreen.tsx:16-25,58` — `useRouterState` + gated FAB
  - `apps/web/src/app/feedback-visibility.ts:5-13` — exact `/full-test` hide
  - `apps/web/test/feedback-visibility.test.ts:22-29` — no trailing-slash case
  - Phase 2 lines 154, 189-198 — "do not modify" layouts; wire only inside FAB via `useLocation`
- **Suggested fix:** Path normalize inside helper (Finding 3) so both mounts agree. Add tests with `/results/` and `/full-test/results/`. Capture pathname **on dialog open** if context should describe the screen the user started from. Do not add a second FAB wiring path.

---

## Finding 7: Admin `s:` chip 404 takes down the whole admin shell
- **Severity:** High
- **Location:** Phase 3 Deep-link; Risk table "Deep-link 404 … Low×Low | Keep link"
- **Flaw:** Chip `Link`s to `/admin/users/$userId/submissions/$submissionId` with `item.userId` + `context.submissionId`. Route uses `useSuspenseQuery` (`users.$userId.submissions.$submissionId.tsx:12-15`) with `retry: false`. `getSubmissionForUser` throws `NotFoundException` on invalid ObjectId **or** wrong user (`submission-query-helpers.ts:76-86`). Admin route has **no** `errorComponent`. Only root (`__root.tsx:8-13`) → `ErrorBoundaryFallback` + `window.location.reload()`. Inbox unmounted. Phase 3 risk treats this as a copyable 404 page. It is a **full-app crash**.
- **Failure scenario:** Unsigned grade still put a non-ObjectId / stale `submissionId` in context (phase 2 allows `gradingSubmissionId` optional). Admin clicks `s:`. Suspense query throws. Entire `/admin/*` replaced by generic error. Reload. Inbox page 1, scroll lost. Repeat for every bogus row. Combined with stale-store leftover (Finding 5) this is not rare if helper attaches a store id that is not that user's essay.
- **Evidence:**
  - `apps/web/src/routes/admin/users.$userId.submissions.$submissionId.tsx:6-15` — no errorComponent, suspense fetch
  - `apps/api/src/submissions/submission-query-helpers.ts:76-86` — invalid id / mismatch → NotFoundException
  - `apps/api/src/admin/admin.controller.ts:94-99` — admin GET delegates to same helper
  - `apps/web/src/routes/__root.tsx:8-13` — reset = full reload
  - Phase 3 lines 75-89, 156 — link snippet; 404 rated Low
- **Suggested fix:** Keep the link (locked). Add route-level `errorComponent` that stays inside AdminShell (back to inbox). Optionally skip `href` when `submissionId` fails `ObjectId.isValid` (24-hex) — still show `s:` + `title`. Do **not** add a new endpoint.

---

## Finding 8: `hasGradingResult` missing from published helper signature
- **Severity:** Medium
- **Location:** Phase 2 "Helper signature" vs matrix row `/results` + "locked" FAB snippet
- **Flaw:** Type block (phase 2 lines 77-91) has **no** `hasGradingResult`. Later prose (109, 117-135) **locks** it so `/results` without `submissionId` still sends `questionId`. Unsigned persist is real: `gradingResponseSchema.submissionId` is **optional** (`grading-contracts.ts:329`). `GradingResult` omits essay only (`app-flow-store.ts:15,78-80`) — `submissionId` can be missing while `gradingResult` is non-null. Implementer following the type block first will drop `questionId` on the exact page this plan exists to trace.
- **Failure scenario:** Persist failed / guest-shaped response. User on `/results` files Góp ý about the score overlay. Helper sees no `gradingSubmissionId`, no `hasGradingResult` in the type, omits `questionId`. Admin gets `screen=results` + path, no `q:`. Trace goal of Goal 2/3 missed. Phase 2 success criteria still "pass" if tests follow the incomplete type.
- **Evidence:**
  - Phase 2 lines 77-91 vs 109, 117-135 — signature vs later lock
  - `packages/contracts/src/grading-contracts.ts:329` — `submissionId` optional
  - `apps/web/src/app/app-flow-store.ts:15,78-80` — omit essay, keep optional submissionId
  - `apps/web/src/routes/_app/results.tsx:23-28` — page renders iff `gradingResult` truthy, not iff `submissionId`
- **Suggested fix:** Put `hasGradingResult: boolean` in the **canonical** input type. Tests: `hasGradingResult: true`, `gradingSubmissionId: null`, `selectedQuestionId: "abc"` → `questionId=abc`, no `submissionId`. Delete the hedging paragraph ("Pass a boolean? Simpler: …").

---

## Finding 9: Phase 1 "defense in depth" is dead code after Zod fail
- **Severity:** Medium
- **Location:** Phase 1 step 3 `normalizeContext` + step 5 service test `as never` banned keys
- **Flaw:** After `safeParse`, banned keys are already stripped by Zod. Service test that passes `questionTitle` via `as never` on **typed** `CreateFeedbackRequest` does not simulate controller input — controller never calls `create` with unparsed bodies (`feedback.controller.ts:23-30`). `as never` bypasses the only gate that would see raw JSON. Rollback: "extra Mongo keys inert" is true for GET (`listForAdmin` maps `row.context ?? {}` with no output Zod, `feedback.service.ts:69`; `fetchAdminFeedback` no parse, `api-client.ts:631-644`) — so a buggy spread that **did** persist title/essay would **leak to admin JSON** even after a schema revert. The test as specified does not catch that if implementer spreads `data.context` **before** parse (they cannot — parse is in the controller). The real hole is Finding 1: invalid **allowlisted** keys 400 instead of drop.
- **Failure scenario:** Engineer "fixes" 400s by spreading parsed context plus raw extras, or moves normalize before parse. Banned-key test still green (`as never` on already-typed object has no extras). Prompt/title land in Mongo and admin inbox JSON. Privacy constraint (plan.md line 33, issue #50) broken. No migration to strip.
- **Evidence:**
  - `apps/api/src/feedback/feedback.controller.ts:23-30` — parse then `create(parsed.data)`
  - `apps/api/src/feedback/feedback.service.ts:63-69,86-99` — list passthrough; copy 3 keys; no spread today
  - `apps/web/src/app/api-client.ts:631-644` — admin GET not Zod-parsed
  - Phase 1 lines 113, 149-151, 180 — omit-vs-reject; `as never` test; rollback "inert"
- **Suggested fix:** Service test must call the **same** path as prod: `createFeedbackRequestSchema.parse(raw)` then `create`. Assert banned keys absent. Treat invalid allowlisted IDs as omit (Finding 1), not 400.

---

### Edge Cases Found by Scout
- `/submit` errorComponent keeps parent FAB — oversize param can still POST
- Task 2 retry is a first-class leftover-FT path on `/submit`
- `resetFlow` ≠ `resetFullTest`
- Admin GET already forwards unknown Mongo context keys (no output schema)
- Root error boundary reset is `location.reload()`, not `history.back()`

### Positive Observations
- Same `POST /feedback` / `GET /admin/feedback` / collection is the right constraint.
- `listForAdmin` already `context: row.context ?? {}` — extra optional keys will not 500 the inbox.
- Ownership-inside-helper (not per-route FAB) is the correct anti-leak shape **if** slash + decode + opaqueId are actually specified.

### Recommended Actions
1. Invalid ID / screen → drop field, never 400 the Góp ý body. Delete "reject length 65" as a **request**-level test.
2. Normalize trailing slashes before screen/ownership. Test `/results/` and `/full-test/results/`.
3. `decodeURIComponent` in try/catch; omit on throw.
4. `opaqueId` on URL **and** store slices; test FT leftovers on `/submit`, `/checkout`, `/plans`.
5. Put `hasGradingResult` in the helper type. Align phase 2 signature with the later lock.
6. Admin submission route: local errorComponent. Do not rely on root reload.
7. Deploy: web after API, or accept ID-less rows; document no-backfill window. Fix the risk table (FAB-first is the lossy order).

### Metrics
- Type Coverage: n/a (plan review)
- Test Coverage: n/a
- Linting Issues: n/a
- Plan claims checked: 18 cited paths. Verified against repo: all listed path:line hits exist. Behavioral claims that **fail**: deploy-order mitigation; Zod omit-vs-reject; helper signature completeness; 404 cost; slash handling.

### Unresolved Questions
- Does production static host currently emit trailing slashes? No `trailingSlash` in router; Caddy/SPA fallback **can**. Treat as reachable.
- Will phase 1+2+3 land in one SHA on **both** pipelines? No workflow evidence they will.

---

Status: DONE
Summary: Plan keeps the right endpoints but locks a 400 that drops the whole Góp ý, ignores the real FAB-before-API data-loss deploy race, and specifies a helper that breaks on trailing slashes and decode throws while stale full-test localStorage is the only leftover source.
Concerns/Blockers: Do not implement phase 1 "reject ID length 65" on the parent request schema. Fix Findings 1–4 before coding.
