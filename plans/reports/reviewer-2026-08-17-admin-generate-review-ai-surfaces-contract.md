# Contract Verifier — plan 260815-0911 admin generate/review AI surfaces

Worktree: `Ieltswritingaigrader-196-admin-generate-review-ai-surfaces`
Role: Contract Verifier (hostile, scope-respecting)
Date: 2026-08-17

Không lint/build/test. Grep/read đối chiếu claim plan vs code HEAD worktree này.

## Code Review Summary

### Scope
- Files: `plan.md` + phase-01..06
- LOC: plan ~180 + 6 phase files
- Focus: callers, re-exports, response/request contracts, 260817 surface schemas
- Scout findings: POST generate không map `validity`/`source`; essay POST dính legacy fallback; flag `hasSampleEssay` lệch public spend; UI generate draft bị cắt; test cấm import `WritingQuestionsModule`; `invalidateSurfaces` không đụng sibling tabs

### Overall Assessment
Plan ghi "reuse 260817" nhưng không khóa wire shape, không liệt kê caller, và tự cắt UI generate draft cho 2/3 surface. Cook theo đúng chữ sẽ ship typecheck đỏ hoặc 200 sai contract.

### Critical Issues
Xem Finding 1–2.

### High Priority
Xem Finding 3–7.

### Medium Priority
Xem Finding 8–9.

### Low Priority
Không. Bỏ style nits.

---

## Finding 1: POST generate response ≠ schema 260817 (`validity` + essay `source`)

- **Severity:** Critical
- **Location:** Phase 2, section "Requirements" / Phase 4, section "Functional"
- **Flaw:** Phase 2: "Trả surface schema (admin wrapper `validity` nếu 260817 đã ship)". 260817 **đã ship**. Schema admin **bắt buộc** `validity`; essay **bắt buộc** thêm `source`. Service generate **không** trả các field đó. Phase 2 không chỉ mapper. Phase 4 contingency "thiếu types → thêm minimal types" = tách contract thứ hai.
- **Failure scenario:** Cook `return await getOrGenerateGuide(...)` → type `WritingGuideResponse` thiếu `validity` → typecheck fail, hoặc cast/`as` → client nhận JSON không có `validity`. Essay `return await generateOnDemand(...)` leak `sourceHash` (260817 cấm) + `generatedAt` là `Date` không phải ISO string + thiếu `questionId`/`validity`/`source`. Phase 4 toast `cascade` không bao giờ có. Phase 5 refetch GET cứu UI content, không cứu contract POST / typecheck / leak.
- **Evidence:**
  - `packages/contracts/src/admin-question-learning-content-contracts.ts:43-67` (`validity` required; essay `source` required; cấm leak `sourceHash`)
  - `packages/contracts/src/writing-question-contracts.ts:208-213` (public guide: không `validity`)
  - `packages/contracts/src/sample-essay-contracts.ts:9-14` (public essay: không `validity`/`source`)
  - `apps/api/src/writing-questions/writing-guide.service.ts:83` (`Promise<WritingGuideResponse | null>`)
  - `apps/api/src/writing-questions/sample-essay-framework.service.ts:59` (`Promise<SampleEssayFrameworkEntry>`)
  - `apps/api/src/writing-questions/sample-essay-types.ts:4-8` (entry có `sourceHash`, `generatedAt: Date`)
  - `apps/api/src/admin/admin-writing-questions.controller.ts:136-147` (GET đã trả `Admin*SurfaceResponse`)
  - `apps/api/src/admin/admin-question-learning-content.service.ts:85-130` (mapper `validity`/`source` duy nhất)
  - Phase 2 Related Code Files: không đụng learning-content service/contracts
  - Phase 4:19-20, 34 (verify + "thêm types nếu thiếu")
- **Suggested fix:** POST **reuse đúng** `adminWritingGuideSurfaceResponseSchema` / `adminCollocationsSurfaceResponseSchema` / `adminSampleEssaySurfaceResponseSchema`. Sau generate, map qua helper đã có (`getWritingGuide`/`getCollocations`/`getSampleEssay`) hoặc wrap `{ ...public, validity: 'current' }` và essay `{ ..., validity: 'current', source: 'framework' }`. Essay thành công gắn `cascade` bằng `computeSampleEssayStaleCascade`. **Cấm** schema POST mới. **Cấm** trả raw `SampleEssayFrameworkEntry`.

---

## Finding 2: Cắt UI generate draft guide/collocations — lệch requested scope + copy 260817 + smoke Phase 6

- **Severity:** Critical
- **Location:** Phase 5, section "Placement" / Phase 3 overview / Phase 6 smoke
- **Flaw:** Requested scope: admin **generate 3 surface cho draft**. Phase 3 hoãn nút generate sang 4–5. Phase 5 chỉ hiện regenerate: guide/collocations **stale-only**, empty **không nút**. Empty copy 260817 chỉ thẳng "plan 196" cho nút Tạo. Phase 6 smoke: "generate 3 surface qua admin UI trên edit page". Không có path UI cho draft chưa từng generate guide/C.
- **Failure scenario:** Draft mới, 3 tab empty. Admin không bấm được Tạo guide/collocations. Essay empty có nút "Tạo lại theo framework" — nếu bấm, `generateOnDemand` tự gen deps (~90s) nhưng `invalidateSurfaces(id, 'sample-essay')` **không** invalidate key `writing-guide`/`collocations` → 2 tab kia vẫn empty 30s+. Publish warning thấy ✗. Scope generate-before-publish thất bại trừ khi admin gọi API tay.
- **Evidence:**
  - `apps/web/src/app/components/admin-question-learning-surface-shared.tsx:43-46` ("Plan này không có nút Tạo" / "generate lại ở plan 196")
  - `apps/web/src/app/components/admin-question-learning-guide-tab.tsx:63` (empty = `EmptySurfaceAlert`, không button)
  - `apps/web/src/app/components/admin-question-learning-collocations-tab.tsx:61` (tương tự)
  - Phase 5:21-23 (stale-only; empty = pre-publish "phase 3" — phase 3 đã drop generate)
  - Phase 6:22 ("generate 3 surface qua admin UI")
  - `apps/web/src/app/hooks/use-admin-question-mutations.ts:84-90` (invalidate kind + essay only)
- **Suggested fix:** Giữ visibility regenerate như request (essay stale/legacy/empty; G/C stale). **Thêm** nút generate first-time trên empty guide/collocations (và essay empty đã có). Không phải "Tạo tất cả". Copy empty bỏ "plan 196". Phase 6 smoke khớp 3 nút riêng.

---

## Finding 3: Essay POST không chốt method — `getOrGenerateSampleEssay` trả legacy 200

- **Severity:** High
- **Location:** Phase 2, section "Requirements" / "Architecture"
- **Flaw:** "Essay: KHÔNG trả legacy `sampleEssay` fallback như success". Architecture: "delegate service" — không tên method. Production `getOrGenerateSampleEssay` **cố generate rồi fallback legacy** (task2) / clean task1 fallback. `generateOnDemand` mới throw. Plan không cấm gọi method có fallback.
- **Failure scenario:** Draft/published có `sampleEssay` legacy, force/gen framework fail (validation/provider). POST 200 + public `SampleEssayResponse` (không `source: 'framework'`). Admin nghĩ đã migrate. GET 260817 vẫn `validity: 'legacy'`. Badge `hasSampleEssay` vẫn ✓. First public user vẫn lazy-gen.
- **Evidence:**
  - `apps/api/src/writing-questions/sample-essay.service.ts:39-61` (catch → fallback legacy/task1; 200 path)
  - `apps/api/src/writing-questions/writing-questions.controller.ts:89` — **caller production duy nhất** của `getOrGenerateSampleEssay`
  - `apps/api/src/writing-questions/sample-essay.service.ts:41` — **caller production duy nhất** của `generateOnDemand`
  - `apps/api/src/admin/admin-question-learning-content.service.ts:115-122` (GET đã phân `legacy`)
  - Tests `getOrGenerateSampleEssay`: 13 call sites trong `sample-essay.service.test.ts` (70,97,122,144,180,222,256,267,290,318,343,375,397) — không cover admin no-fallback
- **Suggested fix:** Admin POST essay gọi `generateOnDemand(id, IELTS_WRITING_FRAMEWORK_VERSION, options)` rồi map sang `AdminSampleEssaySurfaceResponse`. Fail → 5xx/4xx, không fallback. Ghi rõ 1 dòng trong phase 2. Không đụng public controller `:89`.

---

## Finding 4: `hasSampleEssay` (current ∨ legacy) nói dối public spend

- **Severity:** High
- **Location:** Phase 1, section "Surface flags" / `plan.md` Success Criteria
- **Flaw:** Flag nghĩa "public sẽ không lazy-regen". Predicate: current hash+normalize **OR** legacy normalize. Public path: không `currentEntry` → **luôn** `generateOnDemand` (spend) → chỉ fallback legacy khi gen **fail**. Stale framework + leftover `sampleEssay` cũng ✓ vì nhánh OR legacy.
- **Failure scenario:** Draft chỉ có legacy, hoặc framework stale-hash + legacy còn. List badge E = ✓. Admin bỏ qua generate, confirm publish (đủ surface). User đầu tiên GET public sample-essay chờ 15–60s + trả tiền AI. Đúng failure mode plan tuyên bố giải.
- **Evidence:**
  - `apps/api/src/writing-questions/sample-essay.service.ts:36-61` (miss current → generate trước, fallback sau)
  - `apps/api/src/writing-questions/sample-essay.service.ts:78-91` (`currentEntry` = hash + normalize only)
  - `apps/api/src/admin/admin-question-learning-content.service.ts:398-419` (`toAdminEssaySurface`: stale framework vẫn visible, `hashMatches` riêng)
  - Phase 1:32 (`|| legacy` + "public sẽ không lazy-regen")
  - `plan.md:75` (badge essay = current ∨ legacy)
- **Suggested fix:** `hasSampleEssay = currentEntry !== undefined` (hash+normalize). Legacy/stale = ✗. GET vẫn 200 + `validity`. Soft publish warning liệt kê essay thiếu. Đừng reuse `toAdminEssaySurface() !== null` (true cho stale). Helper `currentEntry`: 2 bản private (`sample-essay.service.ts:78`, `sample-essay-framework.service.ts:270`) + `toAdminEssaySurface` — xuất 1, **cấm** bản thứ 4 trong `toResponse`.

---

## Finding 5: Đổi `adminWritingQuestionResponseSchema` + import module — caller/test không được liệt kê

- **Severity:** High
- **Location:** Phase 1, "Related Code Files" / Phase 2, "Module wiring"
- **Flaw:** "Thêm 3 boolean vào `adminWritingQuestionResponseSchema`" + "AdminModule import WritingQuestionsModule". Không đếm caller. Test 260817 **cấm đúng import đó**. Flag required phá fixture list contract.
- **Failure scenario:** (a) Import module → `admin-question-learning-content.service.test.ts` đỏ. Cook "giữ test cũ" → không import → Nest không inject 3 AI service → boot/POST 500. (b) Flags required → `adminWritingQuestionsListResponseSchema.safeParse(baseResponse)` fail. (c) `toResponse` quên flag → 7 endpoint TS fail.
- **Evidence — schema/toResponse callers (đếm, không "update all"):**
  1. `packages/contracts/src/admin-writing-questions-contracts.ts:30-61` (schema + list extend)
  2. `packages/contracts/test/admin-writing-questions-type-contracts.test.ts:57-87` (`baseResponse` không flag; parse list)
  3. `packages/contracts/test/admin-question-learning-content-contracts.test.ts:161-174` (shape leak check)
  4. `apps/api/src/admin/admin-writing-questions.service.ts:561` `toResponse` — **7 wire paths:**
     - list `:191`
     - create `:248`
     - update `:308`, `:310`
     - getById `:329`
     - removeWatermark `:427`
     - updateStatusOnly `:529` (setStatus + archive)
  5. Controller return types: `admin-writing-questions.controller.ts:128,151,203,219,283,294`
  6. Web types (read-only, không construct): `api-client.ts:741,862,875,888,911,943`; `admin-questions-table.tsx:1,32-33`; `admin-question-row-actions.tsx:4,18`; `admin-question-form.tsx:10,26,112,124`
  7. Comment-only: `admin-crawl-contracts.ts:35`, `admin-crawl-run-mapper.ts:3`
- **Evidence — module contract test:**
  - `apps/api/src/admin/admin-question-learning-content.service.test.ts:212-224` (`AdminModule must not import WritingQuestionsModule`)
  - `apps/api/src/admin/admin.module.ts:27-30` (comment cấm import)
  - `apps/api/src/writing-questions/writing-questions.module.ts:22` (`exports` thiếu `CollocationService`)
  - Guard list đóng: `admin-writing-questions.controller.guard-wiring.test.ts:10-28` (18 name; thiếu 3 POST)
- **Suggested fix:** Phase 1+2 liệt kê đúng các file trên. Đổi test wiring: cấm **re-provide**, **cho phép** import module. Flags: thêm vào schema (required OK nếu `toResponse` luôn set) **và** sửa `baseResponse` trong type-contracts test. `HANDLER_NAMES` +3 POST.

---

## Finding 6: Phase 1 tự mâu thuẫn call site deps — draft essay gen guide = null

- **Severity:** High
- **Location:** Phase 1, "Architecture" vs "Implementation Steps" bước 4
- **Flaw:** Architecture: "optional, không thay đổi call sites hiện có (CLI prewarm, public controller, **Promise.all deps trong essay**)". Bước 4: deps **phải** kế thừa `allowUnpublished` + `operatorUserId`. Hai lệnh trái chiều. `getOrGenerateGuide` unpublished không option → `null` (không throw). `Promise.allSettled` coi null là fulfilled.
- **Failure scenario:** Cook theo Architecture. Admin POST essay draft, `generateOnDemand(..., {allowUnpublished:true})` đọc draft OK, deps gọi không option → guide/collocations `null`. Essay gen không anchor / fail sau 2 AI call, hoặc persist essay hash sai. Đúng risk "bỏ sót filter" nhưng do spec, không do quên `:165`.
- **Evidence — production callers (phải giữ default vs phải sửa):**
  - **Giữ published-only (3):** `writing-questions.controller.ts:57,73,89`; `learning-content-prewarm.service.ts:166`
  - **Phải thread options (3):** `sample-essay-framework.service.ts:153-154` (deps); `sample-essay.service.ts:41` (`generateOnDemand`); chính `generateOnDemand` filters `:140`, `:165`, write `:236-239`
  - Stubs test không cần đổi signature nếu options optional: `learning-content-prewarm.service.test.ts:66`; `sample-essay.service.test.ts:35`; `sample-essay-framework.service.test.ts:98-99`
- **Suggested fix:** Xóa câu "không đổi Promise.all deps". Bảng caller: 3 public/prewarm giữ 1-arg; 3 essay-internal phải pass options. Test: draft `generateOnDemand` → deps write được `writingGuide`/`collocationSuggestions`.

---

## Finding 7: `invalidateSurfaces` không invalidate sibling sau generate essay

- **Severity:** High
- **Location:** Phase 4, section "Architecture"
- **Flaw:** Reuse `invalidateSurfaces(id, kind)`: invalidate `kind` + luôn `sample-essay` + detail + list. **Không** invalidate guide khi kind=essay. Essay generate **side-effect** persist guide/collocations (`generateOnDemand` deps). 3 mutation PATCH hiện tại + 3 regenerate mới = 6 call sites cùng helper.
- **Failure scenario:** Admin generate essay (empty draft). Deps ghi guide. List flag G lật ✓ (list invalidate). Tab guide vẫn `query.data === null` vì key `["admin","question-surface",id,"writing-guide"]` không invalidate, `staleTime: 30_000`. Admin thấy empty, generate lại, double spend.
- **Evidence:**
  - `apps/web/src/app/hooks/use-admin-question-mutations.ts:84-90` (helper)
  - Callers hiện tại: `:164,:168` guide; `:178,:182` collocations; `:191,:195` essay (success+error)
  - Query keys: `server-state-query-options.ts:249-277`
  - Deps write: `sample-essay-framework.service.ts:152-165`
  - Phase 4:29 (reuse nguyên helper)
- **Suggested fix:** Generate/regenerate: invalidate **cả 3** surface keys. PATCH giữ hành vi cũ (guide save → essay, không cần ngược). Đừng bảo "reuse" mà không ghi delta.

---

## Finding 8: Leftover gold-plate trong plan.md sẽ bị cook làm theo

- **Severity:** Medium
- **Location:** `plan.md` Key Design + Phase 2 step 3 + Phase 1 Finding 15
- **Flaw:** Phase 3/5 đã drop dialog / "Tạo tất cả" / GET mới. `plan.md` Key Design vẫn: FE "Tạo tất cả" tuần tự; review = GET + **dialog 3 tab**. Phase 2 step 3: "tạm 404 not implemented" dù GET đã ship. Phase 4: thêm POST types (trùng 260817). Phase 1: "mở rộng `AdminWritingQuestionDocument`" — field cache **đã có**. Success criteria: "throttle 6 route mới" (GET đã có; chỉ +3 POST).
- **Failure scenario:** Cook đọc `plan.md` trước phase files → build dialog + "Tạo tất cả" (đúng gold-plate bị cấm) hoặc GET stub 404-on-stale (phá 260817 `validity`). Hoặc tạo `adminGenerateWritingGuideResponseSchema` song song GET. Hoặc throttle nhầm 3 GET.
- **Evidence:**
  - `plan.md:29` (3 POST + 3 GET)
  - `plan.md:57-58` ("Tạo tất cả"; "dialog 3 tab")
  - `plan.md:84` ("throttle 6 route mới")
  - Phase 2:40 ("tạm 404 not implemented")
  - GET đã có: `admin-writing-questions.controller.ts:135-148`
  - Document đã có cache fields: `admin-writing-questions.service.ts:91-101`
  - Phase 4:34 (contingency types)
- **Suggested fix:** Sửa Key Design cho khớp phase 2–5. Xóa step 404. Xóa "6 route". Xóa "mở rộng document". Phase 4: reuse 260817 types, không contingency schema mới.

---

## Finding 9: Force collocations có thể 200 nội dung pre-force (serve-stale)

- **Severity:** Medium
- **Location:** Phase 1 force path / Phase 2 `?force=true`
- **Flaw:** Force = unset + generate. `generateAndPersistSuggestionsUncached` catch **serve-stale từ object in-memory** (chưa unset). Force fail → 200 + groups cũ. Admin QC nghĩ đã re-roll.
- **Failure scenario:** `POST .../generate-collocations?force=true`, OpenAI fail. Response 200 + `generatedAt` cũ, không `validity`. Cache DB có thể đã `$unset`. GET 404 empty. UI/API mâu thuẫn.
- **Evidence:**
  - `apps/api/src/writing-questions/collocation.service.ts:175-190` (serve-stale 200)
  - `apps/api/src/writing-questions/collocation.service.ts:146-155` (dedupe; `finally` xóa không identity-guard)
  - Phase 1:25 (force bypass + unset + regen)
  - Phase 2:19 (`force=true` gọi force path)
- **Suggested fix:** `force===true` → tắt serve-stale, throw. Identity-guard `inFlight` như phase 1 đã viết.

---

### Edge Cases Found by Scout
- `getOrGenerate*` unpublished → `null`, không throw; admin POST phải map null → 404, không 200 rỗng.
- Essay deps `Promise.allSettled`: collocation reject bị nuốt (`sample-essay-framework.service.ts:157-162`); draft generate essay có thể không persist collocations.
- `statusMutation.onError` không invalidate (`use-admin-question-mutations.ts:97-101`). Phase 3 cite `:84-91` (sai — đó là `invalidateSurfaces`; watermark onError = `:140-143`).
- `@UserId()` đã có trên cùng controller (`admin-writing-questions.controller.ts:94`). Phase 2 viết `req.userId` — cùng field qua decorator; đừng `@Req()` ad-hoc.
- `AdminQuestionLearningSampleEssayTab` **chưa** nhận `status` (`admin-question-learning-surfaces.tsx:46` vs guide/collocations `:40-43`). Phase 5 có ghi — bắt buộc cho archived disabled.

### Positive Observations
`invalidateSurfaces` đã invalidate list (cột flag). GET 260817 404→`null` (`resolveAdminSurfaceData`) nên empty state `!query.data` đúng. Không import circular: `WritingQuestionsModule` không import Admin.

### Recommended Actions
1. Khóa POST response = 260817 admin surface schemas + mapper; cấm schema mới; cấm raw entry.
2. Essay POST = `generateOnDemand` only.
3. Trả UI generate trên empty G/C (giữ regenerate matrix).
4. Sửa `hasSampleEssay` = current only.
5. Liệt kê + sửa caller schema + test cấm import module.
6. Thread options vào 3 essay-internal call sites.
7. Invalidate đủ 3 surface keys khi generate.

### Metrics
- Type Coverage: n/a (plan review)
- Test Coverage: n/a
- Linting Issues: n/a
- Callers counted: `getOrGenerateGuide` prod 3; `getOrGenerateSuggestions` prod 2; `getOrGenerateSampleEssay` prod 1; `generateOnDemand` prod 1; `toResponse` 7 wire paths; `invalidateSurfaces` 6; schema consumers 7 file groups; module-import test 1

### Unresolved Questions
- User có chấp nhận empty G/C không có nút Tạo nếu API-only? Requested scope nói generate trên admin — verifier giả định **không**.
- `hasSampleEssay` legacy=✓ là quyết định 2026-08-17 trong plan. Public code chứng minh spend vẫn xảy ra. Đưa lại user nếu họ cố giữ Finding 11.

---

Status: DONE_WITH_CONCERNS
Summary: 9 findings. Contract POST vs 260817 và lỗ UI generate draft là blocker. Essay POST/legacy, flag spend-lie, test cấm import module, deps call sites, invalidate sibling — High.
Concerns/Blockers: Plan không cook được an toàn cho đến khi Finding 1–2 được sửa trong phase files.
