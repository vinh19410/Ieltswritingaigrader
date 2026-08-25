# Red team: Security Adversary

Plan: `plans/260822-1543-feedback-context-admin-trace/`
Role: Fact Checker + Contract Verifier
Lens: attacker (auth bypass, injection, data exposure, privilege escalation, OWASP)
Date: 2026-08-22

## Scope

- Files: `plan.md`, `phase-01-start.md`, `phase-02-client-context-collector-and-fab.md`, `phase-03-admin-inbox-chips.md`
- Focus: trust boundary of `POST /feedback` context IDs + admin deep-link
- Scout: ownership matrix is client-only; path strip does not apply to new ID fields; `GET /admin/feedback` does not re-parse context

## Overall Assessment

Plan treats FAB helper as security control. It is not. `POST /feedback` is AuthGuard only; body IDs are copied verbatim. Admin inbox then turns attacker `submissionId` into a privileged navigation. Path query/hash strip is the only privacy control and does not cover the five new strings. Privacy lock `shareToken` is unenforceable.

Fact-check of cited paths: claims in Validation Log match live code. Contract-caller inventory is complete (below). Findings are plan holes, not path typos.

---

## Finding 1: Ownership matrix is client-only — API persists attacker IDs as admin-trace truth

- **Severity:** High
- **Location:** Phase 1, section "Risk Assessment" (`Stale-store signal (server) n/a`); Phase 2, section "Overview" / "Architecture"
- **Flaw:** Plan states server "cannot invent IDs; it only copies client allowlist" and names `buildFeedbackContext` "the ownership gate". `FeedbackService.create` never checks that IDs belong to `userId` or match `path`. Any Bearer client bypasses FAB. `curl` with leftover/fake IDs is in-spec.
- **Failure scenario:** Authenticated attacker `POST /feedback` with `path:"/tracking"`, `screen:"results"`, `questionId`, `submissionId` (own or junk), `fullTestSessionId`, `task1QuestionId`, `task2QuestionId`. Admin inbox treats chips as where the user was. Tracking/profile/checkout "never attach leftover IDs" is a browser hope, not an API invariant.
- **Evidence:**
  - Auth only: `apps/api/src/feedback/feedback.controller.ts:15-16,20-30`
  - Copy, no ownership: `apps/api/src/feedback/feedback.service.ts:31-40,86-98`
  - FAB is one caller of `submitFeedback`: `apps/web/src/app/components/global-feedback-fab.tsx:59-91` and `apps/web/src/app/api-client.ts:583-590`
  - Phase 1 text: `phase-01-start.md` risk row "Stale-store signal (server) n/a"
- **Suggested fix:** Keep FAB helper for honest UI. On persist, drop IDs that fail a cheap ownership check using existing `getSubmissionForUser(db, userId, submissionId)` (`apps/api/src/submissions/submission-query-helpers.ts:71-83`) and `FullTestSessionService.findOwned` (`apps/api/src/grading/full-test-session.service.ts:52-56`). Omit unowned keys; do not 400 (avoid existence oracle). No new endpoint.

---

## Finding 2: Privacy strip applies only to `path` — new ID fields are covert channels for shareToken / query / hash

- **Severity:** High
- **Location:** Phase 1, `normalizeContext` snippet; Constraints "never persist ... raw query/hash, shareToken"; Phase 1 tests "Keep existing `?token=secret#panel`"
- **Flaw:** Only `context.path` runs `split(/[?#]/)[0]`. New fields are `z.string().trim().min(1).max(64)` with no denylist. Share tokens are 16-byte base64url (~22 chars), under 64. Codebase already treats shareToken in path as a capability secret (`maskSharedPathname`). Plan tests strip nested *keys* named `query`/`search`, not *values* that are tokens.
- **Failure scenario:** Attacker (or XSS on student origin) posts `questionId:"<shareToken>"` or `questionId:"x?token=secret"`, `path:"/results"`. Path strip passes. Token lands in Mongo `feedback.context` and in admin chip `title={fullId}`. Feedback dumps/backups become a share-token store. FAB hide-on-share does not matter; POST does not require the FAB.
- **Evidence:**
  - Strip is path-only: `apps/api/src/feedback/feedback.service.ts:91-94`
  - Test only path: `apps/api/src/feedback/feedback.service.test.ts:49-71`
  - Schema today has no ID charset: `packages/contracts/src/feedback-contracts.ts:11-15`
  - Token length fits: `packages/contracts/src/shared-submission-contracts.ts:79-86`
  - Existing hygiene: `apps/web/src/app/shared-analytics-hygiene.ts:1-16`
  - Shared page is not FAB-mounted (honest UI), still irrelevant to API: `apps/web/src/routes/shared.$shareToken.tsx:14-42`
- **Suggested fix:** Reject ID values containing `?`, `#`, `/`, whitespace, or `/shared/`. Charset `^[A-Za-z0-9_-]+$` still allows `custom` and `fallback-task1-housing` — this is not the forbidden ObjectId-only regex.

---

## Finding 3: Admin deep-link is attacker-driven privileged navigation

- **Severity:** High
- **Location:** Phase 3, section "Deep-link"; Risk "Deep-link 404 for unsaved / bogus id" marked Low×Low
- **Flaw:** Any non-empty `context.submissionId` becomes `Link` to `/admin/users/$userId/submissions/$submissionId`. `userId` is server-derived (good). `submissionId` is client-supplied (bad). Plan tells implementer not to special-case. `getSubmissionForUser` *does* scope by userId, so cross-user essay IDOR 404s — but admin is still forced through a URL the student chose. Poisoned chip + `useSuspenseQuery` throws; root error UI renders `error.message`.
- **Failure scenario:** Attacker puts a 24-hex of *another of their* essays, or 12-char `ObjectId.isValid` junk, or a victim id. Admin clicks `s:`. Own-essay swap: admin reads the wrong essay/prompt while believing it is the reported task (confused deputy). Victim id / junk: 404 → `ErrorBoundaryFallback` shows `Admin submission detail failed: 404`. Repeat at 60 req/min global throttle to phish/fatigue operators.
- **Evidence:**
  - Phase 3 Link uses `item.userId` + `item.context.submissionId`: `phase-03-admin-inbox-chips.md` Deep-link block; `item.userId` today: `apps/web/src/app/components/admin-feedback-inbox.tsx:125`
  - Admin GET loads full essay+prompt: `apps/api/src/admin/admin.controller.ts:94-99`; `apps/api/src/submissions/submission-query-helpers.ts:71-100`
  - Ownership 404 (not IDOR of victim essay): `apps/api/src/admin/admin-users.service.test.ts:554-559`
  - Detail fetch no Zod, throws on !ok: `apps/web/src/app/api-client.ts:699-709`
  - Suspense route: `apps/web/src/routes/admin/users.$userId.submissions.$submissionId.tsx:12-16`
  - Error UI dumps `error.message`: `apps/web/src/routes/__root.tsx:8-12`; `apps/web/src/app/components/error-boundary-fallback.tsx:17-18`
  - Throttle default 60/min: `apps/api/src/app.module.ts:41-45`; feedback controller does not `SkipThrottle` / extra guard
- **Suggested fix:** Do not link until persist-time ownership check (Finding 1) succeeded. Inbox: link only if `submissionId` is 24-hex; else plain chip. Catch detail 404 in the submission route instead of bubbling `error.message` to a full-screen fallback.

---

## Finding 4: One string schema for catalog IDs and Mongo lookup keys

- **Severity:** High
- **Location:** Phase 1, Requirements "Do not add ObjectId regex"; schema `feedbackIdSchema` shared across all five ID fields
- **Flaw:** `custom` / `fallback-task1-housing` justify skipping ObjectId regex on `questionId`. Plan applies that to `submissionId` and `fullTestSessionId`, which the rest of the API treats as Mongo ObjectIds. Deep-link and `findOwned` already call `ObjectId.isValid`. Loose `isValid` accepts 12-byte strings, not only 24-hex.
- **Failure scenario:** Attacker sends `submissionId:"abcdefghijkl"` (12 chars, valid ObjectId). Chip links. Admin navigates. Lookup uses `new ObjectId("abcdefghijkl")` against `essays._id`. Collision with a real essay of the same user is possible in principle; more likely 404 + error boundary (Finding 3). Same schema also lets `fullTestSessionId` carry a shareToken-shaped string (Finding 2).
- **Evidence:**
  - Fallback id (reason for no regex): `apps/web/src/app/components/writing-questions.ts:16-18`
  - Custom id: `apps/web/src/app/components/custom-question-setup.tsx:90-94`; `apps/web/src/app/components/EssaySubmission.tsx:290`
  - Submission lookup requires ObjectId: `apps/api/src/submissions/submission-query-helpers.ts:76-83`
  - Session id is `insertedId.toHexString()` and `findOwned` uses ObjectId: `apps/api/src/grading/full-test-session.service.ts:42-56`
  - Comment already calls guessed session ids a leak vector: `apps/api/src/grading/full-test-session.service.ts:52`
- **Suggested fix:** Split schemas. `questionId`/`task1QuestionId`/`task2QuestionId`: charset `^[A-Za-z0-9_-]{1,64}$`. `submissionId`/`fullTestSessionId`: 24-hex only. That is not "ObjectId regex on question ids".

---

## Finding 5: Admin list is a second trust boundary with no schema — extra keys ride to the browser

- **Severity:** Medium
- **Location:** Phase 1 Architecture "GET /admin/feedback"; Phase 3 "List fetch (no Zod parse, extra JSON fields already arrive)" treated as a feature
- **Flaw:** Write path: Zod strip + `normalizeContext` copy. Read path: `row.context ?? {}` then `res.json()`. `adminFeedbackItemSchema` is never applied on GET. Plan says one schema change covers GET *types* — not runtime. If a doc ever contains `essay`/`prompt` (buggy deploy, manual Mongo, future spread), admin SPA receives it. Phase 3 helper is safe only if it names allowlisted keys; `Object.entries(context)` would render banned fields. Tests do not cover list output stripping.
- **Failure scenario:** Phase 1 ships a spread-by-mistake `normalizeContext` (the plan's own High risk). Banned keys persist. Inbox fetch forwards them. A later chip helper iterating keys shows prompt/essay in admin DOM. Or a proxy/log of `/admin/feedback` captures them.
- **Evidence:**
  - Map raw Mongo context: `apps/api/src/feedback/feedback.service.ts:63-69`
  - Admin controller no parse of items: `apps/api/src/admin/admin.controller.ts:39-51`
  - Client no parse: `apps/web/src/app/api-client.ts:631-644`
  - Schema exists but unused on this path: `packages/contracts/src/feedback-contracts.ts:39-46`
  - Inbox already trusts `item.context.*` as text: `apps/web/src/app/components/admin-feedback-inbox.tsx:112-123`
- **Suggested fix:** `listForAdmin` run `feedbackContextSchema.parse` (or pick allowlisted keys) per row before return. Same schema, same endpoint. Phase 3 helper must name keys, not iterate.

---

## Finding 6: `decodeURIComponent` on URL segments is an unhandled throw + sanitizer bypass

- **Severity:** Medium
- **Location:** Phase 2, "Ownership matrix" / "URL id parse"
- **Flaw:** Helper `split("/").filter(Boolean)` + `decodeURIComponent` with no try/catch. `URIError` in `handleSubmit` aborts feedback (availability). Successful decode smuggles `/`, `?`, `#` into ID fields that never pass the path stripper. Router pathname is often already decoded; double-decode of `%252F` becomes `/`.
- **Failure scenario:** User on `/submit/100%` (or any malformed %) clicks Góp ý → uncaught `URIError`. Attacker crafts `/submit/%2Fshared%2F<token>` → `questionId:"/shared/<token>"` stored (Finding 2). FAB has no error boundary around submit.
- **Evidence:**
  - Current FAB submit has no decode: `apps/web/src/app/components/global-feedback-fab.tsx:80-92`
  - Path strip does not run on IDs: `apps/api/src/feedback/feedback.service.ts:91-97`
  - Phase 2 requires decode: `phase-02-client-context-collector-and-fab.md` "Parse pathname with `split("/").filter(Boolean)` + `decodeURIComponent`"
- **Suggested fix:** try/catch omit id on `URIError`. After decode, reject if value still has `/?#` or length > 64. Do not double-decode.

---

## Finding 7: ID charset allows control chars / RTL / HTML — stored in Mongo, shown in chips/`title`

- **Severity:** Medium
- **Location:** Phase 1 `feedbackIdSchema`; Phase 3 chip `title={fullId}` + `slice(0,8)`
- **Flaw:** `.trim().min(1).max(64)` keeps interior CR/LF/NUL/RTL (`U+202E`) / HTML. Inbox copy says messages are "plain text only"; chips are new attacker-controlled text. React text nodes escape HTML (no stored XSS in the planned Link/span). Remaining: visual spoof of truncated chips, log/CSV injection if context is later exported, `title` tooltip shows the full payload to the operator.
- **Failure scenario:** `questionId:"realid\u202Edi:q"` + `submissionId:"<img src=x onerror=alert(1)>"`. Admin sees reversed/truncated chip, copies `title` into another tool. Not XSS in React; still untrusted data on a privileged screen with no allowlist.
- **Evidence:**
  - Message is explicitly plain text; context is not: `apps/web/src/app/components/admin-feedback-inbox.tsx:38-40,103-107,112-123`
  - Planned title=full id: `phase-03-admin-inbox-chips.md` requirements "title attribute = full id"
  - No charset in proposed schema: `phase-01-start.md` `feedbackIdSchema = z.string().trim().min(1).max(64)`
- **Suggested fix:** Same charset as Finding 2/4. Do not put raw ID in `title` if it fails the charset (omit chip). Keep React text; do not use `dangerouslySetInnerHTML` / string `href`.

---

## Callers verified (Contract Verifier)

Do not "update all callers". Exact set:

### `feedbackContextSchema`

- Define + nest: `packages/contracts/src/feedback-contracts.ts:11-16` (also nested at `:23` and `:45`)
- No other production importer (grep `feedbackContextSchema` in `*.ts` / `*.tsx`).

### `createFeedbackRequestSchema`

1. `apps/api/src/feedback/feedback.controller.ts:10,23` — POST parse (do not change per plan)
2. `apps/web/src/app/feedback-form-validation.ts:1,8` — type+message only; does not send context
3. `packages/contracts/test/feedback-contracts.test.ts` — parse/strip/reject
4. `apps/web/test/feedback-form-validation.test.ts:3,28` — alignment with schema

Barrel already `export *`: `packages/contracts/src/index.ts:21`.

### `normalizeContext`

- `apps/api/src/feedback/feedback.service.ts:33` (call), `:86-99` (def)
- Tests go through `FeedbackService.create` only: `apps/api/src/feedback/feedback.service.test.ts`
- Production create path: controller only. `FeedbackModule` exports service; `AdminController` uses `listForAdmin` only (`apps/api/src/admin/admin.controller.ts:23,29-31,51`).

### `submitFeedback`

1. Define: `apps/web/src/app/api-client.ts:583`
2. FAB: `apps/web/src/app/components/global-feedback-fab.tsx:8,60`
- No other callers.

---

## Fact check (cited plan claims)

| Claim | Result |
|-------|--------|
| `feedbackContextSchema` 3 fields `:11-16` | OK |
| `normalizeContext` path strip `:86-99` | OK |
| FAB path/locale/version `:46,83-91` | OK |
| Inbox 6 cols + context cell `:87-125` | OK (`:125` is `userId`) |
| FAB mounts `app-shell.tsx:82`, `_fullscreen.tsx:58` | OK |
| `parseQuestionsSearch` `:47-58` | OK |
| `GradingResult = Omit<..., "essay">` `:15,78-80` | OK |
| `submissionId` top-level `grading-contracts.ts:329` | OK |
| `questionId` on essay `:55` | OK |
| Admin submission route `:7` | OK |
| Custom titles `:94` / EssaySubmission `:290` | OK |
| Fallback id `writing-questions.ts:18` | OK |
| `fetchAdminFeedback` no Zod `:631-644` | OK |
| `docs/system-architecture.md:56` lists 3 fields | OK |

No false path citations found.

---

## Edge Cases Found by Scout

- `POST /feedback` AuthGuard only; no AdminGuard, no resource ownership.
- `shouldShowGlobalFeedbackFab` hides only active `/full-test` (`apps/web/src/app/feedback-visibility.ts:9-13`); checkout/plans under `_fullscreen` still mount FAB (`apps/web/src/routes/_fullscreen/checkout.tsx:16`; `_fullscreen.tsx:58`). Helper must drop IDs; API will not.
- `wb_full_test_session` localStorage holds essay content next to IDs (`apps/web/src/app/app-flow-store.ts:30-40,173-191`). Slice-only is load-bearing; spreading the blob is a prompt leak.
- `ObjectId.isValid` is looser than 24-hex (`submission-query-helpers.ts:76`).
- Cross-user deep-link is 404, not essay IDOR (`admin-users.service.test.ts:554-559`). Do not overclaim IDOR.

---

## Recommended Actions

1. Persist-time ownership omit for `submissionId` / `fullTestSessionId` (reuse existing helpers).
2. Split ID schemas; charset allowlist; reject `?#/` and share-path substrings.
3. Admin `s:` link only after owned 24-hex; handle 404 without root `error.message`.
4. `listForAdmin` allowlist/parse context on the way out.
5. Helper: try/catch decode; never double-decode.

Do not add endpoints, collections, `questionTitle`, or raw query.

---

## Unresolved Questions

- Có chấp nhận 1 `findOne` essays + 1 `findOwned` session trên mỗi `POST /feedback` khi ID có mặt không? (Không phải endpoint mới.)
- `fullTestSessionId` có được admin dùng ngoài chip text không? Plan không link `ft:`; nếu chỉ display thì ownership check vẫn nên omit ID người khác.

Status: DONE
Summary: Plan đúng path/symbol nhưng đặt trust boundary ở FAB helper. API copy ID attacker; privacy strip không đụng ID fields; admin `s:` chip là deep-link do client chọn. Không IDOR essay cross-user vì `getSubmissionForUser` filter `userId`.
Concerns/Blockers: Ship phase 1+2+3 as written sẽ persist + display untrusted IDs. Cần schema charset + persist-time omit unowned Mongo IDs trước khi làm clickable chips.
