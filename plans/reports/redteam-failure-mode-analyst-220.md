# Red team — Failure Mode Analyst + Fact/Contract

Date: 2026-08-17  
Plan: `plans/260817-1846-admin-linked-3-tab-regenerate-learning-content/`  
Roles: Fact Checker + Contract Verifier  
Scope: plan only (không lint/build/test). Verify claim vs code.

Không đảo locked: 3 POST + `force=true`; G→C→E stop/resume; 1 nút section; hiện khi current; GET/PATCH 0 AI; không endpoint mới.

---

## Finding 1: Resume `failedStep` không có contract — leak question hoặc mất sau remount

- **Severity:** Critical
- **Location:** Phase 1, "Requirements" + "Architecture / Resume"; Phase 2, "Architecture"
- **Flaw:** Locked #2 đòi resume từ bước fail, không force lại bước 200. Phase 1 ghi `failedStep` trong "closure/state của lần chạy (in-memory)". Phase 2 wire `mutateAsync(questionId)` — **không** truyền `failedStep`. React Query mỗi `mutate()` chạy `mutationFn` mới; resume chỉ sống nếu hook persist state. Plan không nói: scope theo `questionId`, reset khi đổi đề, reset khi 3×200, reset khi unmount.
- **Failure scenario:**
  1. Đề A: G 200, C fail. Hook giữ `failedStep='collocations'`.
  2. Route `/admin/questions/$questionId` **không remount** khi đổi param (`questions.$questionId.tsx:4-10` — cùng `AdminQuestionEditPage`, chỉ đổi prop). `useAdminQuestionMutations` instance cũ sống.
  3. Admin mở đề B, bấm nút. Pipeline skip G trên B, force C→E. Guide B không reroll. Invariant G↔C↔E gãy. Task 1 B vẫn visualType cũ.
  4. Ngược lại: unmount (401 redirect, F5) xóa state → click lại force G (đốt lại bước 200). Plan chấp nhận reload; **không** chấp nhận leak A→B.
- **Evidence:**
  - Phase 1:23,43 — resume `failedStep` in-memory; reload = từ G
  - Phase 2:33 — `mutateAsync(questionId)` only
  - `apps/web/src/routes/admin/questions.$questionId.tsx:8-10`
  - `apps/web/src/app/components/admin-question-edit-page.tsx:42,129-133` — surfaces không `key={questionId}`
  - `apps/web/src/app/hooks/use-admin-question-mutations.ts:212-246` — 3 mutation hiện tại `mutationFn: (id) => regenerate*(id)`, 0 step state
- **Suggested fix:** `failedStep` keyed `{questionId, step}`. Đổi id → reset. `mutationFn` đọc step của **đúng** id. Phase 2 ghi rõ persist trong hook, không dựa caller. Test: fail C trên A, mutate B → phải POST G của B.

---

## Finding 2: Published + abort sau G → public persist essay G_mới+C_cũ thành `current` — admin tưởng xong

- **Severity:** Critical
- **Location:** Plan locked #5; Phase 1 "Published + abort sau G"; Phase 2 Risk
- **Flaw:** Mitigation = toast + confirm. Không khóa public (locked — không đảo). Plan **không** nói UI sau abort trông thế nào. C `validity` **chỉ** `version === COLLOCATION_PROMPT_VERSION`, không neo `visualType` guide. Essay `validity` = `sourceHash` match digest(G)+digest(C). Public GET essay lazy-gen **không** force C.
- **Failure scenario:**
  1. Published, 3×current. Admin confirm. G force-200. C 5xx / timeout / 401.
  2. Invalidate: G current (mới), C vẫn current (version cũ), E stale.
  3. Visitor `GET /writing-questions/:id/sample-essay` → `getOrGenerateSampleEssay` → `generateOnDemand` **không** force. `getOrGenerateSuggestions` serve C cũ (`collocation.service.ts:85-93`). Persist essay hash(G_mới, C_cũ).
  4. Admin refetch: **3×current**. Nút vẫn hiện (locked #4). Toast đã biến. Admin không retry. Task 1: C vẫn `visualType` cũ (`collocation.service.ts:311-327`); essay neo C cũ. Invariant #200 chết im.
  5. Race: visitor `generateOnDemand` in-flight, admin resume C force. Essay CAS `sourceHash`/`generatedAt` (`sample-essay-framework.service.ts:277-302`) → public 503; spend mồ côi.
- **Evidence:**
  - `apps/api/src/admin/admin-question-learning-content.service.ts:107` — C validity = version only
  - `:128` — essay validity = `hashMatches`
  - `apps/api/src/ielts-writing-framework/sample-source-identity.ts:32-40`
  - `apps/api/src/writing-questions/sample-essay.service.ts:26-41` — public lazy, 0 force
  - `apps/api/src/writing-questions/sample-essay-framework.service.ts:187-195` — depOptions strip force
  - `apps/api/src/writing-questions/writing-questions.controller.ts:86-91`
  - `apps/api/src/writing-questions/collocation.service.ts:85-93,311-327`
  - Kongming: "public generateOnDemand không force C → persist essay neo G mới + C cũ"
- **Suggested fix:** Không lock public. Sau G 200 + C/E chưa xong: banner cứng "C/E chưa chạy — đừng tin 3×current". Retry **luôn** force C→E kể cả essay đã `current` (hash G_mới+C_cũ). Test: mock public persist giữa G và C fail → click 2 vẫn POST C+E.

---

## Finding 3: 401 mid-chain không "toast rồi bấm lại" — `authFetch` đá sang sign-in, mất resume

- **Severity:** High
- **Location:** Phase 1 Risk Assessment "Token Clerk hết giữa chuỗi"
- **Flaw:** Plan: 401 bước 2 → stop, invalidate, toast; user bấm lại (chấp nhận force G lần 2). Sai với `authFetch`. `handleUnauthorized` set `window.location.href` **trước** khi mutation throw. Trang unload. `failedStep` chết. User login lại = reload = từ G (force G lần 2 trên published = Finding 2 trong lúc login).
- **Failure scenario:** G 200 published (~15–60s). Session Clerk chết / 401 lạ. C 401 → redirect sign-in. Visitor thấy G mới, essay stale → lazy persist G_mới+C_cũ. Admin login, 3×current hoặc E stale; resume state không còn. Researcher-01:118 "mỗi getAuthHeaders() mới, OK" **bỏ** `handleUnauthorized`.
- **Evidence:**
  - `apps/web/src/app/api-client.ts:25-38` — 401 → `buildSignInRedirectHref()`
  - `:812-851` — `regenerateAdminQuestion*` gọi `authFetch` rồi mới throw
  - `apps/web/src/app/auth-token-provider.tsx:5-7` — `getToken()` mỗi hop (JWT 60s refresh được; 401 = session chết, không phải hết JWT)
  - Phase 1:71
- **Suggested fix:** Ghi 401 = hard navigation, resume **không** sống. Published: cùng banner Finding 2. Đừng viết "user bấm lại trên cùng trang".

---

## Finding 4: `generateBusy` gãy nếu button tự `useAdminQuestionMutations()` — Save/Re-anchor không khóa

- **Severity:** High
- **Location:** Phase 2 Requirements `generateBusy` + Architecture; Phase 1 "1 isPending ôm cả chuỗi"
- **Flaw:** `useAdminQuestionMutations` là **factory**, không store. Mỗi call = mutation instance mới. Hiện **6** caller. `generateBusy` chỉ đúng khi **cùng** instance với `mutateAsync`. Phase 2 tạo file button mới + "Surfaces owns mutation" — không cấm button tự gọi hook (pattern 3 tab đã làm với update). Dialog đóng (`regenerate-surface-button.tsx:63-65`) không giữ pending nếu pending local trong dialog.
- **Failure scenario:**
  1. Button `useAdminQuestionMutations()` riêng, `pending={own.isPending}`. Parent vẫn `generateBusy = 3 mutation lẻ.isPending` (luôn false sau khi gỡ tab) hoặc quên đổi công thức `:29-32`.
  2. G 200, invalidate, essay stale. `useSurfaceDraft` essay **chưa** wipe (`generatedAt` cũ, `:25-32`).
  3. Admin "Gắn lại hash" (`sample-essay-tab.tsx:163-165`) — `generateBusy` false. PATCH restamp essay = current với G_mới+C_cũ. C/E tiếp tục hoặc fail. Published: visitor nhận essay "current" lệch, không lazy.
- **Evidence:**
  - Hook factory: `use-admin-question-mutations.ts:64,212-261`
  - Callers (6): `learning-surfaces.tsx:3,24`; `learning-guide-tab.tsx:5,45`; `learning-collocations-tab.tsx:5,41`; `learning-sample-essay-tab.tsx:10,66`; `admin-question-edit-page.tsx:8,49-54`; `admin-questions-list.tsx:7`
  - `generateBusy` compute: `learning-surfaces.tsx:29-32` — OR 3 regen lẻ
  - Prop: `learning-surfaces.tsx:55,63,72` → tabs `:73/:117`, `:109/:164/:168`
  - `useSurfaceDraft`: `learning-surface-shared.tsx:25-32`
  - Dialog: `regenerate-surface-button.tsx:63-65`
- **Suggested fix:** 1 instance ở `AdminQuestionLearningSurfaces`. Button **chỉ** nhận `onConfirm` + `pending` + `step`. Cấm hook trong button. Đổi `generateBusy` sang `regenerateAll.isPending` trong cùng bước gỡ 3 mutation lẻ. Test: pending → Save/Re-anchor disabled.

---

## Finding 5: "Giữ 3 mutation lẻ cho pipeline" = quên `force` → no-op khi current

- **Severity:** High
- **Location:** Phase 1 Related Code Files + Success Criteria
- **Flaw:** 3 client fn **không** có `force` (`api-client.ts:812-852`). 3 mutation gọi `(id) => regenerate*(id)` — luôn no-force. Phase 1:48: "3 mutation lẻ có thể giữ nội bộ cho pipeline". Tự mâu thuẫn với "pipeline luôn `?force=true`". Caller UI sau phase 2 = 0; export chết = landmine (ai reuse = no-op trên 3×current — đúng lý do plan tồn tại).
- **Failure scenario:** Cook compose `await regenerateWritingGuideMutation.mutateAsync(id)` trong mutation all. 3×current → G/C/E get-or-generate hit cache (`writing-guide.service.ts:108-116`, `collocation.service.ts:85-93`, `sample-essay-framework.service.ts:162-163`). 3 POST 200, 0 AI, toast "Đã tạo lại 3 nội dung". Data không đổi.
- **Evidence:**
  - `api-client.ts:812-852` — 0 query `force`
  - `use-admin-question-mutations.ts:212-246`
  - Phase 1:21,48,63-64
  - Force skip-cache: `writing-guide.service.ts:108`; `collocation.service.ts:85`; `sample-essay-framework.service.ts:162-178`
- **Suggested fix:** Pipeline **chỉ** gọi client fn `{ force: true }`. Xóa export 3 mutation lẻ trong phase 2 (0 UI caller). Cấm "giữ cho pipeline".

### Caller inventory (3 regen + flags + button + generateBusy)

| Symbol | Def | Callers |
|---|---|---|
| `regenerateAdminQuestionWritingGuide` | `api-client.ts:812` | **1** — `use-admin-question-mutations.ts:213` (import `:18`) |
| `regenerateAdminQuestionCollocations` | `api-client.ts:826` | **1** — `:225` (import `:16`) |
| `regenerateAdminQuestionSampleEssay` | `api-client.ts:840` | **1** — `:237` (import `:17`) |
| `regenerateWritingGuideMutation` | `use-admin-question-mutations.ts:212,259` | **1 UI** — `learning-surfaces.tsx:25-30,56` |
| `regenerateCollocationsMutation` | `:224,260` | **1 UI** — `:26-31,64` |
| `regenerateSampleEssayMutation` | `:236,261` | **1 UI** — `:27-32,73` |
| `shouldShowRegenerateButton` | `admin-question-surface-flags.ts:30` | **3 UI + test** — `guide-tab.tsx:67`; `collocations-tab.tsx:65`; `sample-essay-tab.tsx:101`; `surface-flags.test.ts:7,49-61` |
| `RegenerateSurfaceButton` | `regenerate-surface-button.tsx:29` | **3** — `guide-tab.tsx:72`; `collocations-tab.tsx:70`; `sample-essay-tab.tsx:106` |
| `generateBusy` | `learning-surfaces.tsx:29` | **3 tabs** — guide `:35,41,73,119`; colloc `:32,37,73,117`; essay `:52,58,109,164,168` |

Không được viết "update all callers". Phase 2 phải đụng đúng 3 tab + surfaces + (xóa/đổi) button + flags/test. Hook: thêm 1 mutation, **xóa** 3 export lẻ.

---

## Finding 6: Test phase 1/3 không chạy + "RTL" là bịa

- **Severity:** High
- **Location:** Phase 1 Related Code Files; Phase 3 Architecture + Create
- **Flaw:**
  1. `apps/web` test glob **không** gồm hook test hay `components/*.test.tsx`.
  2. Phase 3: "pattern `admin-question-learning-surfaces-tabs.test.tsx` (RTL)". File đó là `renderToStaticMarkup` SSR, **không** Testing Library. `@testing-library/react` **không** có trong `apps/web/package.json`.
  3. Success "pending chặn double-click" / confirm→mutate **không** test được bằng SSR.
- **Failure scenario:** Cook viết `src/app/hooks/use-admin-question-mutations-regenerate-all.test.ts` và `...-button.test.tsx`. `pnpm --filter @writebuddy/web test` xanh vì **không load file**. Resume/force/order không có gate. Ship lỗ Finding 1–5.
- **Evidence:**
  - `apps/web/package.json:12` — `node --import tsx --test test/*.test.ts test/*.test.tsx src/app/components/*.test.ts`
  - Thiếu: `src/app/hooks/*`, `src/app/components/*.test.tsx`
  - `apps/web/test/admin-question-learning-surfaces-tabs.test.tsx:4,17-25` — SSR, 0 click
  - Phase 3:31,35 — RTL + path `.test.tsx` dưới components
  - Phase 1:49 — hook test cạnh hook
  - Colocated thật: `*.test.ts` only (`surface-flags.test.ts`, `learning-content.test.ts`)
- **Suggested fix:** Đặt test dưới `apps/web/test/*.test.ts` **hoặc** sửa script. Hook test mock `fetch` (không cần RTL). Button/surfaces: SSR assert 1 nút + 0 in-tab label; double-click = hook `isPending` mock, đừng bịa RTL.

---

## Finding 7: Unmount giữa chuỗi — `generateBusy` chết, chain 2 song song, double force

- **Severity:** High
- **Location:** Phase 1 "1 isPending"; Phase 2 `generateBusy`; locked #6
- **Flaw:** `authFetch`/`regenerate*` **không** `AbortSignal` (`api-client.ts:31-38,815-846`). RQ mutation `retry: false` (`query-client.ts:9-11`) nhưng **không** cancel khi unmount. `isPending` chết theo component. Server `inFlight` + `force` **đợi** run cũ rồi **chạy thêm** 1 AI (`writing-guide.service.ts:267-271`; `collocation.service.ts:151-153`; `sample-essay-framework.service.ts:96-97`).
- **Failure scenario:** Admin confirm, G đang chạy. Back list / đổi đề / đóng tab. POST vẫn chạy. Vào lại, `generateBusy` false, bấm lần 2. Force G #2 đợi G #1 xong rồi gen lại. C/E xen. Essay CAS fail ("Question source changed") → 503. Published: 2 essay spend, visitor thấy bản không đoán trước. Plan "abort + invalidate" — **không** có abort API, không signal.
- **Evidence:**
  - `api-client.ts:31-38,815-846` — fetch trần, 0 signal (GET surface có signal `:758-760`)
  - `query-client.ts:9-11`
  - `writing-guide.service.ts:267-271`
  - `collocation.service.ts:151-153`
  - `sample-essay-framework.service.ts:96-97,174-178`
  - Phase 1:24 "khi abort" — abort không tồn tại
- **Suggested fix:** Disable nút theo in-flight **server** không làm được (0 job). Client: `key={questionId}` + ref module-level `inFlightQuestionId` chặn chain 2. Document: rời trang ≠ abort. Đừng invalidate "on abort" nếu không có abort.

---

## Finding 8: Amend 260815 5–10 dòng Overview — success criteria cũ vẫn bắt per-tab + cấm force

- **Severity:** Medium
- **Location:** Phase 3 Docs + Risk; `260815` Key Design + Success
- **Flaw:** Phase 3: "không rewrite phases đã ship; 5–10 dòng Overview". 260815 **success vẫn sống**: "UI không force"; "Regen guide → essay stale → nút essay". Phase 4–5 file vẫn mô tả 3 nút in-tab. Cook theo 260815 sau này = revert plan này.
- **Failure scenario:** Người khác đọc 260815 (status phases còn `todo` dù #196 ship) + plan 220. Hai nguồn: UI never force vs luôn force linked; nút E khi G stale vs 0 nút in-tab. Re-open 260815 phase 5 → 3 nút no-force trở lại.
- **Evidence:**
  - `plans/260815-0911-.../plan.md:62` — "`?force=true` API-only; UI không force"
  - `:89-90` — "Regen guide → essay stale → nút essay"; "UI không force"
  - Phase 3:26,59 — superseded per-tab; đừng viết test giữ hành vi đó — **không** bảo strike success 260815
- **Suggested fix:** Overview follow-up **và** gạch ngang / "superseded by 260817-1846" trên đúng 2 success bullets + phase 4–5 title.

---

## Fact checks (không thành finding riêng)

| Claim | Verdict |
|---|---|
| `api-client.ts` regen ~812-852 | Đúng `:812-852` |
| Throttle `controller.ts:61,312-366` | Gần đúng. Const `:61`; handlers `:312-392`. `@Throttle` essay `:366` |
| `regenerate-surface-button.tsx:63-65` đóng dialog + `void onConfirm` | Đúng |
| `system-architecture.md` ~216 "zero generate affordances" | Đúng `:215` (đã stale sau #196) |
| 3 handler = 3 bucket, 1 chain không 429 | Đúng. `@nestjs/throttler@6.5.0` `generateKey` = `Class-handler-name` (`throttler.guard.js:148-150`). limit 2/60s/handler |
| GET/PATCH 0 AI | Đúng. `admin-question-learning-content.service.ts` parse-only; không `getOrGenerate*` |
| `generateOnDemand` deps không forward force | Đúng `:187-195` |
| `HANDLER_NAMES` không đụng nếu 0 handler mới | Đúng. List đã có 3 generate (`guard-wiring.test.ts:28-30`). Không nằm trong `generate.test.ts` |
| `generate.test.ts` 409 essay-without-deps | Đúng `admin-writing-questions.generate.test.ts:42-52` (guide throw, không cover validity stale) |
| Tracker per userId | **Sai trong 260815** (`plan.md:95`). Live `getTracker` = `req.ip` (`throttler.guard.js:141-143`). Plan 220 không lặp claim này |

GET/PATCH 0 AI và không endpoint mới: plan khớp code. Giữ.

---

## Unresolved questions

- Live Caddy/CF timeout trên `api.writebuddy.io.vn` — plan open; A không phụ thuộc 100s. 1 POST essay worst-case OpenAI 120s×retry vẫn có thể chết proxy. Không block plan.
- TanStack Router có reuse component khi đổi `$questionId` không 100% mọi version — code không `key`; giả định reuse là conservative. Vẫn phải key `failedStep` theo id.

---

Status: DONE
Summary: 8 findings (2 Critical, 5 High, 1 Medium). Resume không wire được với `mutateAsync(id)`; published abort sau G có thể tự chữa thành 3×current lệch; test path/RTL phantom; 3 mutation lẻ + hook factory phá force/generateBusy.
Concerns/Blockers: Sửa phase 1–3 trước cook — đặc biệt Finding 1, 2, 5, 6. Không đảo locked decisions.
