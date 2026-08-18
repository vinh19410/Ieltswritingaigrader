# Red team — Failure Mode Analyst + Fact/Contract

Date: 2026-08-17
Plan: `260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content`
Lens: Murphy (race, data loss, spend cascade, rollback hole) + Fact Checker (~10 claim/phase, grep) + Contract Verifier (callers) + Flow Tracer (`X → Y`)
Scope: plan only. Không lint/build/test.

## Verdict

Plan ship PATCH cache published **trên** public lazy-gen không CAS. QC human mất. Metadata Save (hành động chính trang edit) stales essay/guide **im lặng**. 260815 Phase 2 vẫn spec GET 404-on-stale và **unblocked**. Cook theo chữ sẽ đụng 3 lỗ production.

## Fact-check mẫu (claim → code)

| Claim | Result |
|---|---|
| Chưa `GET :id` / `getById` | Đúng. Controller comment `admin-writing-questions.controller.ts:77-80`. Grep `getById` = 0. |
| `toResponse` metadata-only `:510-526` | Đúng. |
| `requireObjectId` 404 `:481-483` | Đúng (`:44` = message). |
| `parseCollocationGroups` private `:331` | Đúng. |
| `createSampleSourceHash` không title/sourceUrl/updatedAt `:32-42` | Đúng. Digest **có** `generatedAt` qua `JSON.stringify` toàn object `:27-29`. Test `:32-53` **không** cover generatedAt-only — plan cite test sai. |
| `currentEntry` miss khi hash lệch `:78-91` | Đúng. |
| Public sample GET lazy-gen `:86-99` | Đúng. 0 auth. |
| Public question GET published-only `:70-76` | Đúng. |
| `GUIDE_SCHEMA_VERSION` `:62`; 8 kinds `:196-205` | Đúng. |
| `COLLOCATION_PROMPT_VERSION` `:20` | Đúng. |
| Validator floor `:81-82` = 150/250 khi `generationMode: false` | Đúng. Plan im lặng `:97-119` (câu/figure) — luôn chạy. |
| Generate essay dùng `generationMode: true` | Đúng `sample-essay-model-output.ts:59` → T2 floor **210**. |
| Users Outlet precedent; questions đang leaf | Đúng `users.tsx:3-8`, `questions.tsx:4-9`. |
| `toUpdatePayload` / dialog edit branch | Đúng `:85-100`, `:245-250`. |
| `fetchAdminUser` `:670-679`; `adminUserQueryOptions` `:162-168` | Đúng. |
| `vite.config.ts:29` tanstackRouter | Đúng. |
| `docs/system-architecture.md:214-215` | Đúng (list/create/PATCH; edit = Dialog). |
| `index.ts:23` re-export chỗ đúng | Đúng. |
| `generic` GET 200 "hiếm" | **Sai.** Parse T1/T2 fail → 404 (xem Finding 7). |
| 260815 Phase 2 = "3 POST only" | **Mâu thuẫn file.** Overview nói cấm GET; `phase-02` vẫn 3 GET 404-on-stale. |
| `parseGeneratedWritingGuide` throw → 400 | **Sai.** Return `{ok,issues}`, không throw. |
| Service 568 dòng | ~569. OK. |

Callers sẽ vỡ nếu plan lệch:

- `toUpdatePayload` — `admin-question-form-dialog.tsx:85` + test `admin-question-image-upload.test.ts:10,49-65`. Move export = test import phải đổi (plan có).
- `onEdit` — `admin-questions-table.tsx:32,124` + `admin-question-row-actions.tsx:20,50`. Drop prop = type callers.
- `parseCollocationGroups` — chỉ `collocation.service.ts` (private). Export không đổi caller cũ nếu giữ signature.
- `fetchWritingGuide` / `fetchCollocations` / `fetchSampleEssay` — public panels + `server-state-query-options.ts:33-51,215`. Plan cấm admin gọi — đúng (public `fetchWritingGuide` throw `Error` không `ApiHttpError.status` — `api-client.ts:81-86`).
- `update()` `$set` metadata — không đụng cache. Prompt/image đổi **không** restamp `sourceHash` (Finding 2).
- Public `generateEntry` write filter — không CAS essay/`sourceHash` (Finding 1).

---

## Finding 1: PATCH essay human bị public lazy-gen ghi đè

- **Severity:** Critical
- **Location:** Phase 1, section "PATCH write rules" #4–7 + locked #4
- **Flaw:** Plan **cố ý** để essay stale sau PATCH guide/collo (`phase-01-start.md:87-91`) để visitor `GET /writing-questions/:id/sample-essay` lazy-gen. Write-guard generate **không** thấy human PATCH. Filter chỉ `_id + status + task + type + prompt + imageUrl`. Guide/collo/`sourceHash`/essay bytes không nằm trong filter. 260815 Finding 7 (thêm digest guide) **vẫn** không chặn overwrite khi admin chỉ PATCH essay (guide nguyên).
- **Failure scenario:** Đề published. Admin Save guide → essay stale, `cascade.publicWillLazyRegenerate=true`. Visitor (hoặc tab preview) gọi public GET sample → `currentEntry` miss → `generateOnDemand` (15–60s). Sau re-read deps (`sample-essay-framework.service.ts:165-168`) admin Lưu bài mẫu QC. Generate `updateOne` vẫn match → **xóa bài human**, ghi AI. Token cháy + QC mất. Không rollback.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-framework.service.ts:224-245`
- **Suggested fix:** Generate persist CAS: `sampleEssayFrameworks.{ver}.sourceHash` vẫn = hash lúc bắt đầu gen (hoặc field absent). Human PATCH đổi hash → gen `matchedCount=0` → throw, **không** `$set`. PATCH essay tăng `updatedAt` không đủ. Block PATCH surface khi `status==='published'` trừ confirm/unpublish — researcher-02 Q3, plan bỏ.

---

## Finding 2: Save metadata (hành động chính Phase 2) stales essay + có thể regen guide — 0 cascade, 0 invalidate surface

- **Severity:** High
- **Location:** Phase 2, section "Requirements" Save stay + "Invalidation"; Phase 1 chỉ gắn cascade cho PATCH **surface**
- **Flaw:** `createSampleSourceHash` hash `task/type/prompt/imageUrl` + digest guide/collo. `PATCH :id` `$set` đúng field đó, **không** restamp `sourceHash`, **không** trả `cascade`. `isFreshGuide` re-parse theo **task hiện tại** — đổi T2→T1 = guide miss → public regen guide. Phase 2 `invalidateQuestion` = list prefix + `["admin","question",id]` thôi. Phase 3 invalidate surface **chỉ** sau Save tab. Watermark/`statusMutation` hôm nay chỉ `["admin","questions"]` (`use-admin-question-mutations.ts:50-52,76-91`). Researcher-02 §7.3 follow-up "PATCH :id đổi prompt/image nên warn" — plan cắt.
- **Failure scenario:** Admin sửa prompt/ảnh đề **published**, Lưu thay đổi, stay (locked #5). Essay tab 30s vẫn `validity:'current'`. Visitor GET sample → hash miss → AI spend. Đổi task: public GET writing-guide `isFreshGuide` false → regen guide (spend #2) rồi essay stale → spend #3. Banner spend Phase 3 không hiện (chỉ sau Save guide/collo).
- **Evidence:** `apps/api/src/admin/admin-writing-questions.service.ts:228-278`
- **Suggested fix:** `update()` nếu `task|type|prompt|imageUrl` đổi: tính `cascade` giống surface (hoặc tối thiểu `sampleEssayStale`). Phase 2 toast warning published. Invalidate `["admin","question-surface",id,*]`. Watermark + status/archive cùng set. Đổi task: GET guide sẽ 404 (parse fail) — empty tab, cache orphan đến khi 260815 generate; ghi rõ.

---

## Finding 3: 260815 Phase 2 unblocked vẫn là spec GET 404-on-stale — Phase 4 amend quá muộn

- **Severity:** High
- **Location:** Phase 4, section "Requirements" / "Implementation Steps" 1–2; `plan.md` Cross-Plan; 260815 `phase-02`
- **Flaw:** 260817 `plan.md:48-50` + 260815 `plan.md:21,68`: Phase 1–2 **unblocked**, "cấm GET". File **thực thi** 260815 Phase 2 vẫn: 6 route gồm 3 GET; stale-version/stale-hash → **404**; step 3 "Thêm 3 GET"; test `:42` 404-on-stale. Phase 4 260817 mới sửa body 260815 **sau** khi 260817 Phase 1 đã gắn GET `200+validity` lên **cùng** `AdminWritingQuestionsController`. Cook 260815 Phase 2 song song = 2 handler cùng path, hoặc overwrite validity (stale → 404) → Phase 3 empty tab khi cache **có** (stale-parseable). Locked #7 chết.
- **Failure scenario:** Hai cook. 260817 ship GET 200+stale. 260815 Phase 2 thêm/đổi GET 404-on-stale. Admin mở essay stale (đúng case QC re-anchor) → 404 → empty "Chưa có bài mẫu" → không editor. Visitor vẫn lazy-gen. Badge 260815 (has* = current only) vs GET 404 lệch tùy ai merge sau.
- **Evidence:** `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-02-api-admin-generate-review-endpoints.md:18`
- **Suggested fix:** Amend 260815 `phase-02` **trước** Phase 1 260817 (không đợi Phase 4). `blockedBy` thật sự Phase 2 đến khi file phase-02 xóa 3 GET. Success criteria 260815 `:71` sửa ngay. Overview "3 POST only" ≠ file phase = cook đọc phase file.

---

## Finding 4: Re-anchor essay stale không đi được từ UI; typo trên cache generate-valid → 400

- **Severity:** High
- **Location:** Phase 1 PATCH rule 3 + 6; Phase 3 "3 Save" / "No-op Save"; `plan.md` Open questions
- **Flaw:** Generate persist qua `parseGeneratedSampleEssay` → `generationMode: true` → T2 ≥ **210**. Serve `currentEntry` **chỉ** normalize — comment chủ đích: bài ngắn vẫn cache-hit. PATCH admin: `generationMode: false` → T2 ≥ **250** (`:81-82`) **và** intro/body/overview sentence + figure (`:97-119`). Plan chỉ test 249 words; im lặng câu. Phase 3 Save **disable khi !dirty**. Rule 6 (hash stale, sections giữ, restamp hash) cần POST không đổi content. UI không gửi. Thêm 1 ký tự → validate 400 nếu 210–249 từ.
- **Failure scenario:** Bài mẫu AI 230 từ, hash stale sau Save guide. Banner vàng. Nút Lưu disabled. Admin sửa 1 typo → 400 `word_under_min`. Không re-anchor. Visitor public GET → spend regen. Locked #4 "PATCH essay restamps" chết trên đường FE.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-model-output.ts:59`
- **Suggested fix:** Không đảo floor official cho **content đổi**. Tách: (a) nút "Gắn lại hash" gọi rule 6 **trước** validate floor; hoặc (b) no-op/re-anchor skip `validateWritingStructure`. Map `issues[]` ra toast (Phase 3 chỉ toast generic). Test: cache 230 từ + hash stale → re-anchor 200, `generatedAt` giữ; PATCH đổi chữ 230 từ → 400.

---

## Finding 5: Guide parser không throw — step 5 map throw = 400 biến mất

- **Severity:** High
- **Location:** Phase 1, "Implementation Steps" 5 vs "PATCH write rules" 3
- **Flaw:** Rule 3 đúng: `parseGeneratedWritingGuide` → `{ok:false, issues}`. Step 5: "Map parser throw → BadRequestException". Parser **không throw** (`writing-guide-model-output.ts:23-68`). Collo `parseCollocationGroups` **có** throw. Cook theo step 5: `{ok:false}` đi tiếp `$set` sections raw / undefined → GET sau unparseable 404 hoặc persist rác. `non_vi_script` / `missing_sections` không thành 400.
- **Failure scenario:** Admin dán Hebrew vào thesisHint. Parser `{ok:false, issues:['non_vi_script']}`. Service không map. `$set` body client (zod patch `.strict()` chỉ gate array, **không** script check — script ở parser). Cache bẩn. Public `isCachedWritingGuideCurrent` false → lazy regen (published spend) hoặc serve bytes cũ tùy nhánh hit. Test "fail → 400" dễ viết theo throw → phantom green.
- **Evidence:** `apps/api/src/writing-questions/writing-guide-model-output.ts:23-68`
- **Suggested fix:** Step 5 viết: `if (!parsed.ok) throw new BadRequestException({ message: 'Invalid body', issues: parsed.issues })`. Test `non_vi_script` + `missing_sections` + extra kind. Cấm dựa throw.

---

## Finding 6: No-op `JSON.stringify` + strip `body.collocations` → restamp `generatedAt` → essay hash lật

- **Severity:** High
- **Location:** Phase 1 no-op rule 4 + risk table; Phase 3 guide editor `collocations: []`
- **Flaw:** Plan biết digest gồm `generatedAt` (`phase-01-start.md:35`, `sample-source-identity.ts:27-29`) nhưng no-op = `JSON.stringify(parsedContent) === JSON.stringify(storedCanonical)` — **không định nghĩa** `storedCanonical`. Parser `stripBodyCollocations` luôn `collocations: []` (`:97-99`). Cache cũ có chips. Zod `bodySectionSchema.collocations` default `[]` (`writing-question-contracts.ts:113`). So sánh parsed (stripped) vs Mongo raw → luôn "content đổi" lần Save đầu. `$set generatedAt: now` → digest guide đổi → essay stale dù admin không sửa chữ. Published → `publicWillLazyRegenerate`. Key-order Mongo vs zod cũng false-negative no-op.
- **Failure scenario:** QC mở tab hướng dẫn published, bấm Lưu (hoặc sửa 1 hint). Server coi đổi, restamp `generatedAt`. Essay hash lệch. Visitor GET sample → AI. Test no-op "identical generatedAt" dùng fixture không chips + cùng key order → green, prod cháy.
- **Evidence:** `apps/api/src/ielts-writing-framework/sample-source-identity.ts:27-29`
- **Suggested fix:** No-op: re-parse stored qua cùng parser, so sánh **sections đã strip**, ignore `generatedAt`. Version đã = stamp hiện tại. Fixture: body.collocations legacy + Save không đổi hint → `generatedAt` giữ, `cascade.sampleEssayStale=false`. Phase 3 đừng ép `collocations: []` như "content change" nếu stored đã parse-equal.

---

## Finding 7: "8 kinds + generic path" mâu thuẫn GET 404-on-unparseable

- **Severity:** Medium
- **Location:** Phase 3 Guide lock / editor table / Success Criteria "spot-check generic"; Phase 1 GET validity table
- **Flaw:** GET 200 đòi `parseGeneratedWritingGuide` OK. `hasTask2Framework` reject mọi kind khác intro/body/conclusion/paraphrasing (`:116`). `hasTask1Framework` đúng 4 slot T1 (`:128-137`). Cache `generic` → parse fail → **404 empty**, không editor. Phase 3: "generic only nếu GET 200 — hiếm; parse fail → 404" — hai vế loại nhau. Success "8 kinds có field editor" không test được trên GET thật.
- **Failure scenario:** Cook viết editor generic + test fixture GET 200 generic. Prod không bao giờ 200. Effort giả. Hoặc nới GET bỏ framework check → PATCH (vẫn gọi parser) 400. Form dead.
- **Evidence:** `apps/api/src/writing-questions/writing-guide-model-output.ts:106-118`
- **Suggested fix:** GET 200 kinds = T1 bộ 4 + T2 bộ 5 (paraphrasing+). Generic = fallback **view** public skew, không admin GET. Cắt editor generic khỏi success. Đừng 200 generic.

---

## Finding 8: Publish/archive/watermark từ list không invalidate detail/surface — banner spend + validity sai

- **Severity:** Medium
- **Location:** Phase 2 Invalidation; Phase 3 "published spend hint"; Phase 2 "Publish/archive ở lại list"
- **Flaw:** Phase 2 thêm `invalidateQuestion` cho watermark **trên hook sau extract**. Hook hiện tại watermark/status/archive/bulk **chỉ** list (`use-admin-question-mutations.ts:50-91`). Phase 3 spend hint = `question.status === 'published'` từ metadata query. List Eye publish khi edit page mở: badge draft, hint tắt. Save guide: server `cascade.publicWillLazyRegenerate` đúng (status Mongo published) — toast Save còn; hint cố định sai. Watermark đổi `imageUrl` → essay hash lệch (Finding 2); Phase 3 không bảo watermark invalidate surface.
- **Failure scenario:** Hai cửa sổ. Publish từ list. Sửa guide trên page (hint không hiện). Hoặc remove-watermark → essay tab `current` 30s. Visitor GET sample spend.
- **Evidence:** `apps/web/src/app/hooks/use-admin-question-mutations.ts:50-52`
- **Suggested fix:** Mọi mutation đổi `status|imageUrl|prompt|task|type` gọi `invalidateQuestion(id)` **và** mọi `question-surface` keys. Phase 2 ghi status/archive/bulk, không chỉ watermark. Hint published đọc server status sau invalidate.

---

## Edge cases scout (không đủ tách finding)

- `findOneAndUpdate` surface không `expected generatedAt` — 2 admin last-write-wins (cùng họ hàng Finding 1).
- Unparseable: GET 404 empty; PATCH rule 2 chỉ "absent" → hit API = 400. UI không sửa, không generate (non-goal). Cache orphan.
- `fetchWritingGuide` không `ApiHttpError` (`api-client.ts:85`). Clone nhầm public helper → Phase 3 `error.status===404` fail → cả tab/page đỏ. Plan nói clone `fetchAdminUser` — review PR bắt buộc.
- `HANDLER_NAMES` hiện thiếu `crawlStatus`/`triggerCrawl`/`uploadImage` (`admin-writing-questions.controller.guard-wiring.test.ts:9-17`). Thêm 7 tên không vá lỗ sẵn.
- `plan.md:61` "Không 2 phase sửa cùng 1 file" vs Phase 2+3 cùng `api-client.ts`, `server-state-query-options.ts`, `use-admin-question-mutations.ts`, `admin-question-edit-page.tsx`. Sequential giảm conflict, không xóa.

## Positive (risk calibration)

Locked #2/#8 không nest surface vào `PATCH :id` khớp `update()` `$set` hẹp (`admin-writing-questions.service.ts:255-264`) — metadata write **không** xóa cache. GET `:id` sau `crawl-status` đúng convention. Cấm public GET từ admin đúng: public 404 draft + spend.

## Recommended actions (trước cook)

1. CAS `sourceHash` trên public/admin generate persist (Finding 1) — block ship PATCH published nếu không.
2. Metadata/watermark/status → cascade + invalidate surface (Finding 2, 8).
3. Amend 260815 `phase-02` **ngay**, block Phase 2 đến khi xóa GET (Finding 3).
4. Tách re-anchor khỏi floor 250; map `issues` (Finding 4).
5. Map `{ok:false}` guide; no-op so sánh parsed==parsed (Finding 5, 6).
6. Cắt generic editor khỏi success (Finding 7).

## Metrics

- Type Coverage: n/a (plan review)
- Test Coverage: n/a
- Linting Issues: n/a
- Claims sampled: 20. Sai/lệch: 4 (generic GET 200; parser throw; test generatedAt; 260815 Phase 2 GET).

## Unresolved questions

1. Product có chấp nhận **cấm** PATCH surface khi `published` (unpublish trước) thay vì CAS generate? Researcher-02 Q3 mở; plan lock "warn, không block" — warn không chặn Finding 1.
2. Re-anchor stale essay: nút riêng skip floor, hay nới no-op? Floor 250 khi **đổi chữ** đã lock — đừng đảo im lặng.
3. Ai cook 260815 Phase 2 tuần này? Nếu có: Finding 3 là blocker lịch, không chỉ docs.

Status: DONE_WITH_CONCERNS
Summary: 8 finding (1 Critical, 5 High, 2 Medium). Lỗ lớn: public lazy-gen ghi đè PATCH essay; metadata Save spend im lặng; 260815 Phase 2 GET còn sống. Plan không sẵn cook nếu không vá 1–3.
Concerns/Blockers: Finding 1 + 3 block ship/parallel cook. Finding 4 khóa QC re-anchor trên cache generate-valid.
