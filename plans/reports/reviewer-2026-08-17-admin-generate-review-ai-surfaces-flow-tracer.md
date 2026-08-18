# Reviewer — Flow Tracer (plan 260815-0911)

Date: 2026-08-17
Worktree: `Ieltswritingaigrader-196-admin-generate-review-ai-surfaces`
HEAD: `develop@3d0c4467` (verified)
Role: Failure Mode Analyst / Flow Tracer
Scope: plan document, not code. Grep/read only. No lint/build/test.

## Verdict

Plan không deliver issue #196. Absorb #218 cắt first-generate. Cascade guide→essay + no-force + CAS `#216` là dead path. Force identity-guard chỉ bảo vệ in-flight Map. Public lazy-regen sau stale không persist.

Phases 1–6 đều `todo`/`pending`.

---

## Finding 1: First-generate UI bị absorb #218 nuốt — essay empty là mega-request

- **Severity:** Critical
- **Location:** Phase 5, section "Placement"; Phase 3, "Không tạo dialog / Tạo tất cả"
- **Flaw:** Phase 3 drop dialog + "Tạo tất cả". Phase 5 guide/collocations chỉ hiện nút khi `validity === 'stale'`. Empty = không nút. Prewarm CLI chỉ `status: 'published'`. Draft không có đường generate guide/collocations. Nút duy nhất trên empty draft là essay → `generateOnDemand` tự gọi deps guide+colloc rồi essay trong 1 HTTP (~150s).
- **Failure scenario:** Admin mở draft mới. Tab G/C = empty copy "dùng prewarm hoặc plan 196". Bấm essay "Tạo lại". Request tự sinh 3 surface, vượt proxy, client 504, token đã cháy. Publish warning vẫn hiện thiếu G/C nếu deps fail giữa chừng. Issue #196 (generate trước publish) không có UI.
- **Evidence:** `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-05-web-tab-ui-regenerate-buttons-tests.md:21-23`; `phase-03-web-admin-generate-buttons-review-dialog.md:22`; `apps/web/src/app/components/admin-question-learning-surface-shared.tsx:43-57`; `apps/web/src/app/components/admin-question-learning-guide-tab.tsx:63`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:152-154`; `apps/api/src/writing-questions/learning-content-prewarm.service.ts:187`
- **Suggested fix:** Guide/collocations empty cũng hiện nút "Tạo" (no force). Cấm essay generate khi deps empty — FE disable + API 409 nếu guide/colloc absent. Không dựa vào deps tự sinh trong cùng request.

## Finding 2: No-force essay regen vs CAS — stale same-version luôn throw

- **Severity:** Critical
- **Location:** Phase 1, "Essay write-guard: GIỮ CAS"; Phase 4–5, "nút KHÔNG dùng force"
- **Flaw:** CAS `$or: [sourceHash $exists:false, {sourceHash: sourceHashAtStart, generatedAt: generatedAtAtStart}]`. Sau guide/colloc regen, entry cùng version còn `sourceHash=H_old`. Regen no-force tính `sourceHashAtStart=H_new`, `generatedAtAtStart=G_old`. Không clause nào match → throw sau khi đã gọi model. Public `getOrGenerateSampleEssay` đi cùng path rồi map lỗi thành 503.
- **Failure scenario:** Admin force/regen guide trên đề published. Essay tab stale, bấm "Tạo lại" (no force). Spend 8–12k token, 500 "Question source changed". Visitor GET `/writing-questions/:id/sample-essay` → miss → generateOnDemand → cùng CAS fail → 503. Legacy (nếu có) chỉ sau catch; không legacy thì outage. Success criteria "regen guide → essay flip stale → regenerate OK" không thể đúng với CAS hiện tại.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-framework.service.ts:184-249`; `apps/api/src/writing-questions/sample-essay.service.ts:36-61`; `apps/api/src/writing-questions/writing-questions.controller.ts:86-98`; `phase-01-api-service-layer-allow-unpublished.md:28`; `phase-04-web-data-layer-regenerate-api-client-mutations.md:21-26`; `phase-05-web-tab-ui-regenerate-buttons-tests.md:63`; `plan.md:86-89`
- **Suggested fix:** Trên hash-mismatch, unset entry (hoặc CAS thêm nhánh "entry vẫn đúng H_old+G_old như lúc đọc") **trước** AI. Test bắt buộc: stale same-version → persist H_new. Public path cùng test. Không để UI no-force giả định get-or-generate overwrite được stale entry.

## Finding 3: Force identity-guard chỉ bảo vệ Map — orphan vẫn ghi đè sau $unset

- **Severity:** Critical
- **Location:** Phase 1, "Force-regenerate: bypass in-flight + identity-guard"
- **Flaw:** Identity-guard `inFlight.get(key) === promise` chỉ quyết định ai được `delete` Map. Orphan promise vẫn chạy `updateOne({ _id, status })` — guide/colloc không CAS. `$unset` rồi orphan write late → force content bị nội dung pre-force đè. Essay force `$unset` mở `$exists: false`; orphan write match nhánh đó.
- **Failure scenario:** Public/lazy gen P1 đang in-flight. Admin `?force=true`: replace Map, `$unset`. P1 xong, write old guide (matchedCount 1). P2 write new. Last-write-wins: nếu P1 sau P2, admin nhận 200 force nhưng disk = pre-force. Essay: P1 sau unset match `$exists:false`; P2 rồi fail CAS (hash đã có) → admin force 500, disk = pre-force.
- **Evidence:** `apps/api/src/writing-questions/writing-guide.service.ts:261-268,347-355`; `apps/api/src/writing-questions/collocation.service.ts:146-155,169-171`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:81-88,244-249`; `phase-01-api-service-layer-allow-unpublished.md:25-26`
- **Suggested fix:** Force: generation token / expected-absent predicate trên write filter (guide/colloc pin `writingGuide.generatedAt` pre-unset hoặc `$exists:false` sau unset). Hoặc await/abort P1 trước `$unset`. Identity-guard Map là cần nhưng không đủ. Test: P1 write sau force unset không matchedCount 1.

## Finding 4: Serve-stale collocation + force unset = 200 nội dung cũ, disk rỗng

- **Severity:** High
- **Location:** Phase 1, force path collocations; không mention serve-stale
- **Flaw:** `generateAndPersistSuggestionsUncached` catch → serve snapshot `question.collocationSuggestions` (in-memory), không re-read, không write. Force `$unset` rồi gọi generate với snapshot pre-unset: AI fail → HTTP 200 groups cũ, Mongo trống. Force không tắt serve-stale. Prewarm re-read thì throw; admin POST thì không.
- **Failure scenario:** Admin force colloc, OpenAI 500. Response 200 stale. GET admin 404 (unset). Public GET miss → gen lại. Admin tưởng force OK. Orphan P1 fail cũng serve-stale snapshot cũ cho caller public trong khi disk đã unset.
- **Evidence:** `apps/api/src/writing-questions/collocation.service.ts:123-132,175-191`; `phase-01-api-service-layer-allow-unpublished.md:25-26`; `phase-02-api-admin-generate-review-endpoints.md:19`
- **Suggested fix:** `force===true` → tắt serve-stale, re-read sau unset, snapshot không collocations. Fail = throw. Test: force + AI fail = error + field absent.

## Finding 5: hasSampleEssay = legacy không có nghĩa public không lazy-regen

- **Severity:** High
- **Location:** Phase 1 flags; plan.md Success Criteria + Finding 11
- **Flaw:** Plan: badge = "public sẽ không lazy-regen". Public: `currentEntry` miss (hash stale) **luôn** `generateOnDemand` trước; legacy chỉ trong `catch`. `hasSampleEssay ||= legacy` → badge ✓ khi framework stale + legacy còn. Predicate đúng đã có: `computeSampleEssayStaleCascade.publicWillLazyRegenerate`.
- **Failure scenario:** Admin regen guide. E badge ✓ (legacy). Soft publish không warn. Visitor 1 chịu 90s + spend (rồi CAS fail — Finding 2) hoặc nhận legacy sau fail. Admin tin QC xong.
- **Evidence:** `apps/api/src/writing-questions/sample-essay.service.ts:36-58`; `apps/api/src/admin/admin-question-learning-content.service.ts:430-448`; `plan.md:79-81`; `phase-01-api-service-layer-allow-unpublished.md:32`
- **Suggested fix:** `hasSampleEssay` = current hash+normalize only. Legacy = flag/`validity` riêng. Publish warning dùng `publicWillLazyRegenerate`, không dùng `!hasSampleEssay`.

## Finding 6: Concurrent PATCH vs generate — re-anchor không bump generatedAt; forceMount mở sibling tabs

- **Severity:** High
- **Location:** Phase 1 "generatedAt bảo vệ PATCH"; Phase 5 disable cùng tab
- **Flaw:** Re-anchor chỉ `$set sourceHash`, giữ `generatedAt`. Generate bắt đầu từ stale đã pin `sourceHashAtStart=H_new` + `generatedAtAtStart=G_old`. Re-anchor tạo đúng cặp đó → CAS match → AI đè essay admin vừa accept. Tabs `forceMount`; Phase 5 chỉ disable button **cùng tab**. Guide regen + essay "Gắn lại hash" chạy song song trên một page.
- **Failure scenario:** Guide stale → regen (60s). Essay tab vẫn live. Admin "Gắn lại hash" (chấp nhận essay cũ). Guide xong đổi digest. Essay generate (nếu bấm regenerate trước) persist đè restamp. Hoặc hai admin: một restamp, một POST generate.
- **Evidence:** `apps/api/src/admin/admin-question-learning-content.service.ts:273-287`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:184-249`; `apps/web/src/app/components/admin-question-learning-surfaces.tsx:34-47`; `apps/web/src/app/components/admin-question-learning-sample-essay-tab.tsx:70-82,122-125`; `phase-05-web-tab-ui-regenerate-buttons-tests.md:25`; `phase-01-api-service-layer-allow-unpublished.md:28`
- **Suggested fix:** Re-anchor bump `generatedAt` (cùng semantics content edit) **hoặc** generate pin hash **lúc đọc entry** không phải hash nguồn hiện tại cho nhánh CAS thứ 2. Pending generate khóa Save/Re-anchor **mọi** tab (forceMount). Test: restamp mid-gen → matchedCount 0.

## Finding 7: plan.md tự mâu thuẫn — digest-equality vs "giữ CAS"; $exists:false nuốt race guide

- **Severity:** High
- **Location:** plan.md Risks vs Session 2 decision vs Phase 1
- **Flaw:** Risks: "essay write-guard digest-equality bắt race → throw". Session 2 + Phase 1: cấm BSON equality, giữ CAS entry. CAS **không** đọc digest guide/colloc lúc write. First-gen (`$exists:false`) persist `sourceHashAtStart` dù guide vừa force/PATCH. Entry mới đã stale. Public lần sau lại generate (Finding 2 → throw).
- **Failure scenario:** Admin "Tạo tất cả" thủ công: essay POST khi guide POST chưa write xong (hoặc force guide song song). Essay persist hash cũ. Cascade ngay. Lần regen essay no-force fail (Finding 2). Double spend, essay không current.
- **Evidence:** `plan.md:93`; `plan.md:172`; `phase-01-api-service-layer-allow-unpublished.md:28,79`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:236-249`
- **Suggested fix:** Xóa claim digest-equality. Spec: re-hash ngay trước write; nếu ≠ `sourceHashAtStart` → throw (không persist stale). First-write không chỉ `$exists:false`. Test: guide đổi giữa read và write → throw, không để entry H_old.

## Finding 8: Prewarm apply call sites + AdminModule test + POST target — cook sẽ lệch nhánh

- **Severity:** Medium
- **Location:** Phase 1 filter enum; Phase 2 module wiring + POST
- **Flaw:** (a) "KHÔNG thread" chỉ liệt kê `loadQuestions` `:187`, bỏ apply-path `getOrGenerateGuide` `:166`, `prewarmQuestion` colloc `:172`, essay `:178`. Cook thread `options` vào mọi `getOrGenerate*` có thể lọt `allowUnpublished` vào prewarm. (b) Test hiện tại **cấm** `AdminModule` import `WritingQuestionsModule` — Phase 2 bắt import, không nói invert test → CI đỏ hoặc cook re-provide (cắt dedupe). (c) Phase 1 thread `getOrGenerateSampleEssay` (legacy fallback 200); Phase 2 cấm legacy 200. Không chỉ định `generateOnDemand`.
- **Failure scenario:** Prewarm `--apply` trên DB mixed draft/published sau khi options leak → spend draft. Hoặc cook giữ test, re-provide CollocationService → 2 Map, double-spend (red-team Finding 1 sống lại). POST essay fail → 200 legacy, badge ✓ giả.
- **Evidence:** `apps/api/src/writing-questions/learning-content-prewarm.service.ts:166-178,187`; `phase-01-api-service-layer-allow-unpublished.md:24,56`; `apps/api/src/admin/admin-question-learning-content.service.test.ts:212-224`; `apps/api/src/admin/admin.module.ts:27-30`; `phase-02-api-admin-generate-review-endpoints.md:19-22`; `apps/api/src/writing-questions/sample-essay.service.ts:42-58`
- **Suggested fix:** Enum mọi call site `getOrGenerate*`/`prewarm*`/`generateOnDemand` — prewarm/public truyền `undefined`. Invert test import + assert single CollocationService instance. POST essay = `generateOnDemand` only, không qua `getOrGenerateSampleEssay`.

---

## Scout / flow notes

Entry → guard → branch đã trace:

- Public GET surface: no auth, published filter, get-or-generate, 404/503. Draft 404 giữ.
- Admin GET 260817: any status, 0 AI, 200+validity. Không đụng.
- Admin POST (planned): AdminGuard → allowUnpublished → force? unset+replace map : get-or-generate.
- Essay write: CAS entry anchors, không digest nguồn lúc write.
- Colloc fail path: serve-stale snapshot.
- Prewarm: published find, rồi getOrGenerateGuide không options.

Causality ≠ correlation:

- Badge E ✓ (legacy) ≠ không spend.
- Identity-guard Map ≠ không orphan write.
- `generatedAt` CAS ≠ bảo vệ re-anchor.
- no-force get-or-generate ≠ overwrite stale same-version.

## Plan tasks

| Phase | Status in file | Complete? |
|-------|----------------|-----------|
| 1 service layer | pending | no |
| 2 admin POST | pending | no |
| 3 badges + publish warn | pending | no |
| 4 web mutations | pending | no |
| 5 tab UI | pending | no |
| 6 docs + smoke | pending | no |

Recommend: block cook. Sửa Finding 1–3 trong phase-01/02/05 trước khi implement.

## Unresolved questions

1. User chấp nhận force=true trên nút essay sau cascade (đảo kongming no-force) hay nới CAS?
2. Badge E nghĩa "không 404" hay "không spend"?
3. POST generate-sample-essay: `generateOnDemand` hay `getOrGenerateSampleEssay`?

Status: DONE
Summary: 8 findings (3 Critical). First-generate UI mất; no-force+CAS gãy cascade; force identity-guard không chặn orphan write.
Concerns/Blockers: Cook bị block đến khi phase files ghi rõ first-generate empty, stale-overwrite CAS, force write token.
