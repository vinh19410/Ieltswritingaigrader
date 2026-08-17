# Red team — Assumption Destroyer + Fact/Contract

Date: 2026-08-17  
Plan: `plans/260817-1846-admin-linked-3-tab-regenerate-learning-content/`  
Roles: Fact Checker + Contract Verifier  
Scope: plan only. Grep/read vs codebase. Không lint/build/test. Không đảo locked (3 POST + `force=true`; G→C→E stop/resume; 1 nút section; hiện khi current; GET/PATCH 0 AI; 0 endpoint mới).

Mục tiêu: phá 8 giả định load-bearing. Mỗi cái gãy → success criteria (3×200 + `sourceHash` = digest(G mới)+digest(C mới); mid-chain không gọi E; retry không force bước 200; 1 chain không 429; GET/PATCH 0 AI) không còn đúng.

---

## Finding 1: "3 handler = 3 bucket ⇒ 1 chain không 429" — đúng toán, sai prod

- **Severity:** High
- **Location:** Phase 1 Architecture "Throttle"; plan Success "1 chain không 429"
- **Flaw:** Bucket per-handler **có** (`Class-handler-name-tracker`). Tracker **không** phải userId. `getTracker = req.ip`. `main.ts` không `trust proxy`. Caddy `reverse_proxy localhost:9001` → socket IP = `127.0.0.1` cho **mọi** admin. Limit 2/60s **toàn fleet / handler**. Nút luôn hiện khi 3×current (locked #4) = reroll là happy path. Resume-from-G (reload/401) đốt thêm 1 hit G.
- **Failure scenario:** Admin A chain Q1 (G hit 1). Trong 60s: A reroll Q1 hoặc Q2 (G hit 2). Admin B (cùng VPS) bấm linked → G **429**. Hoặc: G timeout (Finding 7), client nghĩ fail, retry từ G (hit 2), fail nữa, retry 3 → 429. Success "1 chain không 429" chỉ đúng trong hộp chân không 1 user 1 IP 0 retry. Plan bán throttle như non-issue.
- **Evidence:**
  - `apps/api/src/admin/admin-writing-questions.controller.ts:61,314,340,366` — `@Throttle` 2/60s × 3 handler
  - `apps/api/node_modules/@nestjs/throttler/dist/throttler.guard.js:141-143,148-150` — `req.ip`; key `Class-handler-name`
  - `apps/api/node_modules/@nestjs/throttler/README.md:136-138` — **bắt** trust proxy sau reverse proxy
  - `apps/api/src/main.ts:17-32` — 0 `set('trust proxy')`
  - `apps/api/src/app.module.ts:41-45,73-74` — global 60/60 + `ThrottlerGuard`
  - `docs/deployment-guide.md:306-311` — Caddy → localhost:9001
  - Plan locked #4; Phase 1:41,43
- **Suggested fix:** Ghi rõ 429 khi ≥3 `generate-writing-guide` / 60s / IP (prod = 1 IP). Copy confirm: đừng spam reroll. Resume-from-G sau timeout = đốt slot. Không viết "1 chain không 429" như bảo chứng prod. (Không nới limit — ngoài locked; document failure.)

---

## Finding 2: "Essay 409 không xảy ra nếu G+C vừa force-200" — vừa sai, vừa ngược

- **Severity:** High
- **Location:** Phase 1 Architecture "Essay 409 deps không xảy ra nếu G+C vừa force-200"; locked #7
- **Flaw:** `assertEssayDependenciesCurrent` **không** hỏi "G/C vừa force". Nó hỏi `validity === 'current'`. G/C validity = **version stamp**, không neo nhau. C `current` khi `version === COLLOCATION_PROMPT_VERSION` dù `visualType` guide đã đổi. Catch-all: **mọi** lỗi GET (404 parse, mongo) → 409 deps. `generate.test.ts` chỉ cover `getWritingGuide` throw, không cover G+C 200 rồi E 409.
- **Failure scenario A (409 vẫn tới):** G 200, C 200. E assert GET G/C. Transient NotFound/parse → 409. Client `failedStep='sample-essay'`. Resume E → 409 loop. Toast "Cần hướng dẫn và collocations current" dù cả hai vừa 200. Nếu cook copy `describeAdminQuestionMutationError` (`:29-32`) → toast **"trùng lặp"**.
- **Failure scenario B (409 *không* tới — tệ hơn):** G force-200, C fail / skip / timeout. C cũ vẫn `validity: current`. E nếu bị gọi (resume leak A→B, generateBusy gãy, cook gọi E sớm) **không** 409. Essay hash = digest(G mới)+digest(C cũ). Task 1 C vẫn `readGuideVisualType` cũ (`collocation.service.ts:317-327`). Success `sourceHash = digest(G mới)+digest(C mới)` chết. 409 không phải lưới an toàn.
- **Evidence:**
  - `apps/api/src/admin/admin-writing-questions.controller.ts:401-413` — validity + catch → 409
  - `apps/api/src/admin/admin-question-learning-content.service.ts:92,107,128` — G/C = version; essay = `hashMatches`
  - `apps/api/src/ielts-writing-framework/sample-source-identity.ts:27-40`
  - `apps/api/src/admin/admin-writing-questions.generate.test.ts:42-52` — throw ≠ stale
  - `apps/web/src/app/hooks/use-admin-question-mutations.ts:29-32` — mọi 409 = trùng lặp
- **Suggested fix:** Đừng dựa 409 cho linkage. Resume E chỉ khi **cùng lần chạy** đã thấy C 200. Banner khi G mới + C chưa chạy trong chain. Test: C version-current + G mới → nếu E lẻ thì 409 **hoặc** document rằng 409 không bắt case này (locked #7 giữ assert).

---

## Finding 3: `invalidateAllSurfaces` prefix **không** = "3 tab phản ánh pipeline"

- **Severity:** High
- **Location:** Phase 1 Requirements "invalidateAllSurfaces sau mỗi bước (tab refetch)"; Success "Invalidate prefix `question-surface`"
- **Flaw:** Prefix match **có** (`["admin","question-surface",id]` → 3 kind). `forceMount` + `retry: false` → 3 observer active. Plan suy ra: UI = server. Sai vì: (1) `void` — không await, hop sau không đợi refetch; (2) mỗi hop bắn 3 surface GET + question + list qua `authFetch` — 401 GET gọi `handleUnauthorized` **unload trang**, cắt C/E; (3) public keys `["sample-essay", id]` / `["writing-guide", id]` **không** invalidate — visitor cache 5 phút; (4) sau G, C validity vẫn current (Finding 2) → refetch khoe 2–3×current giữa chuỗi.
- **Failure scenario:** Published. G 200. `void invalidateAllSurfaces`. 5 GET. Một GET 401 (session) → `window.location.href` sign-in. Chain chết, `failedStep` chết. Hoặc: refetch xong, G current + C current (cũ) + E stale; visitor public GET essay persist G_mới+C_cũ; refetch sau (staleTime 30s / focus off) → **3×current**. Admin tin xong. Prefix "đã refetch 3 tab" = đúng máy, sai nghĩa.
- **Evidence:**
  - `apps/web/src/app/hooks/use-admin-question-mutations.ts:95-100,216,220` — prefix; hiện `void`
  - `apps/web/src/app/server-state-query-options.ts:48-55,249-277` — public `sample-essay` vs admin `question-surface`
  - `apps/web/src/app/components/admin-question-learning-surfaces.tsx:45-50` — forceMount
  - `apps/web/src/app/api-client.ts:25-38,750-752` — 401 → redirect; comment cấm public GET
  - `apps/web/src/app/components/admin-question-learning-surface-shared.tsx:25-32` — draft reset theo `generatedAt`
- **Suggested fix:** Await invalidate **sau E** (giữa hop: chỉ kind vừa xong). 401 GET không được `handleUnauthorized` nếu mutation còn chạy — hoặc document "mọi 401 = chết chain". Banner "pipeline chưa xong" tới khi E 200. Đừng claim prefix = 3 tab đúng.

---

## Finding 4: `force?: boolean` default false **không** giữ caller khác no-force — vì caller khác không đi qua default

- **Severity:** High
- **Location:** Phase 1 Requirements `force?: boolean`; "Default `false` để không mở force cho caller khác"; Related "3 mutation lẻ có thể giữ"
- **Flaw:** 3 client fn hôm nay **0** param force. Đúng 1 caller/fn: 3 mutation `(id) => regenerate*(id)`. Thêm optional default false **không đổi** 3 dòng đó — chúng mãi no-force. Phase 1 gợi ý giữ 3 mutation "cho pipeline" = compose `mutateAsync(id)` → 3×current = cache hit, 3×200, 0 AI, toast "Đã tạo lại". Public `generateOnDemand` (caller backend, không phải client default) **không bao giờ** nhận force từ UI — giả định "caller khác no-force" đúng và **đó là lỗ** (Finding 6).
- **Failure scenario:** Cook thêm `force?` vào client, quên sửa 3 mutation / pipeline gọi mutation lẻ. Hook test mock fetch không assert query (hoặc file không chạy — Finding 9). Ship: bấm "Tạo lại cả 3" trên 3×current = no-op. Đúng bug plan sinh ra để sửa.
- **Evidence:**
  - `apps/web/src/app/api-client.ts:812-852` — 0 `force` query
  - `apps/web/src/app/hooks/use-admin-question-mutations.ts:213,225,237` — **duy nhất** 3 caller
  - `apps/web/src/app/components/admin-question-learning-surfaces.tsx:56,64,73` — UI gọi 3 mutation
  - `apps/api/src/writing-questions/writing-guide.service.ts:108` — no-force = cache
  - `apps/api/src/writing-questions/collocation.service.ts:85-93`
  - `apps/api/src/writing-questions/sample-essay-framework.service.ts:162-163`
  - Phase 1:21,48,63-64
- **Suggested fix:** Pipeline **chỉ** `regenerate*(id, { force: true })`. Phase 2 **xóa** 3 mutation export. Cấm "giữ cho pipeline". Test URL `force=true` **phải chạy** (Finding 9).

---

## Finding 5: Resume in-memory **không** thỏa locked #2 ngoài happy-path 1 mount

- **Severity:** Critical
- **Location:** Phase 1 Resume "closure/state"; Phase 2 `mutateAsync(questionId)`; locked #2; Success "retry không POST lại bước đã 200"
- **Flaw:** `failedStep` không có contract: không key `questionId`, không vào `mutate()` vars, Phase 2 chỉ truyền `id`. RQ mỗi `mutate()` = `mutationFn` mới. Route `$questionId` **reuse** `AdminQuestionEditPage` (0 `key`). 401 = hard nav (`authFetch`), không "toast rồi bấm lại". Reload = từ G — plan chấp nhận — **cộng** Finding 1 = 429. Hook test cạnh hook **không nằm** test glob → resume không có gate.
- **Failure scenario:**
  1. Đề A: G 200, C fail. `failedStep=collocations` sống trên instance hook.
  2. Đổi URL đề B, cùng component. Bấm nút → skip G của B, force C→E. Guide B cũ. Invariant chết.
  3. Hoặc C 401 → sign-in. State chết. Login = từ G. Published: Finding 6 trong lúc login. Retry G lần 2–3 → 429 (Finding 1). Success "retry không force bước 200" fail trên mọi path thật trừ "ngồi im cùng đề, không 401, không F5".
- **Evidence:**
  - Phase 1:23,43; Phase 2:33
  - `apps/web/src/routes/admin/questions.$questionId.tsx:8-10`
  - `apps/web/src/app/components/admin-question-edit-page.tsx:129-133` — 0 `key={questionId}`
  - `apps/web/src/app/api-client.ts:25-38,812-851`
  - `apps/web/src/app/auth-token-provider.tsx:5-7`
  - `apps/web/package.json:12` — test **không** load `src/app/hooks/*`
- **Suggested fix:** `failedStep` map `{questionId → step}`. Đổi id / 3×200 / unmount → reset. `mutationFn` đọc step **đúng** id. Ghi 401 = mất resume. `key={questionId}` trên surfaces. Test glob phải load hook test: fail C trên A rồi mutate B → POST G của B.

---

## Finding 6: "deps `generateOnDemand` không force" là lỗ, không phải lá chắn

- **Severity:** Critical
- **Location:** Plan locked #7; Phase 1 NFR "Không forward `force` vào deps"; Success 3×200 + hash
- **Flaw:** Claim đúng code (`depOptions` strip `force`). Plan dùng như an toàn: E không đốt lại G/C. Cùng hàm là **public lazy-gen**. Sau G force, C chưa chạy: public `GET .../sample-essay` → `getOrGenerateSampleEssay` → `generateOnDemand()` 0 options → C cache-hit version cũ → persist essay `current` với hash(G mới, C cũ). Admin invalidate (Finding 3) thấy 3×current. CAS E (`:277-302`) đua persist public → 503 "Question source changed" — không phải 409.
- **Failure scenario:** Published 3×current. Confirm. G 200. C 5xx/timeout/401. Visitor mở đề. Essay current lệch. Toast biến. Nút vẫn hiện. Admin không retry. Task 1: C `visualType` cũ. Invariant #200 chết. Resume C→E sau đó: public in-flight + admin force `$unset` + CAS — 1 bên 503, spend mồ côi. Success "3×200 ⇒ hash G mới+C mới" không còn điều kiện đủ: 3×current có thể có **không** qua E.
- **Evidence:**
  - `apps/api/src/writing-questions/sample-essay-framework.service.ts:89-103,174-209,187-195,277-302`
  - `apps/api/src/writing-questions/sample-essay.service.ts:26-41`
  - `apps/api/src/writing-questions/writing-questions.controller.ts:86-91`
  - `apps/api/src/writing-questions/collocation.service.ts:85-93,317-327`
  - `apps/api/src/admin/admin-question-learning-content.service.ts:107,128`
  - Kongming: public không force C → essay neo G mới + C cũ
- **Suggested fix:** Không lock public (locked). Banner cứng tới E 200. Retry **luôn** C→E dù essay đã `current` (hash có thể là G_mới+C_cũ). Test: persist public giữa G và C fail → click 2 vẫn POST C+E `force=true`.

---

## Finding 7: "A không phụ thuộc giả định 100s" — sai. A phụ thuộc mỗi hop < proxy timeout

- **Severity:** Critical
- **Location:** Plan Open questions; researcher-01 "A an toàn nhất"; Phase 2 confirm `~45–180s`
- **Flaw:** Approach A bỏ mega-request. **Không** bỏ wall-clock 1 surface. Essay: `createGradingOpenAiClient` 120s + `maxRetries: 1` + loop `initial`+`repair` → worst ~4×120s / 1 POST. G/C: `new OpenAI({ apiKey, baseURL })` **không** set timeout → SDK **600s**. Watermark đã thừa nhận proxy timeout ≠ server fail. Caddy docs = 0 timeout; live Caddy/CF **chưa** đọc. CF 100s (nếu orange) giết **E**, không cần mega POST. Client `authFetch` 0 `AbortSignal.timeout`. Timeout → client fail, server có thể 200 → resume-from-G (Finding 5) + 429 (Finding 1) + published lazy (Finding 6).
- **Failure scenario:** Essay repair chậm >100s. Client 524/504. `failedStep=sample-essay` hoặc, nếu fetch abort không rõ, coi cả chain fail. User bấm lại. G force lần 2 (reload/leak) hoặc E force lần 2 (server đã persist). Success 3×200 không đạt trên UI. Plan open question tự miễn trừ — **không** miễn. A vẫn sống/chết theo timeout 1 hop.
- **Evidence:**
  - `apps/api/src/grading/grading-openai-runtime.ts:3-9,34-39`
  - `apps/api/src/ielts-writing-framework/validated-writing-generation.ts:58-60`
  - `apps/api/src/writing-questions/sample-essay-framework.service.ts:11,56,230`
  - `apps/api/src/writing-questions/writing-guide.service.ts:84` — 0 timeout
  - `apps/api/src/writing-questions/collocation.service.ts:63` — 0 timeout
  - `apps/api/node_modules/openai/client.js:104,524` — `DEFAULT_TIMEOUT = 600000`
  - `apps/web/src/app/hooks/use-admin-question-mutations.ts:36-45` — watermark proxy timeout
  - `apps/web/src/app/api-client.ts:31-38`
  - `docs/deployment-guide.md:7,306-311`
  - Plan `:91`
- **Suggested fix:** Ghi A **phụ thuộc** 1 hop < live proxy. Copy confirm: essay có thể >60s; timeout ≠ server fail (như watermark). Resume E không force G khi client timeout sau G/C 200. Đo live `api.writebuddy.io.vn` trước khi claim 180s OK. Không đảo A→B.

---

## Finding 8: "GET/PATCH 0 AI" đúng admin service — sai biên giới hành vi

- **Severity:** High
- **Location:** Locked #8; Phase 1 NFR; Phase 3 "không weakening test GET/PATCH 0 AI"; Success "GET/PATCH vẫn 0 AI"
- **Flaw:** `AdminQuestionLearningContentService` 0 generator — test arity 1. Plan không sửa GET/PATCH. **Không** có nghĩa pipeline 0 AI trên GET. Public `GET /writing-questions/:id/writing-guide|collocations|sample-essay` = `getOrGenerate*`. Comment `api-client.ts:750-752` đã cấm admin gọi chúng **vì** AI. Sau G force published, visitor GET essay = AI (Finding 6). Admin invalidate chỉ GET admin (0 AI) — **không** chặn public GET. Success criteria có thể xanh (admin GET/PATCH files nguyên) trong khi production GET đốt token và ghi essay lệch.
- **Failure scenario:** QC tick "GET/PATCH 0 AI" vì không đụng `admin-question-learning-content.service.ts`. Publish + bấm linked + abort G. User học GET bài mẫu → AI + persist G_mới+C_cũ. Plan tuyên bố 0 AI trên GET. Nói dối theo threat model (published question, public GET).
- **Evidence:**
  - `apps/api/src/admin/admin-writing-questions.controller.ts:149-159,248-280` — GET/PATCH → learningContent only
  - `apps/api/src/admin/admin-question-learning-content.service.test.ts:206-210` — arity 1, 0 AI
  - `apps/api/src/writing-questions/writing-questions.controller.ts:54-91` — public GET = generate
  - `apps/web/src/app/api-client.ts:750-752`
  - `docs/deployment-guide.md:7` — public sample-essay GET lazy-generate
- **Suggested fix:** Giữ locked #8 (đừng nhét AI vào admin GET/PATCH). Viết đúng: **admin** GET/PATCH 0 AI; **public** GET vẫn AI; pipeline published làm public GET thành spend. Phase 3 đừng để câu "GET/PATCH 0 AI" đứng một mình trên architecture.

---

## Finding 9: Phase 3 "RTL + hook test" là phantom — giả định được "chứng minh" trên giấy

- **Severity:** High
- **Location:** Phase 1 Related/Steps; Phase 3 Architecture
- **Flaw:** `apps/web` test script: `test/*.test.ts(x)` + `src/app/components/*.test.ts`. **Không** `hooks/*`, **không** `components/*.test.tsx`. Phase 3 gọi `admin-question-learning-surfaces-tabs.test.tsx` là RTL — file là `renderToStaticMarkup`, 0 click. `@testing-library/react` không có trong `apps/web/package.json`. Success phase 1 (order, force, resume, mid-chain) không có runner.
- **Failure scenario:** Cook viết đúng file Phase 1/3. `pnpm --filter @writebuddy/web test` xanh vì **bỏ qua**. Finding 1–6 ship. Plan tự tin vì "có test".
- **Evidence:**
  - `apps/web/package.json:12`
  - `apps/web/test/admin-question-learning-surfaces-tabs.test.tsx:4,17-25`
  - Phase 1:49; Phase 3:31,35
- **Suggested fix:** Đặt test dưới `apps/web/test/*.test.ts` **hoặc** sửa script. Hook mock `fetch`. Surfaces: SSR 1 nút + 0 label in-tab. Đừng ghi RTL.

---

## Caller inventory (planned-change symbols)

| Symbol | Def | Callers (count + file:line) |
|---|---|---|
| `regenerateAdminQuestionWritingGuide` | `api-client.ts:812` | **1** — `use-admin-question-mutations.ts:213` (import `:18`) |
| `regenerateAdminQuestionCollocations` | `:826` | **1** — `:225` (import `:16`) |
| `regenerateAdminQuestionSampleEssay` | `:840` | **1** — `:237` (import `:17`) |
| `regenerateWritingGuideMutation` | `use-admin-question-mutations.ts:212,259` | **1 UI** — `learning-surfaces.tsx:25-30,56` |
| `regenerateCollocationsMutation` | `:224,260` | **1 UI** — `:26-31,64` |
| `regenerateSampleEssayMutation` | `:236,261` | **1 UI** — `:27-32,73` |
| `invalidateAllSurfaces` | `:95-100` (không export) | **6** — regen onSuccess/onError `:216,220,228,232,240,244` |
| `shouldShowRegenerateButton` | `admin-question-surface-flags.ts:30` | **3 UI + test** — `guide-tab.tsx:67`; `collocations-tab.tsx:65`; `sample-essay-tab.tsx:101`; `surface-flags.test.ts:7,49-61` |
| `RegenerateSurfaceButton` | `regenerate-surface-button.tsx:29` | **3** — `guide-tab.tsx:72`; `collocations-tab.tsx:70`; `sample-essay-tab.tsx:106` |
| `generateOnDemand` | `sample-essay-framework.service.ts:63` | **2 prod** — `admin-writing-questions.controller.ts:375`; `sample-essay.service.ts:41` |
| `getOrGenerateGuide` | `writing-guide.service.ts:87` | **4 prod** — admin `:322`; public `writing-questions.controller.ts:57`; essay deps `:194`; prewarm `learning-content-prewarm.service.ts:166` |
| `getOrGenerateSuggestions` | `collocation.service.ts:66` | **3 prod** — admin `:348`; public `:73`; essay deps `:195` |
| `useAdminQuestionMutations` | `:64` | **6** — `learning-surfaces.tsx:3,24`; `guide-tab.tsx:5,45`; `collocations-tab.tsx:5,41`; `sample-essay-tab.tsx:10,66`; `edit-page.tsx:8,54`; `questions-list.tsx:7,55` |
| `generateBusy` | `learning-surfaces.tsx:29` | **3 tabs** — guide `:35,73,119`; colloc `:32,73,117`; essay `:52,109,164,168` |
| `assertEssayDependenciesCurrent` | `controller.ts:401` | **1** — `generateSampleEssay` `:373` |
| `describeAdminQuestionMutationError` | `:29` | status/archive/bulk/PATCH surfaces + list/edit create-update — **không** 3 regen hiện tại |

Phase 2 phải đụng 3 tab + surfaces + button + flags/test. Pipeline không được đi qua 3 mutation lẻ. `generateOnDemand` public (`sample-essay.service.ts:41`) là caller **ngoài** default `force` — không được quên.

`HANDLER_NAMES` (`guard-wiring.test.ts:10-31`) đã có 3 generate. 0 endpoint mới → không đụng.

---

## Fact checks

| Claim | Verdict |
|---|---|
| `api-client.ts` regen ~812-852 | Đúng `:812-852` |
| Throttle `controller.ts:61,312-366` | Gần đúng. Const `:61`; 3 handler `:312-392`; essay `@Throttle` `:366` |
| `regenerate-surface-button.tsx:63-65` đóng + `void onConfirm` | Đúng |
| `system-architecture.md` ~216 "zero generate affordances" | Đúng **`:216`** (câu web). Phase 3 ghi ~216 — khớp dòng web, không phải API block `:215` |
| 3 handler = 3 bucket | Đúng `generateKey`. **Không** suy ra 1 chain prod không 429 (Finding 1) |
| GET/PATCH admin 0 AI | Đúng service. **Không** suy ra GET hệ thống 0 AI (Finding 8) |
| `generateOnDemand` deps không force | Đúng `:187-195` |
| `forceMount` giữ 3 query mounted | Đúng `learning-surfaces.tsx:45-50` + tabs test `:29-31` |
| Prefix `question-surface` match 3 kind | Đúng TQ default `exact: false` + key `:255` |
| Tracker per userId | **Sai** nếu ai mang từ 260815. Live = `req.ip`. Plan 220 không lặp claim này |
| Phase 3 "RTL" | **Sai** — SSR `renderToStaticMarkup` |
| sample-source-identity trong `writing-questions/` | **Sai** ở researcher-01. Thật: `apps/api/src/ielts-writing-framework/sample-source-identity.ts` |

---

## Unresolved questions

1. Live `/etc/caddy/Caddyfile` + CF orange trên `api.writebuddy.io.vn` — timeout bao nhiêu? Finding 7 block **claim**, không block locked A.
2. TanStack Router mọi version có reuse component khi đổi `$questionId`? Code 0 `key` — giả định reuse là conservative; `failedStep` vẫn phải key theo id.

---

Status: DONE  
Summary: 8/8 giả định load-bearing gãy trong điều kiện plan sẽ gặp (prod IP gộp, 409≠linkage, invalidate≠sự thật UI, force default không đụng caller thật, resume leak/401, deps-no-force = public write, A vẫn chết timeout 1 hop, GET public vẫn AI). Thêm phantom test.  
Concerns/Blockers: Sửa phase 1–3 trước cook — Finding 5, 6, 7, 9. Không đảo locked.
