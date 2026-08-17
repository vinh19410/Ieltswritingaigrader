# Red Team — Security Adversary + Fact Checker + Contract Verifier

Plan: `260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content`
Date: 2026-08-17
Stance: hostile. 0 praise. Claims grepped against live source.

Fact-check sample (~12 claims): line cites for `createSampleSourceHash`, `currentEntry`, public GET, `toResponse`, parser 8 kinds, `AdminGuard`, throttle 60, 260815 GET 404, `toUpdatePayload` callers, `AIGuide` extract, `fetchAdminUser` clone — **đúng**. Claim "generic GET 200 hiếm" + "digest gồm generatedAt (test :32-53)" + "260815 Phase 2 unblocked / không GET" — **sai hoặc mâu thuẫn**.

---

## Finding 1: PATCH published guide/essay thua generateOnDemand — AI ghi đè QC, double-spend

- **Severity:** Critical
- **Location:** Phase 1, section "PATCH write rules" + Security Considerations
- **Flaw:** Plan coi public lazy-gen là "spend vector đã biết, chỉ banner". Không đụng write-guard. `generateEntry` `$set` essay khi `task/type/prompt/imageUrl` khớp — **không** lock `writingGuide` / `collocationSuggestions` / `sourceHash`. In-flight Map chỉ gộp caller generate, không chặn admin PATCH. Đây là happy path sau Save guide published, không phải race hiếm.
- **Failure scenario:** Admin PATCH guide đề published → hash lệch. Visitor (hoặc bot) `GET /writing-questions/:id/sample-essay` (0 auth) gọi `generateOnDemand` (15–60s). Trong cửa sổ đó admin Lưu bài mẫu QC. `updateOne` vẫn match → AI đè essay người. Hoặc admin PATCH guide lần 2 giữa chừng: gen ghi hash cũ → vừa xong đã stale → visitor kế gen lần nữa. Token cháy 2 lần, học viên thấy bài AI không phải bài admin vừa sửa.
- **Evidence:** apps/api/src/writing-questions/sample-essay-framework.service.ts:224
- **Suggested fix:** (a) `updateOne` filter thêm digest guide/collo (260815 Finding 7 — plan này không inherit). (b) Flag `sampleEssayHumanEdited` / `skipLazyGen` khi admin PATCH essay; public GET không generate. (c) Admin PATCH guide published: không để public self-heal cho đến khi admin confirm essay. Banner không đủ.

---

## Finding 2: Spend không auth + log `system` — admin (hoặc token admin) giặt token qua public GET

- **Severity:** High
- **Location:** Phase 1, section "Security Considerations"
- **Flaw:** Plan lock "PATCH 0 AI" rồi đẩy burn sang public GET. Endpoint đó không AuthGuard, không `@Throttle` hẹp (global 60/IP). `generateEntry` gọi thêm `getOrGenerateGuide` + `getOrGenerateSuggestions` — cache version-stale = **3** model call / 1 GET. Usage log `userId: 'system'`. `GET /writing-questions` public trả id. 260815 Finding 12 sửa attribution cho POST generate; plan này mở đường spend mới **không** gắn operator.
- **Failure scenario:** Admin (hoặc Clerk token admin bị cắp) PATCH guide N đề published. Script đọc list public, bắn `GET .../sample-essay` từ nhiều IP. Mỗi hit: essay gen (và có thể guide/collo). Bill OpenAI; audit không biết admin nào. Plan từ chối `@Throttle` vì "không burn token" — sai trust boundary.
- **Evidence:** apps/api/src/writing-questions/writing-questions.controller.ts:86
- **Suggested fix:** Public sample-essay: không lazy-gen khi hash lệch do admin write (flag trên doc). Hoặc unpublish / queue prewarm có `operatorUserId`. Throttle riêng public generate. Log operator id từ last admin PATCH, không `'system'`.

---

## Finding 3: 260815 Phase 2 vẫn ship 3 GET 404-on-stale — plan này vừa unblock vừa trì hoãn amend

- **Severity:** High
- **Location:** plan.md "Cross-Plan Dependencies"; Phase 4 "Implementation Steps"
- **Flaw:** `plan.md` tuyên bố 260815 Phase 1–2 **unblocked**, Phase 4 (cuối) mới sửa body 260815. File 260815 phase-02 **hiện tại** vẫn: 6 route = 3 POST + **3 GET**; GET stale-version/stale-hash = **404**; step 3 "Thêm 3 GET review". Cùng path `GET /admin/questions/:id/writing-guide|collocations|sample-essay`. Nest 2 handler hoặc last-wins + semantics đối nghịch (200+`validity` vs 404). Frontmatter 260815 `blockedBy` cả plan; body nói Phase 2 không chờ — cook đọc file nào cũng sai 1 bên.
- **Failure scenario:** Cook 260815 Phase 2 chạy song song Phase 1 plan này. Hai GET cùng path. Test 260815 expect 404 stale; test 260817 expect 200+`validity`. Merge xanh từng nhánh, production/CI gãy. Phase 4 "amend sau khi ship" quá muộn.
- **Evidence:** plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-02-api-admin-generate-review-endpoints.md:18
- **Suggested fix:** Amend 260815 phase-02 **trước** Phase 1 code, hoặc `blockedBy` Phase 2 đến khi Phase 4 xong. Xóa 3 GET + test 404-on-stale khỏi phase-02 ngay, không đợi verify.

---

## Finding 4: No-op + `stripBodyCollocations` + hash full subdoc → hầu hết Save guide làm essay stale

- **Severity:** High
- **Location:** Phase 1 "PATCH write rules" bước 4–5; Phase 3 guide editor `collocations: []`
- **Flaw:** `digestCachedSurface` = `JSON.stringify` **cả** `writingGuide` (sections + **generatedAt** + version). Test `:32-53` **không** isolate `generatedAt` — plan cite sai; hành vi hash full object thì đúng (`:27-29`). No-op chỉ skip khi `JSON.stringify(parsed)===JSON.stringify(storedCanonical)` **và** version đã current. Public serve **raw Mongo bytes** (không strip). Parser admin **strip** `body.collocations`. Phase 3 **bắt** PATCH gửi `collocations: []`. Stored cũ còn chips → compare luôn lệch → `$set generatedAt: now` → hash đổi → public lazy-gen dù text guide không đổi. Version-stale + cùng sections cũng không no-op (version ≠ stamp) → cùng hệ quả.
- **Failure scenario:** Admin mở tab Hướng dẫn đề published (cache có body.collocations legacy), bấm Lưu (RHF dirty vì strip/`[]`). Server coi content đổi, restamp `generatedAt`. Essay hash lệch. Visitor kế đốt 1 essay gen. Banner "stale" hiện sau Save "không đổi gì".
- **Evidence:** apps/api/src/ielts-writing-framework/sample-source-identity.ts:27
- **Suggested fix:** Hash chỉ `sections` (hoặc canonical stripped), không `generatedAt`. No-op compare trên parsed/stripped cả hai phía. Version-only bump không đổi `generatedAt` / không đổi digest essay. Test: Save guide identical sections → `sourceHash` essay không đổi.

---

## Finding 5: Cùng trang metadata Save đổi `prompt|task|type|imageUrl` — hash flip, 0 cascade

- **Severity:** High
- **Location:** Phase 2 Save metadata; Phase 3 spend warning (chỉ guide/collo)
- **Flaw:** `createSampleSourceHash` gồm `task/type/prompt/imageUrl` **và** guide/collo. `adminWritingQuestionUpdateSchema` + `toUpdatePayload` luôn gửi 4 field đó. Phase 3 chỉ toast khi `cascade.publicWillLazyRegenerate` từ PATCH surface. Callers update: `updateAdminQuestion` ← `use-admin-question-mutations.ts` only — plan không bảo hook emit cascade/stale essay. Locked #4 chỉ nói PATCH guide/collo.
- **Failure scenario:** Admin sửa 1 câu prompt đề published, Lưu (stay). Essay hash lệch im lặng. User public GET sample-essay → gen. Không banner, không `publicWillLazyRegenerate`. Đổi `task` còn phá lock editor + parser T1/T2.
- **Evidence:** apps/api/src/ielts-writing-framework/sample-source-identity.ts:35
- **Suggested fix:** Sau `PATCH :id` published: tính lại hash vs stored essay; trả cùng `cascade` hoặc FE so `updatedAt`+surface GET. Cảnh báo giống guide/collo. Đổi `task` published: confirm cứng.

---

## Finding 6: `getById` architecture bỏ null-check — 500, không 404

- **Severity:** Medium
- **Location:** Phase 1, section "Architecture" / step 4
- **Flaw:** Data flow: `requireObjectId` → `findOne({_id})` → `toResponse`. `toResponse` deref `doc._id` không guard. Mọi write path hiện tại `if (!updated) throw NotFoundException`. Test list có "missing 404" nhưng bước implement không ghi throw. Invalid id OK qua `requireObjectId`; **missing ObjectId hợp lệ** → `findOne` null → TypeError 500 (có thể lộ stack nếu filter prod lỏng).
- **Failure scenario:** Pencil / deep-link id đã archive-xóa cứng / gõ nhầm hex 24 ký tự. Page error "Failed to load" + 500, không copy 404 như `admin-user-detail`.
- **Evidence:** apps/api/src/admin/admin-writing-questions.service.ts:510
- **Suggested fix:** `if (!doc) throw new NotFoundException(NOT_FOUND_MESSAGE)` trước `toResponse`. Ghi rõ trong Architecture, đừng chỉ trong test bullet.

---

## Finding 7: "8 kinds" vs parser — `generic` không bao giờ GET 200; editor chết

- **Severity:** Medium
- **Location:** Phase 1 GET validity table; Phase 3 "Cover 8 kinds" + "generic only nếu cache đang generic"
- **Flaw:** `hasTask2Framework` `else return false` với mọi kind khác intro/body/conclusion/paraphrasing. `hasTask1Framework` chỉ 4 kind t1-*. GET 404 khi parse fail. Cache generic-only → 404 empty, không editor. Discriminated union 8 kinds ở contract **không** có nghĩa GET/PATCH serve generic. Phase 3 tự mâu thuẫn: "GET 200 — hiếm; parse T1/T2 fail → 404 empty".
- **Failure scenario:** QC mở đề cache generic (rollout skew / fallback). Tab empty "Chưa có hướng dẫn". Không sửa được. Contract test "accept 8 kinds" trên patch schema Zod — API 400 `missing_sections`. Cook viết 8 editor; 1 nhánh không có fixture GET.
- **Evidence:** apps/api/src/writing-questions/writing-guide-model-output.ts:116
- **Suggested fix:** Bỏ editor generic khỏi acceptance, hoặc GET generic parseable = 200 `validity:'legacy'` (không ép T1/T2 lock). Đừng claim 8 kinds serve được.

---

## Finding 8: 3 predicate essay khác nhau — GET 200 / public serve / PATCH 400

- **Severity:** Medium
- **Location:** Phase 1 PATCH validate essay; GET essay current
- **Flaw:** Public serve: `sample-essay.service` `currentEntry` = hash + **normalize only** (comment: word floor là generate-time). Generate cache-check: `parseGeneratedSampleEssay` (`generationMode: true`, T2 floor **210**). Admin PATCH: `validateWritingStructure({ generationMode: false })` floor **250** + sentence/overview lint. Plan GET theo predicate #1. Essay 220 chữ T2: học viên thấy, admin GET 200+editor, Save 400. Test "249 words → 400" cố ý, **không** nói GET/public đã serve bài đó.
- **Failure scenario:** Admin sửa 1 typo bài mẫu published (gen mode 210–249 từ). Save fail. Họ nghĩ form hỏng. Nới tay xóa câu → vẫn 400. Không đường "save as-is".
- **Evidence:** apps/api/src/writing-questions/sample-essay.service.ts:81
- **Suggested fix:** PATCH dùng cùng predicate public serve (normalize + optional lint warn), hoặc GET `validity:'current'` chỉ khi pass official floors. Một hàm shared, cấm copy thứ 3.

---

## Finding 9: GET 404 = empty UI + PATCH đòi cache có — cache hỏng không sửa được

- **Severity:** Medium
- **Location:** Phase 1 404 rules; Phase 3 empty/legacy
- **Flaw:** 404 = question absent **hoặc** cache absent **hoặc** unparseable. FE 404 → empty, không editor. PATCH 404 nếu thiếu framework **entry**. Framework entry tồn tại nhưng normalize fail + legacy parse được → GET 200 `legacy` **view-only**, không mount PATCH. Plan 0 generate. Không `$unset`, không overwrite unparseable.
- **Failure scenario:** `sampleEssayFrameworks[ver]` corrupt, `sampleEssay` legacy còn. Admin thấy banner legacy, không Save. Public `currentEntry` miss → lazy-gen (Finding 1). Admin không ghi đè framework hỏng bằng form. Đề draft: public 404, admin kẹt empty đến 260815 POST — mà Phase 3 260815 bị drop dialog.
- **Evidence:** plans/260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content/phase-01-start.md:31
- **Suggested fix:** Unparseable + entry tồn tại: GET 200 `validity:'stale'` + editor, PATCH overwrite. Legacy: cho "thay bằng framework" (tạo entry) hoặc tách 404 question vs 404 cache (`404` vs `200 { empty: true }`) để UI không nói "chưa generate" khi cache rác.

---

## Finding 10: Phase 3 "giữ ApiHttpError" — public fetch **không** throw `ApiHttpError`

- **Severity:** Medium
- **Location:** Phase 3 Implementation step 2
- **Flaw:** "404 throw `ApiHttpError` (giữ)". `fetchWritingGuide` throw `new Error(\`API error: ${res.status}\`)` — không có `.status`. `fetchAdminUser` mới dùng `ApiHttpError`. Nếu cook copy public client (đúng việc plan cấm URL nhưng dễ copy error handling), `error.status === 404` fail, queryFn null-on-404 không nhận, tab/page error boundary — trái locked #6 empty-not-page-404.
- **Failure scenario:** Surface GET 404 (draft chưa gen). Query throw Error thường. `retry: false` nhưng error không map empty → cả tab đỏ hoặc (nếu không bắt) page fail. Empty copy không bao giờ hiện.
- **Evidence:** apps/web/src/app/api-client.ts:81
- **Suggested fix:** Clone `fetchAdminUser` (`ApiHttpError` + `encodeURIComponent`). Xóa chữ "giữ". Test: 404 → `null` / empty copy, không `isError` page.

---

## Contract verifier — callers (không "update all")

| Symbol plan đổi | Callers sống | Plan cover? |
|---|---|---|
| `toUpdatePayload` | `admin-question-form-dialog.tsx:85`, `admin-question-image-upload.test.ts:10` | Có — move + đổi import test |
| `editingQuestion` / `onEdit` | `admin-questions-list.tsx:33,194,211`, `admin-questions-table.tsx:32,124`, `admin-question-row-actions.tsx:20,50` | Có — xóa từng site |
| `AIGuide` | chỉ `writing-guide-panel.tsx:161` (nội bộ) | Có — extract + panel import lại |
| `CollocationGroupSection` | chỉ `collocation-suggestions-panel.tsx:143` | Có |
| `parseCollocationGroups` / `toCurrentCollocationGroups` | `collocation.service.ts:82,119,180,323-331` | Export only — OK nếu không đổi signature |
| `updateAdminQuestion` | `api-client.ts:750`, `use-admin-question-mutations.ts:47` | Không nest surface vào schema — OK; **thiếu** cascade metadata (F5) |
| `adminWritingQuestionUpdateSchema` | controller `update` `:170` | Cấm nest — OK |
| GET surface paths | **chưa có** trong api; **đã spec** ở 260815 phase-02 | **Thiếu amend trước cook** (F3) |

`HANDLER_NAMES` hiện `list…removeWatermark` (`guard-wiring.test.ts:9-17`) **không** gồm `crawlStatus`/`triggerCrawl`/`uploadImage` sẵn có. Plan thêm 7 tên, vẫn bỏ sót 3 handler cũ — guard test không chứng minh class-level inherit cho crawl/upload.

---

## Fact-check misses (không đủ finding riêng)

- Phase 1 cite `sample-source-identity.test.ts:32-53` cho "`generatedAt` trong digest" — test đó đổi **sections/groups/absent**, không `generatedAt`. Hash full object (`:27-29`) mới là evidence đúng.
- Phase 2 `routes/admin.tsx:6-17` "non-admin → `/questions`": unsigned → `/sign-in` (`admin-gate.tsx:21-24`); 401/403 → `/questions` (`:29-30`).
- Phase 1 `controller.ts:52-53` AuthGuard: `@UseGuards` là **:53**; `:52` là `@Controller`.
- `vite.config.ts:29` tanstackRouter — đúng.
- `packages/contracts/test/admin-writing-questions-type-contracts.test.ts` tồn tại (`:90` mới assert `submissionCount`).

---

## Plan tasks

Phase 1–4 đều `todo`. Không task nào complete. Không recommend mark done.

Bắt buộc trước cook Phase 1: F3 amend 260815 GET; F1/F2 quyết định lock lazy-gen + write-guard; F4 định nghĩa canonical no-op.

---

Status: DONE_WITH_CONCERNS
Summary: Plan mở PATCH cache published rồi dựa public GET 0-auth để regen — write-guard hiện tại để AI đè QC và giặt spend vào `userId: system`. 260815 Phase 2 vẫn spec GET 404 trùng path. No-op/hash/metadata không đóng spend. Generic 8-kind và 3 predicate essay là claim sai.
Concerns/Blockers: Không cook Phase 1 đến khi chốt write-guard/skip-lazy-gen và xóa 3 GET khỏi 260815 phase-02. F1–F3 block ship.
