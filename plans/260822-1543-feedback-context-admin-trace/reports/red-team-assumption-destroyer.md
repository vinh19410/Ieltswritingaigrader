# Red-team: Assumption Destroyer

Plan: `plans/260822-1543-feedback-context-admin-trace/`
Tier: Standard. Roles: Fact Checker + Contract Verifier.
Date: 2026-08-22
Stance: hostile. Chỉ assumption load-bearing + gãy trong đời plan.

## Scope

- Files: `plan.md`, `phase-01-start.md`, `phase-02-client-context-collector-and-fab.md`, `phase-03-admin-inbox-chips.md`
- Focus: plan quality vs live code. Không lint/build/test.
- Scout: callers schema/FAB, TanStack `search` object vs string, pathname slash, stale `wb_full_test_session`, "FAB always pass leftovers / helper gates".

## Overall

Line citations chính đúng. Callers `createFeedbackRequestSchema` / `feedbackContextSchema` / `submitFeedback` khớp. Plan vẫn gãy success criteria nếu implementer làm đúng chữ (null IDs, matrix im lặng trên leftover full-test ở `/submit`, helper signature mâu thuẫn, pathname `===` vs `split`, AppShell "allowlist" giả).

---

## Finding 1: `null` IDs + Zod string → cả POST `/feedback` 400

- **Severity:** Critical
- **Location:** Phase 2, section "Helper signature" + FAB snippet; Phase 1 `feedbackIdSchema`
- **Flaw:** Input helper dùng `string | null`. Schema `z.string().trim().min(1).max(64).optional()` — `optional` = `undefined`, **không** `null`. `JSON.stringify` giữ `"questionId": null`. Client `isFeedbackFormValid` **không** parse `context` — form xanh, API 400, toast error. Góp ý chết trên màn hình đang có leftover null (full-test session id hay slice).
- **Failure scenario:** User full-test xong, `fullTestSessionId` vẫn `null` (persist fail hoặc chưa `setFullTestSessionId`). FAB snippet truyền `?? null`. Helper copy `fullTestSessionId: input.fullTestSessionId` hoặc `as FeedbackContext`. Submit → `createFeedbackRequestSchema.safeParse` fail → `BadRequestException`. User không gửi được Góp ý trên `/full-test/results` — đúng màn hình plan muốn trace.
- **Evidence:**
  - FAB hiện gửi context không null: `apps/web/src/app/components/global-feedback-fab.tsx:83-91`
  - Form validator bỏ context: `apps/web/src/app/feedback-form-validation.ts:3-11`
  - Controller 400 cả body: `apps/api/src/feedback/feedback.controller.ts:23-29`
  - Store slice `string | null`: `apps/web/src/app/app-flow-store.ts:58,216`
  - `setFullTestSessionId(... ?? null)`: `apps/web/src/app/components/full-test-session.tsx:96`
  - Phase 2 input `?? null` và "Omit keys that are empty. Do not send `questionId: undefined`" — **không nói `null`**
  - Phase 1 schema `z.string()...optional()` không `.nullish()`
- **Suggested fix:** `opaqueId` treat `null`/non-string như omit. Return type `FeedbackContext` (không `null` values). Trước `mutate`, `feedbackContextSchema.parse` / strip. Phase 1: hoặc `.nullish()` rồi service drop — đừng 400 cả message.

---

## Finding 2: Matrix im lặng leftover `wb_full_test_session` trên `/submit` và `/submissions/:id`

- **Severity:** High
- **Location:** Phase 2, "Ownership matrix"; `plan.md` Success Criteria #3
- **Flaw:** Invariant "store only when path owns it" nhưng success criteria chỉ cấm leftover trên tracking/profile/leaderboard/plans/checkout. `/results` cấm ft/t1/t2 tường minh. `/submit/abc` chỉ "URL wins" vs `selectedQuestionId`. `/submissions/sid` chỉ cấm `questionId` store — **không** cấm pair full-test. `resetFlow` **không** xóa full-test persist. Pair sống đến `resetFullTest` ("New Test").
- **Failure scenario:** User full-test xong, Retry Task 2 → `setSelectedQuestion` + `/submit/$id`. Góp ý trên submit. Helper "non-other copy all slices" gắn `questionId` URL **cộng** `ft/t1/t2` leftover. Admin inbox chips nói full-test khi user đang retry một task. Success criteria #3 vẫn xanh vì không liệt kê `/submit`.
- **Evidence:**
  - Persist key + hydrate lúc store init: `apps/web/src/app/app-flow-store.ts:28,126-132,198-216`
  - `resetFlow` không đụng task1/task2/session: `apps/web/src/app/app-flow-store.ts:357-365`
  - `setSelectedQuestion` xóa grading, **không** xóa full-test: `apps/web/src/app/app-flow-store.ts:219-226`
  - Retry Task 2: `apps/web/src/app/components/full-test-results.tsx:81-88`
  - FAB `_fullscreen` mount trên submit: `apps/web/src/routes/_fullscreen.tsx:58`, route `apps/web/src/routes/_fullscreen/submit.$questionId.tsx:17-18`
- **Suggested fix:** Default deny. Chỉ attach ID khi matrix row liệt kê. `/submit/*` = `questionId` URL only. `/submissions/:id` = `submissionId` URL only. Test: leftover pair + `/submit/abc` và `/submissions/sid` → không `ft/t1/t2`.

---

## Finding 3: Helper signature mâu thuẫn — `hasGradingResult` có rồi lại không

- **Severity:** High
- **Location:** Phase 2, "Helper signature" vs matrix row `/results` vs "FAB must not pass"
- **Flaw:** Block type đầu **không** có `hasGradingResult`. Matrix rồi "locked" thêm field + "FAB must not pass `selectedQuestionId` unless `gradingResult` non-null". Hai lớp ownership. Implementer copy signature đầu: `/results` thiếu `questionId` khi `submissionId` absent (unsigned persist) — plan tự gọi đây là case cần boolean. Hoặc helper default `hasGradingResult` truthy khi slice có mặt → gắn `selectedQuestionId` stale.
- **Failure scenario:** Grading in-memory, `submissionId` optional (`grading-contracts.ts:329`). FAB theo signature đầu, không boolean. Helper dùng `gradingSubmissionId` làm proxy ownership → không `questionId`. Success criteria #2: admin không thấy exercise id trên results. Ngược lại helper `if (selectedQuestionId && pathname results)` không cần boolean → gắn id câu cũ nếu FAB "always pass leftovers".
- **Evidence:**
  - `submissionId` optional: `packages/contracts/src/grading-contracts.ts:329`
  - `questionId` nằm `essay`, mất sau omit: `packages/contracts/src/grading-contracts.ts:55`; `GradingResult = Omit<..., "essay">`: `apps/web/src/app/app-flow-store.ts:15,78-80`
  - `/results` empty khi không có `gradingResult`: `apps/web/src/routes/_app/results.tsx:23-28`
  - Phase 2 tự ghi hai contract khác nhau cho cùng function
- **Suggested fix:** Một signature. `hasGradingResult` required boolean. Xóa câu "FAB may always pass leftovers" khỏi `/results` selectedQuestion. Test matrix khóa: `hasGradingResult: true` + thiếu `gradingSubmissionId` vẫn có `questionId`; `false` + slices đầy → không ids.

---

## Finding 4: Pathname `===` vs `split("/").filter(Boolean)` vs normalizer sẵn có

- **Severity:** High
- **Location:** Phase 2, "Parse pathname" + "Tab applies only when `pathname === \"/questions\"`" + locked `/results` `pathname === "/results"`
- **Flaw:** Plan bảo parse segment (trailing slash biến mất: `"/results/".split("/").filter(Boolean) === ["results"]`) **và** so khớp string tuyệt đối. App đã normalize slash cho sidebar. Helper không. Tab `custom` / ownership `/results` gãy nếu pathname có `/` cuối hoặc khác exact string.
- **Failure scenario:** Helper làm đúng câu locked `pathname === "/results" && hasGradingResult`. Location ra `/results/` (preserve, copy-paste, test raw). `screen=other` (else branch) hoặc `results` từ first-segment nhưng **bỏ IDs**. Custom `/questions/?tab=custom` → không `questionId="custom"`. Admin mất exercise IDs — success criteria #2.
- **Evidence:**
  - App already strips trailing slash: `apps/web/src/app/app-section-routes.ts:16-17`
  - AppShell exact `/questions` cho tab full-test: `apps/web/src/app/app-shell.tsx:22-24` — cùng bẫy, sidebar lệch
  - Router **không** set `trailingSlash`: `apps/web/src/router.tsx:4`
  - Visibility exact `/full-test`: `apps/web/src/app/feedback-visibility.ts:10-13`
  - Phase 2 test matrix chỉ path không slash; không row `/questions/` `/results/`
- **Suggested fix:** Một `normalizePathname` = `getAppSectionFromPathname` style (`replace(/\/+$/, "")`). Ownership + screen + tab trên path đã normalize. Test slash.

---

## Finding 5: TanStack `search` — AppShell "allowlist" giả + helper không thấy object/string

- **Severity:** High
- **Location:** Phase 2, Context links "AppShell already reads `search.tab`" + FAB `search as Record<string, unknown>`
- **Flaw:** (1) AppShell **không** phải allowlist `custom | full-test`. Chỉ `tab === "full-test"` cho sidebar. Follow citation → miss `custom`. (2) `parseQuestionsSearch` nhận `Record<string, unknown>`. Live `useLocation().search` là **parsed object** (union schema), string nằm `searchStr`. Test helper nhận `questionsTab` sẵn — **không** test FAB parse. (3) Tab parse mọi route; "tab only on `/questions`" dễ quên. `/tracking` **không** `validateSearch` — `?tab=custom` sống.
- **Failure scenario A:** Implementer "reuse AppShell allowlist" → `/questions?tab=custom` thành `screen=questions`, không `questionId="custom"`. Custom picker (grade ngay trên questions, không `/submit/custom`) mất trace. Architecture đã nói custom grading chạy từ `/questions?tab=custom`.
- **Failure scenario B:** Pass `searchStr` / `window.location.search` (`"?tab=custom"`). `search.tab` undefined. Cùng miss custom. `parseQuestionsSearch` không throw.
- **Failure scenario C:** Helper `if (questionsTab === "custom")` trước path check. URL `/tracking?tab=custom` (không validateSearch) → `screen=custom` + `questionId=custom` trên tracking. Phá success criteria #3.
- **Evidence:**
  - AppShell chỉ full-test: `apps/web/src/app/app-shell.tsx:20-24`
  - Allowlist thật: `apps/web/src/app/revision-flow.ts:47-58` (`custom` \| `full-test` else drop)
  - `validateSearch` questions: `apps/web/src/routes/_app/questions.tsx:12-14`
  - Tracking không validateSearch: `apps/web/src/routes/_app/tracking.tsx:4-6`
  - Plans không validateSearch: `apps/web/src/routes/_fullscreen/plans.tsx:4-6`
  - Checkout **strip** còn `tier`/`period` (tab chết): `apps/web/src/routes/_fullscreen/checkout.tsx:16-20`
  - Pattern object cast khác: `_auth.tsx` `search as { returnUrl?: string }` — `apps/web/src/routes/_auth.tsx:13-14`
  - FAB hiện chỉ `pathname`: `apps/web/src/app/components/global-feedback-fab.tsx:46`
  - `parseQuestionsSearch` callers hôm nay: `revision-flow.ts`, `questions.tsx`, `test/revision-flow.test.ts` — **chưa** FAB
- **Suggested fix:** FAB: `parseQuestionsSearch(search as Record<string, unknown>)` như snippet, **không** copy AppShell. Helper: tab chỉ khi normalized path `=== "/questions"`. Test: `questionsTab: "custom"` + path `/tracking` → `other`, không `questionId`. Test parse với object `{ tab: "custom" }` và string search không được vào helper.

---

## Finding 6: `decodeURIComponent` throw → handleSubmit crash, không toast

- **Severity:** High
- **Location:** Phase 2, "Parse pathname with `split("/").filter(Boolean)` + `decodeURIComponent`"
- **Flaw:** `decodeURIComponent('%E0%A4')` throw `URIError`. Không try/catch. Nằm trong `handleSubmit` trước `mutate`. Exception nuốt — không `onError` toast. User bấm gửi, không gì xảy ra. Plan không có malformed-segment test.
- **Failure scenario:** `/submit/%E0%A4` hoặc id copy dở. FAB `_fullscreen` vẫn hiện (visibility không ẩn submit). Submit Góp ý → crash. Path đã có id; decode không cần cho ObjectId/slug/`custom`/`fallback-task1-housing`.
- **Evidence:**
  - Route submit param: `apps/web/src/routes/_fullscreen/submit.$questionId.tsx:17`
  - Fallback id không encode: `apps/web/src/app/components/writing-questions.ts:18`
  - handleSubmit hiện không try/catch: `apps/web/src/app/components/global-feedback-fab.tsx:80-92`
  - TanStack pathname thường đã decode — decode lần 2 thừa + nguy hiểm với `%`
- **Suggested fix:** Bỏ `decodeURIComponent` (pathname router đã decode) hoặc wrap try/catch → omit id, vẫn gửi path/screen/message.

---

## Finding 7: "FAB always pass leftovers, helper gates" là single point of failure không test integration

- **Severity:** High
- **Location:** Phase 2 Architecture "Helper **ignores** leftover... FAB may always pass slices" vs Risk table
- **Flaw:** Plan tự xếp risk High×High rồi mitigation = helper only. FAB test command: helper + visibility + form-validation — **không** mount FAB, không assert payload `submitFeedback`. `useAppFlowStore` selector nếu lỡ `s => s` / spread `gradingResult` / `resultQuestionSummary` (có `prompt`) lọt JSON. Helper unit test "input type has no junk fields" **không** chặn FAB. Visibility AppShell **không** dùng `shouldShowGlobalFeedbackFab` — FAB luôn hiện trên tracking/profile/leaderboard; leftover pair luôn có sau một full-test.
- **Failure scenario:** Implementer "đơn giản" `context: { path, locale, appVersion, screen, ...slices }` trong FAB, helper chỉ map screen. Tracking Góp ý persist `questionId` + `fullTestSessionId`. Inbox chips `q:`/`ft:` trên path `/tracking`. Phase 3 "inbox renders what was stored; fix phase 2" — trễ, data đã vào Mongo, không backfill/xóa.
- **Evidence:**
  - AppShell luôn mount FAB, không visibility: `apps/web/src/app/app-shell.tsx:82`
  - Fullscreen mới gate: `apps/web/src/routes/_fullscreen.tsx:22-25,58`
  - `resultQuestionSummary.prompt`: `apps/web/src/app/app-flow-store.ts:19-25,86-107`
  - `submitFeedback` **chỉ** FAB: `apps/web/src/app/api-client.ts:583-590`, `global-feedback-fab.tsx:8,60`
  - Phase 2 test list: `test/feedback-context.test.ts` + visibility + form-validation — không FAB payload
  - Pair hydrate mọi reload: `apps/web/src/app/app-flow-store.ts:198-216`
- **Suggested fix:** Ownership **chỉ** helper; FAB test (pure call build + snapshot payload) với leftover pair trên `/tracking` `/plans` `/checkout` `/profile`. Cấm spread store. `resultQuestionSummary` không import trong FAB.

---

## Finding 8: Zod reject `screen`/ID >64 = fail cả Góp ý, không "omit"

- **Severity:** Medium
- **Location:** Phase 1 step 3 "omit if empty or length > 64 — Zod should already reject" vs Phase 2 "Omit empty / >64-char ids"
- **Flaw:** Hai hành vi đối lập. Controller `safeParse` cả body — 1 field context invalid → 400, message user không persist. Phase 2 helper omit 65-char URL. Phase 1 Zod reject. Typo `screen: "full_test"` (path `/full-test`, researcher-02 enum plan cấm) → reject. `isFeedbackFormValid` không biết.
- **Failure scenario:** Helper map `/questions?tab=full-test` thành `full_test` không `full_test_picker`. Mọi Góp ý trên picker 400. Admin không có record. Test contract "reject unknown screen" xanh; user đỏ.
- **Evidence:**
  - `safeParse` toàn request: `apps/api/src/feedback/feedback.controller.ts:23-29`
  - Form valid không context: `apps/web/src/app/feedback-form-validation.ts:8-11`
  - Enum khóa gồm `full_test_picker` không `full_test`: phase-01 schema block
  - Visibility/path dùng `/full-test`: `apps/web/src/app/feedback-visibility.ts:10`
- **Suggested fix:** Helper `satisfies FeedbackScreen` / parse `feedbackContextSchema` trước mutate. Sai field → drop field, **không** drop message. Service omit >64 đã thừa nếu Zod reject — chọn 1: helper omit + schema reject (defense) **và** client không gửi invalid.

---

## Contract verifier — ALL callers

### `createFeedbackRequestSchema`

| # | File:line | Role |
|---|-----------|------|
| 1 | `apps/api/src/feedback/feedback.controller.ts:10,23` | POST `/feedback` `safeParse` — **400 cả body** |
| 2 | `apps/web/src/app/feedback-form-validation.ts:1,8` | **Không** gửi context; type+message only |
| 3 | `packages/contracts/test/feedback-contracts.test.ts` | parse/strip/reject |
| 4 | `apps/web/test/feedback-form-validation.test.ts:3,28` | align form vs schema |

Không caller khác. Plan "do not update all" đúng. Caller #2 **không** bảo vệ Finding 1/8.

### `feedbackContextSchema`

Chỉ define + nest trong `packages/contracts/src/feedback-contracts.ts:11-16,23,45`. Không importer trực tiếp khác. Barrel `packages/contracts/src/index.ts:21` `export *`. Widen schema → POST + admin item type cùng lúc. `fetchAdminFeedback` không Zod-parse items (`apps/web/src/app/api-client.ts:631-644`) — extra keys runtime đã về inbox.

### `submitFeedback`

| File:line | Role |
|-----------|------|
| `apps/web/src/app/api-client.ts:583` | def, `JSON.stringify(body)` |
| `apps/web/src/app/components/global-feedback-fab.tsx:8,60` | **caller duy nhất** |

Payload context = FAB. Không integration test = Finding 7.

### `parseQuestionsSearch`

| File:line | Role |
|-----------|------|
| `apps/web/src/app/revision-flow.ts:47-58` | def; tab chỉ `"custom"` \| `"full-test"` |
| `apps/web/src/routes/_app/questions.tsx:9,13` | `validateSearch` |
| `apps/web/test/revision-flow.test.ts:6,58+` | unit |

FAB **chưa** gọi. AppShell **không** gọi — `search as { tab?: string }` chỉ full-test (`app-shell.tsx:22-24`).

### `useLocation` trong FAB

Hiện: `global-feedback-fab.tsx:2,46` — chỉ `pathname`.
Plan thêm `search`. Live search = parsed object (cùng pattern `app-shell.tsx:20`, `_auth.tsx:13-14`), **không** string. String = `searchStr` / `window.location.search`.

---

## Fact check (plan self-verify 18/18)

Đúng: schema 3 field `:11-16`; `normalizeContext` copy 3 key + strip `?#` `:86-99`; FAB path/locale/version `:46,83-91`; inbox 6 col `:87-125`; mount `:82` / `_fullscreen.tsx:58`; `parseQuestionsSearch` `:47-58`; omit essay `:15,78-80`; `submissionId` `:329`; `questionId` trên essay `:55`; admin submission route `:7`; titles Custom `:94` / `:290`; fallback id `:18`; `fetchAdminFeedback` no Zod `:631-644`; barrel `:21`.

Sai / overclaim:

- "AppShell already reads search.tab — reuse that allowlist" — AppShell **không** allowlist `custom`.
- `docs/system-architecture.md:56` đúng câu 3-field, nhưng là log ngày 2026-07-21; custom grading from `/questions?tab=custom` nằm đoạn sau (cùng file, ~dòng 66).

---

## Edge cases scout

- Leftover pair localStorage sống qua `/submit` retry, `/results` new essay (`resetFlow` không clear), `/tracking` `/plans` `/checkout`.
- `null` vs omit vs Zod 400.
- Trailing slash vs exact `===`.
- `decodeURIComponent` URIError.
- `search` object vs `searchStr`; tab leak route không `validateSearch`.
- Dual allowlist schema vs `normalizeContext` (plan đã flag; vẫn single-implementer miss).
- Invalid `screen` 400 cả message.
- AppShell FAB không visibility — tracking luôn gửi nếu helper fail.

Không flag: thiếu `questionId` trên `/submissions/:id` (KISS). Không đề xuất title / raw query / endpoint mới.

## Positive (risk calibration)

- `feedbackContextSchema` không importer ngoài contracts — widen 1 chỗ.
- GET admin không Zod item — chip không cần `api-client` change.
- Visibility đã **không** ẩn `/full-test/results` (`feedback-visibility.ts:10-13`, test `:12`).
- `z.object()` strip unknown — test strip identity đã có (`feedback-contracts.test.ts:88-100`).

---

Status: DONE
Summary: 8 findings (1 Critical, 6 High, 1 Medium). Plan citations đa số đúng; gãy ở null/Zod 400, matrix leftover full-test trên submit, helper signature kép, pathname/search assumptions, decode throw, không test FAB payload.
Concerns/Blockers: Không ship phase 2 cho đến khi ownership default-deny + opaqueId null-safe + một helper signature + pathname normalize + FAB payload test.

## Unresolved questions

- TanStack 1.170 default `trailingSlash` trong lockfile không grep được từ `apps/web/node_modules/@tanstack` (path không resolve ở workspace root). Finding 4 dựa trên `getAppSectionFromPathname` đã normalize + router không set option — không chứng minh production đang emit slash.
- Có cần `.nullish()` trên schema hay chỉ helper omit? Quyết định product: 400 vs drop field.
