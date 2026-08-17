# Red team — Assumption Destroyer + Fact/Contract (Standard)

Date: 2026-08-17
Plan: `260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content`
Lens: giả định "sẽ work" / dep ẩn / error path / state lifetime. Fact-check ~10 claim/phase. Contract callers. Không lint/build/test. Không sửa plan.

## Scope

- Files: `plan.md`, `phase-01`–`phase-04`, đối chiếu `apps/api`, `apps/web`, `packages/contracts`, `plans/260815-0911-…`
- Focus: plan quality vs code thật
- Scout: metadata Save stale essay; 260815 Phase 2 vẫn GET 404-on-stale; parser không throw; `currentEntry` nhân đôi; create→`$id` tab trống vĩnh viễn

## Fact-check (mẫu)

| Claim | Kết quả | Evidence |
|---|---|---|
| Chưa `getById` | Đúng | grep `getById` trong `apps/api` = 0 |
| `toResponse` metadata-only | Đúng | `admin-writing-questions.service.ts:510-526` |
| `requireObjectId` 404 | Đúng | `:44`, `:481-483` |
| `GUIDE_SCHEMA_VERSION` + 8 kinds | Đúng | `writing-question-contracts.ts:62,196-205` |
| `parseCollocationGroups` private | Đúng | `collocation.service.ts:331` |
| Hash essay không title/sourceUrl | Đúng | `sample-source-identity.ts:32-42` |
| Digest **có** `generatedAt` | Đúng code `:27-29`. Test `:32-53` **không** assert generatedAt-only — plan cite test sai | |
| Public sample GET lazy-gen, 0 auth | Đúng | `writing-questions.controller.ts:86-99` |
| `generationMode: false` = 150/250 | Đúng; **im lặng** câu/figure `:97-119` | `ielts-writing-structure-validator.ts:81-82` |
| Generate essay floor 210 | Đúng | `sample-essay-model-output.ts:59` |
| `index.ts:23` chỗ re-export | Đúng | |
| `docs/system-architecture.md:214-215` | Đúng (edit = Dialog) | |
| `fetchAdminUser` `:670-679` | Đúng | |
| `vite.config.ts:29` | Đúng | |
| Service 568 dòng | Đúng `wc` = 568 | |
| generic GET 200 "hiếm" | **Sai** — parse T1/T2 fail = 404 | `writing-guide-model-output.ts:106-118` |
| "Map parser throw" | **Sai** — return `{ok,issues}` | `:23-68` |
| 260815 Phase 2 = "3 POST only" | **Mâu thuẫn file** | overview vs `phase-02:18` |
| `blocks` cả 260815 | Frontmatter block all; prose chỉ Phase 3 | `plan.md:10,48-50` |

Callers load-bearing: `toUpdatePayload` (`admin-question-form-dialog.tsx:85` + test `:10`); `onEdit` (`admin-questions-table.tsx:124`, `admin-question-row-actions.tsx:20,50`); `update()` không đụng cache (`admin-writing-questions.service.ts:228-278`); public `fetchWritingGuide` **không** `ApiHttpError` (`api-client.ts:81-86`).

State mới: query `["admin","question",id]` + `["admin","question-surface",id,kind]`. `validity`/`cascade` ephemeral. Metadata Save (Phase 2) **không** đụng surface keys. `sampleAnswer` form ≠ essay tab — plan nói, không bind.

---

## Finding 1: 260815 Phase 2 vẫn spec 3 GET 404-on-stale trên cùng controller — Phase 4 amend sau khi đã ship

- **Severity:** Critical
- **Location:** Phase 4, section "Implementation Steps" 1–2; `plan.md` Cross-Plan
- **Flaw:** `plan.md` + 260815 overview: Phase 1–2 **unblocked**, "cấm GET", 260817 owns GET `200+validity`. File **cook đọc** (`phase-02`) vẫn: 6 route gồm 3 GET; stale-version/stale-hash → 404; step 3 "Thêm 3 GET"; test GET 404-on-stale. Phase 4 mới sửa body 260815 **sau** Phase 1 gắn GET lên `AdminWritingQuestionsController`. Frontmatter `blocks: [260815-…]` vs prose "chỉ Phase 3" — tooling/cook chọn 1 trong 2 là race.
- **Failure scenario:** Cook 260815 Phase 2 chạy tuần này (prose unblocked). Nest 2 handler cùng `GET :id/writing-guide` hoặc overwrite validity. Stale-parseable → 404. Phase 3 tab empty "Chưa có bài mẫu" dù cache có. Locked #7 chết. Badge 260815 vs GET lệch tùy merge sau.
- **Evidence:** `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-02-api-admin-generate-review-endpoints.md:18`
- **Suggested fix:** Amend `phase-02` **trước** cook Phase 1. Xóa 3 GET khỏi related files + steps + tests. `blockedBy` thật sự Phase 2 đến khi file sạch. Success 260815 `plan.md:73` sửa ngay, không đợi Phase 4.

---

## Finding 2: `cascade.publicWillLazyRegenerate` mời đúng public path ghi đè PATCH human — persist 0 CAS `sourceHash`, 1 GET fan-out 2–3 AI

- **Severity:** Critical
- **Location:** Phase 1, "PATCH write rules" 7; locked #4
- **Flaw:** Plan **cố ý** để essay stale sau PATCH guide/collo để visitor `GET /writing-questions/:id/sample-essay` lazy-gen. Endpoint **không auth**. `generateOnDemand` trước hết `getOrGenerateGuide` + `getOrGenerateSuggestions` (guide stale → thêm 1–2 AI), rồi `updateOne` filter chỉ `_id+status+task+type+prompt+imageUrl`. Không CAS `sourceHash` / essay bytes. Human PATCH essay giữa chừng vẫn match.
- **Failure scenario:** Đề published. Admin Lưu hướng dẫn → cascade toast. Visitor (hoặc tab student) gọi public sample. Gen 15–60s (+ regen guide nếu task/parse lệch). Admin Lưu bài QC. `updateOne` matchedCount=1 → **xóa bài human**, ghi AI. Token cháy, QC mất, không rollback.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-framework.service.ts:152`
- **Suggested fix:** Persist gen: filter `sampleEssayFrameworks.{ver}.sourceHash` = hash lúc bắt đầu (hoặc field absent). Human restamp → `matchedCount=0` → throw, không `$set`. Warn không chặn race. Researcher-02 Q3 (unpublish trước PATCH published) — plan lock "warn không block" **không** xử lý lỗ này.

---

## Finding 3: Create → `$id` (locked #5) + PATCH 404 absent + 0 generate = 3 tab chết — plan giả độc lập

- **Severity:** High
- **Location:** `plan.md` locked #5/#6; Phase 1 PATCH rule 2; Phase 2 create navigate
- **Flaw:** Create luôn `draft`, không cache (`admin-writing-questions.service.ts` insert không `$set` 3 surface). GET surface 404 → empty, không editor. PATCH absent → 404, "không tạo cache từ không". Generate = non-goal, 260815 POST "later". `blockedBy: []`. Success không đo "draft mới sửa được surface".
- **Failure scenario:** Admin Tạo câu hỏi → navigate `/admin/questions/$id` (đúng lock). 3 tab: "Chưa có hướng dẫn/collocation/bài mẫu đã generate." Không nút Tạo. Feature "editable generated learning content" chỉ sống nếu (a) 260815 POST đã ship hoặc (b) đề **published** đã bị visitor/prewarm đốt token. Plan 2.5d editors không chạy trên happy path chính.
- **Evidence:** `apps/web/src/app/components/admin-questions-list.tsx:92`
- **Suggested fix:** Ghi dep tường minh: Phase 3 editors **không** usable đến khi 260815 POST generate (hoặc prewarm) ghi cache. Đừng claim ship đủ learning-content edit như epic độc lập. Empty copy nói "cần generate (plan khác)", không "chỉ sửa được khi cache đã có" như đã có sẵn.

---

## Finding 4: Save metadata (nút chính trang) stale essay + có thể regen guide — 0 cascade, 0 invalidate surface

- **Severity:** High
- **Location:** Phase 2 Save stay / Invalidation; Phase 1 cascade chỉ PATCH **surface**
- **Flaw:** `createSampleSourceHash` hash `task/type/prompt/imageUrl` + digest guide/collo. `update()` `$set` đúng field đó, không restamp `sourceHash`, không trả `cascade`. `isFreshGuide` re-parse theo **task hiện tại** — đổi T2→T1 = miss → public regen guide. Phase 2 `invalidateQuestion` = list + `["admin","question",id]`. Phase 3 invalidate surface **chỉ** sau Save tab. Watermark/status/archive hôm nay chỉ list (`use-admin-question-mutations.ts:50-91`). Researcher-02 §7.3 follow-up warn PATCH `:id` — plan cắt.
- **Failure scenario:** Admin sửa prompt/ảnh đề published, Lưu thay đổi, stay. Essay tab 30s vẫn `validity:'current'`. Visitor GET sample → hash miss → AI. Đổi task: public GET guide regen (spend #2) rồi essay stale (spend #3). Banner Phase 3 không hiện (chỉ sau Save guide/collo).
- **Evidence:** `apps/api/src/admin/admin-writing-questions.service.ts:228`
- **Suggested fix:** `update()` khi `task|type|prompt|imageUrl` đổi: trả/tính cascade giống surface. Phase 2 toast published. Invalidate mọi `["admin","question-surface",id,*]`. Watermark + status/archive cùng set.

---

## Finding 5: "Reuse `currentEntry`" — đã có 2 predicate khác nhau; reuse as-is = 404-on-stale (phá locked #7)

- **Severity:** High
- **Location:** Phase 1 GET validity table; "predicate `sample-essay.service.ts:78-91`"
- **Flaw:** `SampleEssayService.currentEntry` (`:78-91`): hash lệch → `undefined`; rồi **chỉ** `normalizeSampleEssaySections`. `SampleEssayFrameworkService.currentEntry` (`:249-256`): hash lệch → `undefined`; rồi `parseGeneratedSampleEssay` = `generationMode: true` (floor 210 + câu). Cả hai: hash lệch = miss, **không** có nhánh stale-200. 260815 Phase 1 muốn export **1** helper (`phase-01:30`). Cook "reuse" hàm đó → GET stale-hash 404. Locked #7 + Phase 3 editor stale chết.
- **Failure scenario:** Cook copy framework `currentEntry` (gần generate). Essay public serve được (normalize-only, 230 từ) → admin GET 404 empty. Hoặc copy đúng serve-path nhưng giữ `if (hash !==) return undefined` → QC không load bài lệch hash — đúng lỗ 260815 GET mà plan này supersede.
- **Evidence:** `apps/api/src/writing-questions/sample-essay.service.ts:78`
- **Suggested fix:** Cấm gọi `currentEntry`. Viết helper riêng: normalize OK + hash match → `current`; normalize OK + hash lệch → `stale` 200; normalize fail + legacy OK → `legacy`; else 404. Test hash-mismatch **200**. 260815 export helper phải **không** thay GET này.

---

## Finding 6: `parseGeneratedWritingGuide` không throw — step 5 "map throw" nuốt 400

- **Severity:** High
- **Location:** Phase 1 Implementation Steps 5 vs PATCH write rule 3
- **Flaw:** Rule 3 đúng: fail → 400 `{issues}`. Step 5: "Map parser throw". Parser return `{ok:false, issues}` (`:23-68`), **không throw**. Collo `parseCollocationGroups` **có** throw (`:331-333`). Cook theo step 5: `{ok:false}` đi tiếp `$set` body raw. Zod patch `.strict()` không chạy `non_vi_script`. Test "fail→400" viết theo throw → phantom green.
- **Failure scenario:** Admin dán Hebrew vào thesisHint. `{ok:false, issues:['non_vi_script']}`. Service không map. Cache bẩn. Public `isCachedWritingGuideCurrent` false → lazy regen published.
- **Evidence:** `apps/api/src/writing-questions/writing-guide-model-output.ts:23`
- **Suggested fix:** Step 5: `if (!parsed.ok) throw new BadRequestException({ message: 'Invalid body', issues: parsed.issues })`. Test `non_vi_script` + `missing_sections`. Cấm dựa throw.

---

## Finding 7: 260815 Phase 1 `hasWritingGuide` = version-only — lệch public `isFreshGuide` và admin GET validity; Phase 4 không sửa phase-01

- **Severity:** High
- **Location:** Phase 4 amend 260815 plan.md/phase-02/03 only; 260815 Phase 1 **unblocked**
- **Flaw:** 260815 `phase-01:28`: `hasWritingGuide = version === GUIDE_SCHEMA_VERSION` — **không** `isCachedWritingGuideCurrent`. Public hit cần **cả hai** (`writing-guide.service.ts:242-247`). Admin GET current = parse OK **và** version. Phase 4 đổi success criteria badge = `validity==='current'` nhưng **không** đụng phase-01 implementation. Cook 260815 P1 tuần này ship flag sai.
- **Failure scenario:** Admin đổi task T2→T1, Save metadata. `writingGuide.version` vẫn stamp hiện tại → list badge G ✓. Admin GET guide parse fail → 404 empty "Chưa có". Public `isFreshGuide` false → regen. Ba UI/API ba sự thật.
- **Evidence:** `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-01-api-service-layer-allow-unpublished.md:28`
- **Suggested fix:** Sửa phase-01 **ngay**: `hasWritingGuide` = cùng predicate public `isFreshGuide` (version + parse). Phase 4 phải amend phase-01, không chỉ phase-02/03. Badge = admin GET `validity==='current'`.

---

## Finding 8: GET/PATCH essay không spec mapper — spread framework entry lộ `sourceHash`

- **Severity:** Medium
- **Location:** Phase 1 Architecture / Security "cấm sourceHash"; Implementation Step 5 "Dates → ISO"
- **Flaw:** Public `SampleEssayResponse` = `{questionId, sections, generatedAt}` (`sample-essay-contracts.ts:9-13`). Mongo entry = `{sourceHash, sections, generatedAt}` (`sample-essay-types.ts:4-8`). `toResponse` metadata **cố ý** omit `contentHash`. Surface service mới: không hàm map, không cấm spread. Controller trả raw. Zod input-only (pattern `update` `:165-178`). Contract test schema không chặn extra JSON key trên wire.
- **Failure scenario:** Cook `return { ...entry, validity, source:'framework' }`. Response JSON có `sourceHash`. Admin FE/devtools + log proxy lộ hash. Attacker biết input set (`task/type/prompt/image/guide/collo`) — ít giá trị crack, vẫn phá "cấm lộ" + Security Considerations.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-types.ts:4`
- **Suggested fix:** Viết `toEssaySurfaceResponse` omit `sourceHash`. Test service assert `'sourceHash' in body === false`. GET guide/collo cùng map, không spread Mongo subdoc.

---

## Finding 9: GET 404 gộp absent + unparseable — empty copy nói dối; đổi task orphan cache

- **Severity:** Medium
- **Location:** Phase 1 GET validity 404; Phase 3 empty copy; Phase 3 generic editor
- **Flaw:** 404 = không doc / không field / parse fail. FE một copy: "Chưa có hướng dẫn đã generate." Researcher-02 `:262` muốn "cache hỏng — Generate lại". Plan gộp. Đổi `task` trên cùng page: `parseGeneratedWritingGuide(newTask, oldSections)` fail (`hasTask2Framework` reject kind lạ `:116`) → empty. Cache Mongo còn. PATCH rule 2: field **có** → không 404 absent; validate incoming → 400. UI không mount editor. Generic GET 200 "hiếm" **không tồn tại** (parse T1/T2 fail = 404) — success "8 kinds + generic path" chết.
- **Failure scenario:** QC đổi Task 2→1, Save. Tab hướng dẫn "Chưa có". Cache T2 orphan. Public regen (Finding 4). Cook viết editor generic + fixture GET 200 generic — prod không bao giờ 200.
- **Evidence:** `apps/api/src/writing-questions/writing-guide-model-output.ts:116`
- **Suggested fix:** Phân 404 absent vs 422/404 `unparseable` + copy khác. Đổi task: banner "cache lệch task — không sửa được trên form". Cắt generic editor khỏi success. GET 200 kinds = T1 bộ 4 + T2 bộ 5.

---

## Edge (không tách finding)

- No-op `JSON.stringify(parsed)` vs Mongo raw + `stripBodyCollocations` `:97-99` + Phase 3 gửi `collocations:[]` → restamp `generatedAt` → essay hash lật (digest `:27-29`). Fixture không chips = test xanh, prod spend.
- PATCH essay `generationMode: false` + câu/figure `:97-119`; generate persist 210 từ; Phase 3 Save `!dirty` disable → rule 6 re-anchor không đi được từ UI.
- `plan.md:61` "Không 2 phase sửa cùng 1 file" vs Phase 2+3 cùng `api-client.ts`, `query-options`, `mutations`, `edit-page.tsx`. Sequential ≠ ownership.
- `fetchWritingGuide` throw `Error` không `status` (`api-client.ts:85`). Clone nhầm → Phase 3 `error.status===404` fail → cả trang đỏ. Plan nói clone `fetchAdminUser`.
- `HANDLER_NAMES` thiếu `crawlStatus`/`triggerCrawl`/`uploadImage` (`guard-wiring.test.ts:9-17`). Thêm 7 tên không vá lỗ sẵn.
- `AdminGate` unsigned → `/sign-in` (`admin-gate.tsx:21-23`), không `/questions` như Phase 2 Security viết.

## Recommended actions (trước cook)

1. Amend 260815 `phase-02` + `phase-01` flags **ngay**; block Phase 2 đến khi hết GET (F1, F7).
2. CAS `sourceHash` trên generate persist trước khi ship PATCH published (F2).
3. Ghi dep: editors chết đến 260815 POST; đừng pretent độc lập (F3).
4. Metadata/watermark/status → cascade + invalidate surface (F4).
5. Helper GET essay riêng, cấm reuse `currentEntry` (F5).
6. Map `{ok:false}`; mapper omit `sourceHash`; cắt generic success (F6, F8, F9).

## Metrics

- Type Coverage: n/a (plan)
- Test Coverage: n/a
- Linting Issues: n/a
- Claims sampled: 20. Sai/lệch: 5 (generic GET 200; parser throw; test generatedAt; 260815 Phase 2 GET; `blocks` vs prose).

## Unresolved questions

1. Product chấp nhận cấm PATCH surface khi `published` (unpublish trước) thay CAS gen? Researcher-02 Q3 mở; lock "warn" không chặn F2.
2. Ai cook 260815 Phase 1–2 tuần này? Nếu có: F1+F7 là blocker lịch.
3. Re-anchor stale essay: nút riêng skip floor, hay chấp nhận visitor regen? Floor 250 khi **đổi chữ** đã lock — đừng đảo im lặng.

Status: DONE_WITH_CONCERNS
Summary: 9 finding (2 Critical, 5 High, 2 Medium). Plan giả độc lập + giả 260815 không đụng GET, nhưng phase-02 260815 vẫn thêm GET 404-on-stale; cascade mời public gen ghi đè human; create→edit không có cache để sửa.
Concerns/Blockers: F1 + F2 block cook song song / ship PATCH published. F3 = epic không deliver learning-content edit trên happy path.
