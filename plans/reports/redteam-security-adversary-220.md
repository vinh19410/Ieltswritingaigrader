# Red-team Security Adversary + Fact Checker — issue #220

Date: 2026-08-17  
Plan: `plans/260817-1846-admin-linked-3-tab-regenerate-learning-content/`  
Role: Fact Checker, attacker mindset (auth bypass, cache-bust, cost DoS, privilege, OWASP).  
Constraint: không đảo locked decisions (client 3 POST + `force=true`; G→C→E stop/resume; 1 nút section; hiện khi current; GET/PATCH 0 AI; không endpoint mới).

Không đọc code review lint/build. Chỉ grep/read đối chiếu claim.

---

## Fact Checker claim table

| # | Claim (plan) | Verdict | Evidence |
|---|---|---|---|
| 1 | 3 POST `generate-writing-guide\|collocations\|sample-essay` + `force==='true'` | **VERIFIED** | `admin-writing-questions.controller.ts:312-381` |
| 2 | Throttle `controller.ts:61,312-366`; 3 handler = 3 bucket; 1 chain không 429 | **VERIFIED** line+bucket; **FAILED** filename | Throttle `{limit:2,ttl:60000}` `:61,314,340,366`. File thật: `admin-writing-questions.controller.ts`. Key per-handler: `@nestjs/throttler@6.5.0` `throttler.guard.js:148-150` (`Class-handler-name`). Tracker = `req.ip` `:141-143`, không userId |
| 3 | Client `regenerateAdminQuestion*` ~812-852, chưa gửi `force` | **VERIFIED** | `apps/web/src/app/api-client.ts:812-852` |
| 4 | `generateOnDemand` deps **không** forward `force` | **VERIFIED** | `sample-essay-framework.service.ts:187-192` strip `force` |
| 5 | `assertEssayDependenciesCurrent` 409 essay lẻ | **VERIFIED** | controller `:373,401-413`; `admin-writing-questions.generate.test.ts:42-52` |
| 6 | Admin GET/PATCH 0 AI | **VERIFIED** | `admin-question-learning-content.service.ts:60-65,77-131`; controller comments `:146-148,245-247` |
| 7 | `shouldShowRegenerateButton` hide-on-current | **VERIFIED** (G/C còn hide `legacy`) | `admin-question-surface-flags.ts:30-37`; test `:49-61` |
| 8 | `regenerate-surface-button.tsx:63-65` đóng dialog rồi `void onConfirm()` | **FAILED** filename; **VERIFIED** behavior | File: `admin-question-regenerate-surface-button.tsx:61-66`. Comment "UI never sends `force`" `:28` |
| 9 | `docs/system-architecture.md` ~216 "zero generate affordances" | **VERIFIED** (dòng 215) | `docs/system-architecture.md:215` |
| 10 | Giữ `generate.test.ts` 409; không đụng `HANDLER_NAMES` | **FAILED** tên file; **VERIFIED** symbol | File: `admin-writing-questions.generate.test.ts`. `HANDLER_NAMES` đã có 3 generate `:10-31` |
| 11 | essay `sourceHash` = digest(G)+digest(C) | **UNVERIFIED** (thiếu field) | `sample-source-identity.ts:32-42` còn hash `task,type,prompt,imageUrl` |
| 12 | Task 1 C đọc `visualType` từ guide | **VERIFIED** | `collocation.service.ts:310-341` `buildTask1TypeGuidance` / `readGuideVisualType` |
| 13 | 260815: "Tạo tất cả" OOS + UI never force; phase 3 phải amend | **VERIFIED** gốc; **FAILED** "cần amend" | `260815-0911/.../plan.md:25-26` đã có Follow-up #220 + superseded phase 4–5; `:63` "UI không force" |
| 14 | `invalidateAllSurfaces` prefix `question-surface` | **VERIFIED** | `use-admin-question-mutations.ts:95-99` |
| 15 | `generateBusy` OR 3 mutation pending | **VERIFIED** | `admin-question-learning-surfaces.tsx:29-32` |
| 16 | Empty copy "nút bên dưới" / "tạo sau khi G+C current" | **VERIFIED** | `admin-question-learning-surface-shared.tsx:43-48` |
| 17 | Archived generate 409 | **VERIFIED** | controller `:394-398`; generate test `:26-40` |
| 18 | Phase 3 test "pattern RTL" `admin-question-learning-surfaces-tabs.test.tsx` | **FAILED** | File dùng `renderToStaticMarkup` (`test/admin-question-learning-surfaces-tabs.test.tsx:4,21`). `apps/web/package.json` **không** có `@testing-library/*` |
| 19 | Hook test cạnh hook sẽ chạy `pnpm --filter @writebuddy/web test` | **FAILED** | `apps/web/package.json:12` glob: `test/*.{ts,tsx}` + `src/app/components/*.test.ts`. **Không** `hooks/`, **không** `components/*.test.tsx` |
| 20 | Public GET 0 AI (ngầm nếu đọc "GET 0 AI" rộng) | **FAILED** nếu hiểu public | `writing-questions.controller.ts:54-99` — GET public **lazy-gen AI**, không AuthGuard |
| 21 | "Essay 409 không xảy ra nếu G+C vừa force-200" | **UNVERIFIED** nếu C fail sau `$unset` | Force C `$unset` trước AI (`collocation.service.ts:176-179`). Fail → C absent → `getCollocations` 404 → assert gom 409 (`controller.ts:410-412`) |
| 22 | Auth generate = admin only | **VERIFIED** | class `@UseGuards(AuthGuard, AdminGuard)` `:71-72`; Bearer only `auth.guard.ts:23-24`; allowlist `admin.guard.ts:16-28` |
| 23 | `forceMount` giữ draft tới `generatedAt` đổi | **VERIFIED** | `admin-question-learning-surfaces.tsx:45-50`; `useSurfaceDraft` `:25-39` |

---

## Finding 1: Force `$unset` trước persist — published cache thủng, public GET không auth đốt AI + ghi đè QC

- **Severity:** Critical
- **Location:** Phase 1 Architecture / Success "3×200 → validity current"; plan.md locked #5 (toast published); kongming "Confirm/toast là mitigation v1"
- **Flaw:** Plan coi `?force=true` là flip cache-miss vô hại. Code **xóa cache rồi mới gọi AI**. Fail/timeout giữa chừng = đề **published** mất surface. Public GET không guard, `getOrGenerate*` trả cache miss → **ai đó (kể cả anonymous)** sinh lại nội dung chưa QC.
- **Failure scenario:** Admin bấm nút trên đề live 3×current (locked: nút vẫn hiện). G force `$unset writingGuide` rồi OpenAI 503/timeout. Tab admin 404. Student/crawler `GET /writing-questions/:id/writing-guide` → AI mới, không review. Admin force-write dùng `writingGuide: {$exists:false}` — nếu public đã ghi, persist admin fail ("Question source changed"), pipeline stop, site phục vụ guide lạ. Lặp với C (`$unset collocationSuggestions`).
- **Evidence:**
  - `$unset` rồi mới pay: `writing-guide.service.ts:294-298`, `collocation.service.ts:176-179`, `sample-essay-framework.service.ts:174-178`
  - Option comment cố ý: `writing-surface-generation-options.ts:17-19`
  - Admin persist force yêu cầu field absent: `writing-guide.service.ts:365-375`
  - Public GET không `UseGuards`, gọi generate: `writing-questions.controller.ts:54-99`
  - Admin GET 0 AI 404 khi absent: `admin-question-learning-content.service.ts:77-81`
  - Plan chỉ toast abort-sau-G-200; **không** nói cửa sổ cache-empty hay public write-race
- **Suggested fix:** Không đảo nút-hiện-khi-current. Đổi force: generate vào buffer / CAS ghi đè **không** `$unset` trước commit; fail → giữ cache cũ. Plan bắt buộc test: force throw sau `$unset` → public GET không được tạo lỗ; persist admin không thua public lazy. Không endpoint mới.

## Finding 2: Plan kích hoạt force trên published current — biến API-only footgun thành UX mặc định

- **Severity:** High
- **Location:** plan.md locked #4; Phase 2 visibility; 260815 "UI không force"
- **Flaw:** 260815 cố ý `?force=true` API-only vì QC re-roll. #220 override **một** action nhưng đặt nó lên mọi đề published + 3×current. Confirm dialog không phải control: không server-side second factor, không idempotency key, replay `force=true` luôn `$unset` + trả tiền.
- **Failure scenario:** Session admin (XSS/token Clerk) hoặc admin nhầm: 1 confirm → 3 force. Throttle 2/60s **per handler per IP** (`throttler.guard.js:141-150`) — cùng IP ~2 chain/phút; đổi IP = không trần. Mỗi hop `$unset` published. Không có audit event riêng ngoài `operatorUserId` usage log.
- **Evidence:**
  - UI hiện tại **cấm** force: `admin-question-regenerate-surface-button.tsx:28`; client không query `force` `api-client.ts:812-852`
  - Nút ẩn khi current: `shouldShowRegenerateButton` `:30-37` — plan **bỏ** gate này
  - Auth = Bearer + allowlist, không step-up: `auth.guard.ts:23-36`, `admin.guard.ts:21-28`
  - 260815:63 "UI không force"; plan.md locked #4 hiện khi current
- **Suggested fix:** Giữ visibility (locked). Thêm control **server**: idempotency/`If-Match` generatedAt; refuse force nếu persist trước chưa xong; log `force=true` rõ. Confirm client không đủ.

## Finding 3: C force fail + `generateOnDemand` nuốt C → essay public không collocation / lệch visualType

- **Severity:** High
- **Location:** Phase 1 "Essay 409 deps không xảy ra nếu G+C vừa force-200"; locked #7 (không force deps)
- **Flaw:** C `validity` **chỉ** so version stamp, không hash guide. Sau G 200, C vẫn `current` dù `visualType` đổi. C force `$unset` rồi fail → C gone. Public `GET .../sample-essay` không `assertEssayDependenciesCurrent`; `generateOnDemand` gọi C **không force**, C reject → **warn + essay không anchor collocation**.
- **Failure scenario:** Pipeline G 200, C 503 sau `$unset`. Resume nhớ `failedStep=collocations`. Trong lúc đó student mở bài mẫu. Public gen essay với C absent (`digestCachedSurface` = `'absent'`). Persist essay. Admin retry force C → essay lại stale → student kế **lại** lazy-gen. Task 1: C cũ (nếu chưa unset) vẫn `current` + visualType guide mới — đúng lý do phải G→C, nhưng abort-sau-G **public đã ăn** cặp lệch. Toast admin không tới student.
- **Evidence:**
  - C validity = version only: `admin-question-learning-content.service.ts:96-108`
  - Guide validity = schema version only: `:90-92`
  - C fail nuốt: `sample-essay-framework.service.ts:193-203`
  - Public lazy essay: `sample-essay.service.ts:26-41` + controller `:86-99`
  - `absent` ≠ có C: `sample-source-identity.ts:27-29`
  - visualType từ guide: `collocation.service.ts:310-341`
  - Locked #7: không forward force vào deps — **không đảo**; plan phải treat public essay như kênh ghi song song
- **Suggested fix:** Phase 1 risk/test: abort sau G và sau C-`$unset`. Không dựa toast. Có thể: fail C restore snapshot; hoặc public serve-stale essay khi hash lệch thay vì gen (đổi public — ngoài scope trừ khi owner chấp nhận). Tối thiểu: plan ghi rõ student-facing integrity **không** có control.

## Finding 4: Test plan phantom — sai glob + bịa RTL → CI xanh không chứng minh G→C→E/`force`

- **Severity:** High
- **Location:** Phase 1 step 2 + Related files; Phase 3 Architecture/Related/Success
- **Flaw:** Đường file test **không nằm trong** script web. "RTL" không tồn tại trong web package. Suite hiện SSR markup — không click, không `fetch`, không pending.
- **Failure scenario:** Dev viết `hooks/use-admin-question-mutations-regenerate-all.test.ts` và `components/...button.test.tsx`. `pnpm --filter @writebuddy/web test` **bỏ qua**. `test:ci` vẫn xanh. Quên `?force=true` (phase 1 tự nhận no-op khi current) **lọt production**. Double-click / resume / mid-chain không ai chạy.
- **Evidence:**
  - Plan: `apps/web/src/app/hooks/use-admin-question-mutations-regenerate-all.test.ts`; `apps/web/src/app/components/admin-question-regenerate-linked-learning-content-button.test.tsx`
  - Glob thật: `apps/web/package.json:12` — `test/*.test.ts test/*.test.tsx src/app/components/*.test.ts`
  - Không hook test dir; không RTL dep (`apps/web/package.json` toàn bộ)
  - "RTL" cite file SSR: `apps/web/test/admin-question-learning-surfaces-tabs.test.tsx:4-26`
- **Suggested fix:** Test runner-able: `apps/web/test/*.test.ts` mock `fetch`. Extract pure `runLinkedRegenerate(...)` khỏi hook (node:test, không cần RTL). Mở rộng glob **trước** nếu muốn colocate. Phase 3 đừng viết "RTL".

## Finding 5: 401 `handleUnauthorized` full-page redirect phá resume — re-force G trên published đã `$unset`

- **Severity:** High
- **Location:** Phase 1 Risk "Token Clerk hết giữa chuỗi"
- **Flaw:** Plan: 401 → stop, invalidate, toast; user bấm lại (chấp nhận force G lần 2). Code thật: **mọi** `authFetch` 401 gán `window.location` sign-in. `failedStep` in-memory chết. Không toast pipeline. Sau login, user = run mới từ G.
- **Failure scenario:** G 200 (guide mới published). C 401 (token hết ~45–180s). Browser đá khỏi `/admin`. Resume mất. Public đã thấy G mới + C cũ / hoặc C đang `$unset`. User vào lại, bấm lần 2 → force G **lần nữa** (locked chấp nhận) + `$unset` guide vừa QC. Clerk `getToken()` mỗi hop (`auth-token-provider.tsx:7`, `api-client.ts:18-22`) giảm 401 nhưng **không** loại; plan không cấm redirect.
- **Evidence:**
  - `api-client.ts:25-28` `handleUnauthorized`; `:31-38` `authFetch` luôn gọi
  - Resume "in-memory; reload = từ G": phase-01 Architecture
  - Chain dài 45–180s: plan.md locked #5
- **Suggested fix:** `authFetch` option `skipRedirect` cho pipeline; giữ failedStep; 401 không navigate. Refresh token **trước** mỗi hop. Vẫn 3 POST (locked).

## Finding 6: `generateBusy` / 1 mutation — plan không khóa 1 hook instance → PATCH giữa `$unset`

- **Severity:** High
- **Location:** Phase 1 "1 isPending ôm chuỗi"; Phase 2 "`generateBusy` = mutation all isPending"; Architecture "Button → mutateAsync"
- **Flaw:** RQ `isPending` **per hook instance**, không global. Hiện parent gọi `useAdminQuestionMutations` cho generate; **mỗi tab gọi lại** cho Save (`guide-tab.tsx:45`, `collocations-tab.tsx:41`, `sample-essay-tab.tsx:66`). Chỉ an toàn vì `mutateAsync` sống ở parent. Phase 2 dễ nhét mutation vào `RegenerateLinkedLearningContentButton` → parent `isPending===false` → Save/Re-anchor **mở** suốt 45–180s.
- **Failure scenario:** G force `$unset` + AI. Admin Save guide (PATCH) ghi `writingGuide`. Force persist `exists:false` miss → 503. Hoặc PATCH sau persist, C/E neo bản tay/lẫn AI. Essay CAS `generatedAt`/`sourceHash` (`sample-essay-framework.service.ts:216-224`) không chặn PATCH **guide**.
- **Evidence:**
  - 2+ hook instance: `admin-question-learning-surfaces.tsx:24-28` vs tab files trên
  - Save disable chỉ `generateBusy` prop: `guide-tab.tsx:119`; essay `:164-168`
  - Plan không nói "gọi hook 1 lần ở parent / mutationKey + useMutationState"
- **Suggested fix:** Phase 2 bắt buộc: parent owns `mutateAsync` + `isPending`; button dumb. Hoặc `mutationKey` cố định + `useMutationState`. Test: Save disabled khi chain pending **qua boundary component**.

## Finding 7: 429 / timeout-success không có trong plan — retry đốt force + published nửa vời

- **Severity:** Medium
- **Location:** plan.md success "1 chain không 429"; Phase 1 tests; Phase 3 smoke
- **Flaw:** 1 chain 1 hit/handler = không 429 (**verified**). Lần 3 **cùng** handler/60s (retry sau timeout, 2 admin, 2 câu hỏi liên tiếp cùng IP) = 429. Client timeout ≠ server fail — đã biết với watermark; generate **còn nặng hơn** vì `$unset` đã commit. Plan test không cover 429 hay timeout-sau-persist.
- **Failure scenario:** G chạy > proxy/browser; server vẫn persist. Client `failedStep=writing-guide`, invalidate. Tab đã hiện guide mới. Retry force G lại. Hoặc C 429 sau G 200: stop, published G mới + C cũ; public lazy essay (Finding 3). `authFetch` không `AbortSignal.timeout` (`api-client.ts:31-38`) — treo tới khi fail mạng.
- **Evidence:**
  - Limit 2/60s: controller `:61`
  - Watermark hedge sẵn: `use-admin-question-mutations.ts:36-45,149-156` — generate không có
  - Researcher: OpenAI 120s/call: `plans/reports/researcher-01-linked-regenerate-orchestration.md:47-48`
  - Plan open question: "Live Caddy/CF timeout chưa inspect"
- **Suggested fix:** Trước retry, GET admin surface (0 AI, locked) — nếu `generatedAt` mới thì **đừng** force lại bước đó (vẫn resume C/E). Map 429 → đợi, không nhảy step. Không mega-POST.

## Finding 8: Claim đường file / amend 260815 / sourceHash — implementer grep sai chỗ

- **Severity:** Medium
- **Location:** Phase 1 Related (`controller.ts`); Phase 2 (`regenerate-surface-button.tsx:63-65`); Phase 3 (`generate.test.ts`, amend 260815)
- **Flaw:** Tên file sai. Phase 3 "amend 260815 5–10 dòng" **đã nằm trong** `260815-0911/.../plan.md:25-26`. `sourceHash = digest(G)+digest(C)` thiếu identity đề — test "hash = digest(G mới)+digest(C mới)" fail nếu so đúng hàm.
- **Failure scenario:** Cook tìm `controller.ts` / `generate.test.ts` / `regenerate-surface-button.tsx` → không thấy. Amend đè Overview 260815 (phase 3 tự cảnh). Test hash tự chế ≠ `createSampleSourceHash`.
- **Evidence:**
  - Thật: `admin-writing-questions.controller.ts`, `admin-question-regenerate-surface-button.tsx`, `admin-writing-questions.generate.test.ts`
  - Hash đủ field: `sample-source-identity.ts:32-42`
  - Follow-up đã viết: `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/plan.md:25-26`
- **Suggested fix:** Sửa cite. Phase 3: skip rewrite nếu follow-up đã đủ. Test gọi `createSampleSourceHash` (hoặc contract tương đương), đừng tự ghép 2 digest.

---

## Scout / edge (không trùng finding trên, ngắn)

- In-flight dedupe **shared** admin+public (cùng singleton `AdminModule` import `WritingQuestionsModule`, `admin.module.ts:27-30`). Force chờ public rồi `$unset` — đúng comment, vẫn cửa sổ empty sau fail.
- `useAdminQuestionMutations` `describeAdminQuestionMutationError` map **mọi** 409 → "trùng lặp" (`:29-34`). Archived 409 / essay deps 409 sẽ toast **sai** nếu chain reuse helper này.
- Phase 2 helper `shouldShowLinkedRegenerateButton({ archived })` vs success "Archived: **disabled**" vs step 1 "hide/disable" — mơ hồ hide vs disable.
- Scout report trỏ path repo gốc `.../personal/Ieltswritingaigrader/...` không phải worktree — đừng copy path.

## Không đảo (verified, audit không đủ lật)

- 3 POST + `force=true` client: endpoint+query đã có (`controller.ts:318-381`).
- Không forward force vào deps: `sample-essay-framework.service.ts:187-192`.
- GET/PATCH admin 0 AI: `admin-question-learning-content.service.ts:60-65`.
- Nút hiện khi current: product lock; mitigation = harden `$unset`, không ẩn nút.

## Positive (chỉ để calibrate)

- Generate routes đã `AuthGuard+AdminGuard`; archived 409; essay lẻ 409. Lỗ không phải missing auth — là **force cache-bust × public lazy-gen không auth**.

## Recommended actions

1. Sửa force persist (Finding 1) **trước** cook UI — không thì nút published current (Finding 2) mở lỗ mỗi click.
2. Viết lại phase 1/3 test paths theo glob thật; extract runner thuần (Finding 4).
3. `skipRedirect` + resume + GET-before-reforce (Finding 5, 7).
4. Spec hook instance / Save lock (Finding 6).
5. Test abort G / C-`$unset` vs public GET essay (Finding 3).
6. Sửa cite file; đừng amend 260815 lần 2 (Finding 8).

## Unresolved questions

- Live Caddy/CF `api.writebuddy.io.vn` orange-cloud / timeout — plan open, **vẫn** open. Ảnh hưởng Finding 7, không gỡ Finding 1.
- Có >1 replica API không? `inFlight` process-local (`deploy` note `system-architecture.md:222`). Replica 2: public miss không join admin inFlight → double AI + write race lớn hơn.

---

Status: DONE_WITH_CONCERNS  
Summary: Plan fact phần endpoint/force/deps/GET-PATCH-0-AI đúng; sai tên file, RTL, test glob, amend 260815 đã có. Lỗ thật: force `$unset` + public GET không auth trên đề published — toast không phải control.  
Concerns/Blockers: Không cook khi chưa chốt persist-without-unset (hoặc restore snapshot) + test path chạy được trong `apps/web` test script.
