# Scope Auditor — plan 260815-0911 admin generate/review AI surfaces

**Role:** Assumption Destroyer (load-bearing AND breakable)  
**Scope:** instantiation / Map lifetime / shared-state / duplicate state  
**Worktree:** `Ieltswritingaigrader-196-admin-generate-review-ai-surfaces`  
**Date:** 2026-08-17

Không lint/build/test. Mọi claim grep/read trên worktree này.

## Finding 1: Pre-publish generate UI biến mất sau absorb #218
- **Severity:** Critical
- **Location:** Phase 5, section "Placement"; Phase 3, "Generate UI — chuyển sang Phase 4–5"
- **Flaw:** Goal 1 + owner request = generate 3 surface cho draft TRƯỚC publish. Phase 3 drop dialog/"Tạo tất cả". Phase 5 chỉ hiện nút guide/collocations khi `validity === 'stale'`. Draft chưa từng generate → GET 260817 404 → `resolveAdminSurfaceData` map null → empty. Empty ≠ stale. Copy hiện tại còn nói "Plan này không có nút Tạo" và "generate lại ở plan 196" — plan 196 chính là plan này, rồi tự cấm nút ở empty.
- **Failure scenario:** Admin mở `/admin/questions/$id` draft mới. Tab hướng dẫn/collocations = EmptySurfaceAlert, 0 nút. Chỉ essay empty có nút "Tạo lại". Không generate được guide/collocations trước publish trừ khi gọi API tay. Issue #196 fail end-to-end dù phase 2 POST tồn tại.
- **Evidence:** `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-05-web-tab-ui-regenerate-buttons-tests.md:21`; `apps/web/src/app/components/admin-question-learning-surface-shared.tsx:42-46`; `apps/web/src/app/server-state-query-options.ts:226-238`; `apps/api/src/admin/admin-question-learning-content.service.ts:80-83`; `apps/web/src/app/components/admin-question-learning-guide-tab.tsx:61-63`
- **Suggested fix:** Nút generate trên empty (guide + collocations + essay). Copy "Tạo" cho lần đầu, "Tạo lại" cho stale/legacy. Phase 5 visibility matrix phải gồm empty cho cả 3 kind.

## Finding 2: `allowUnpublished` default false cắt essay draft nếu sót 1 filter
- **Severity:** High
- **Location:** Phase 1, "Danh sách TẤT CẢ filter sites"; Phase 2, "delegate service với `{ allowUnpublished: true }`"
- **Flaw:** Assumption "controller truyền true là đủ" sai. `generateOnDemand` có 3 cổng published-only độc lập: read đầu, deps `getOrGenerate*`, re-read sau deps. Default false = thiếu 1 site → draft "Question not found". Deps nếu không inherit option: `getOrGenerateGuide` trả `null` (không reject) → `allSettled` fulfilled → essay gen không guide hoặc throw sau khi đã spend.
- **Failure scenario:** Admin POST `generate-sample-essay` draft, phase 2 gọi `generateOnDemand(id, version)` không options (signature hiện tại 2 args). Line 140 `findOne({ status: 'published' })` miss → throw trước khi ghi cache. Hoặc options vào read 1 nhưng sót `:165` → spend guide+collocations rồi throw. Public path an toàn (default false) — chính feature draft chết.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-framework.service.ts:59`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:140`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:152-165`; `apps/api/src/writing-questions/writing-guide.service.ts:83-96`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-01-api-service-layer-allow-unpublished.md:17-23`
- **Suggested fix:** Options object bắt buộc thread qua `getOrGenerateSampleEssay` → `generateOnDemand` → enqueue/generateEntry → 2 findOne + 2 dep calls + write filter. Test draft: 3 cache field persisted. Cấm gọi `generateOnDemand(id, version)` từ admin POST.

## Finding 3: Test 260817 cấm import WQ module — re-provide fork xẻ inFlight
- **Severity:** High
- **Location:** Phase 2, "Module wiring (Finding 1)"
- **Flaw:** Assumption "import WritingQuestionsModule, không re-provide" đúng với Nest singleton *nếu* làm đúng. Test đã ship *khóa ngược*: `AdminModule must not import WritingQuestionsModule`. Precedent `IMAGE_PIPELINE_FACTORY` trong cùng file là re-provide có chủ đích. Phase 2 bảo sửa comment, không bảo sửa test. Cook giữ test xanh → add `CollocationService` vào `providers` AdminModule.
- **Failure scenario:** 2 instance `CollocationService`. Public/essay-framework dùng Map A (WQ module). Admin POST dùng Map B. Double-click generate + public lazy-gen cùng question = 2 AI call. Success criterion "một instance / 2 module" fail im lặng. `CollocationService` chưa export (`writing-questions.module.ts:22`) nên inject từ Admin không import+export sẽ buộc re-provide hoặc boot fail.
- **Evidence:** `apps/api/src/admin/admin-question-learning-content.service.test.ts:212-224`; `apps/api/src/admin/admin.module.ts:27-51`; `apps/api/src/writing-questions/writing-questions.module.ts:22`; `apps/api/src/writing-questions/collocation.service.ts:46`
- **Suggested fix:** Phase 2 bắt buộc: (1) export `CollocationService`, (2) import module, (3) **đảo** test 260817 thành "must import + must not provide", (4) DI test cùng instance (spy Map). Không đụng `AdminQuestionLearningContentService` constructor (vẫn 0-AI).

## Finding 4: "Thêm" inFlight Map trùng Map đã có
- **Severity:** High
- **Location:** Phase 1, Implementation step 3 vs Requirements
- **Flaw:** Requirements thừa nhận Map đã có (`:46,146-155`). Step 3: "thêm in-flight dedupe Map". Force path nếu tạo `forceInFlight` / `generateInFlight` thứ 2 → 2 Map, force và get-or-generate không thấy nhau. Identity-guard trên Map mới không bảo vệ Map cũ.
- **Failure scenario:** Public/lazy đang gen (Map cũ). Admin `?force=true` unset + gen trên Map mới. Hai write song song. Guide/collocations không CAS — last write wins. Force trả nội dung pre-force hoặc orphan overwrite force. Dedup test "2 call = 1 model" vẫn xanh nếu chỉ test 1 Map.
- **Evidence:** `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-01-api-service-layer-allow-unpublished.md:25-26`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-01-api-service-layer-allow-unpublished.md:56`; `apps/api/src/writing-questions/collocation.service.ts:46`; `apps/api/src/writing-questions/collocation.service.ts:146-155`; `apps/api/src/writing-questions/writing-guide.service.ts:67`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:40`
- **Suggested fix:** Xóa chữ "thêm Map". Spec: reuse `this.inFlight`, force replace entry + identity-guard `delete` iff `get(key)===promise`. Cấm field Map thứ 2. Test force-vs-in-flight dùng cùng Map.

## Finding 5: GET 260817 404 ≠ stale — no-force UI gãy khi parse fail
- **Severity:** High
- **Location:** Phase 5, "Placement"; Phase 4, "Version-change là natural cache-miss"
- **Flaw:** Assumption "version bump → GET empty/stale → no-force đủ" chỉ đúng essay (key `sampleEssayFrameworks[IELTS_WRITING_FRAMEWORK_VERSION]` vắng → `toAdminEssaySurface` null → 404 → empty → nút). Guide/collocations: version lệch + parse OK = 200 stale (nút có). Version lệch + parse fail HOẶC absent = 404 empty (nút KHÔNG). 404 gộp absent + unparseable (`resolveAdminSurfaceData`). `isFreshGuide` / collocation version gate *sẽ* regen nếu gọi POST — UI không gọi.
- **Failure scenario:** Bump `GUIDE_SCHEMA_VERSION` hoặc lock parse chặt hơn. Cache cũ unparseable. Admin thấy empty + copy "dùng prewarm". Không nút. Public published vẫn lazy-regen (paid). Admin QC trước publish không làm được. Essay framework bump: assumption giữ — empty có nút, `generateOnDemand(newVersion)` miss tự nhiên, no-force đủ.
- **Evidence:** `apps/api/src/admin/admin-question-learning-content.service.ts:80-92`; `apps/api/src/admin/admin-question-learning-content.service.ts:398-419`; `apps/web/src/app/server-state-query-options.ts:226-238`; `apps/api/src/writing-questions/writing-guide.service.ts:242-247`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-05-web-tab-ui-regenerate-buttons-tests.md:21-23`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-04-web-data-layer-regenerate-api-client-mutations.md:26`
- **Suggested fix:** Visibility: empty ∪ stale ∪ (essay legacy). Tách 404 absent vs unparseable nếu cần copy khác — cả hai vẫn hiện nút generate. Giữ no-force cho version-miss; đừng giả stale-only cover mọi bump.

## Finding 6: Collocation serve-stale nuốt no-force và force
- **Severity:** High
- **Location:** Phase 4, "KHÔNG cần force"; Phase 1, force unset→generate
- **Flaw:** `generateAndPersistSuggestionsUncached` catch → trả groups từ object `question` in-memory, HTTP 200. No-force regenerate (stale version) khi AI fail = 200 + cache cũ. Force `$unset` Mongo rồi gen fail = vẫn 200 từ memory, Mongo trống. GET sau đó 404. Plan coi POST 200 = `validity: current`.
- **Failure scenario:** Admin bấm "Tạo lại" collocations (no-force). OpenAI lỗi. Client toast success (hoặc nhận 200), invalidate, GET stale/404, nút còn. Click lại, burn thêm. Force QC cùng path: unset thành công, response là pre-force body, audit tưởng regen xong.
- **Evidence:** `apps/api/src/writing-questions/collocation.service.ts:165-191`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-04-web-data-layer-regenerate-api-client-mutations.md:20-26`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-02-api-admin-generate-review-endpoints.md:19`
- **Suggested fix:** Admin/force path: tắt serve-stale, propagate error. Serve-stale chỉ public GET. Test: force unset + AI throw → 5xx, GET 404, không 200 old groups.

## Finding 7: Phase 1 thread `getOrGenerateSampleEssay` vs Phase 2 cấm legacy 200
- **Severity:** High
- **Location:** Phase 1 step 4; Phase 2 Requirements "Essay: KHÔNG trả legacy"
- **Flaw:** Public wrapper catch gen fail → trả `sampleEssay` legacy (T2) hoặc old framework (T1). Phase 2 cấm 200 legacy. Phase 1 bảo thread option qua wrapper đó. Admin POST nếu gọi wrapper = force/gen fail vẫn 200 legacy. FE invalidate → GET `validity: 'legacy'` → nút còn, tưởng generate xong.
- **Failure scenario:** Draft/published chỉ có legacy. Admin regenerate essay. AI fail. POST 200 legacy. Phase 5 nghĩ success, toast xong. Entry framework vẫn trống. Public lần sau lại `generateOnDemand` (paid).
- **Evidence:** `apps/api/src/writing-questions/sample-essay.service.ts:40-59`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-02-api-admin-generate-review-endpoints.md:19`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-01-api-service-layer-allow-unpublished.md:17`; `apps/api/src/admin/admin-question-learning-content.service.ts:115-122`
- **Suggested fix:** Admin POST gọi `generateOnDemand` trực tiếp (không wrapper fallback). Hoặc flag `legacyFallback: false` trên wrapper. Test essay gen fail → 5xx, không body legacy.

## Finding 8: inFlight + @Throttle là process-local; CLI là instance thứ 2 sẵn có
- **Severity:** Medium
- **Location:** Phase 1 dedupe; Phase 2 throttle "fleet-wide"
- **Flaw:** 3 `inFlight` là field instance `@Injectable()` singleton — 1 process. `ThrottlerModule.forRoot` memory, `@Throttle` chưa dùng ở API. CLI `CommandFactory.run(CommandsModule)` import `WritingQuestionsModule` → process khác, Map khác. Phase 2 gọi throttle "bound fleet-wide force loop" — in-memory không fleet-wide. Prod API 1 replica (`deployment-guide.md`) nên HTTP↔HTTP OK; HTTP↔CLI không.
- **Failure scenario:** Admin generate published (phase 5 không cấm) + `prewarm` CLI cùng lúc. 2 AI call, 2 write. Dedup test intra-process xanh. `@Throttle 2/60s` trên 3 POST: 1 IP office share 2 slot/phút cho cả 3 surface; replica sau này nhân trần. Finding 13 plan tự nhận global 60/min không đủ — "fix" cùng class lỗ.
- **Evidence:** `apps/api/src/writing-questions/writing-guide.service.ts:67`; `apps/api/src/cli.ts:1-6`; `apps/api/src/commands/commands.module.ts:20-25`; `apps/api/src/app.module.ts:41-46`; `docs/deployment-guide.md:7`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-02-api-admin-generate-review-endpoints.md:27`
- **Suggested fix:** Viết rõ dedupe/throttle = 1 process. Cấm claim fleet-wide. Smoke: không chạy prewarm song song admin generate. Throttle per-user (`req.userId`) không per-IP nếu giữ 2/60s.

## Finding 9: Phase 2 vẫn tin phase 3 sequence "Tạo tất cả" — đã xóa
- **Severity:** Medium
- **Location:** Phase 2 Risk; plan.md Key Design "Tạo tất cả"
- **Flaw:** Phase 2 risk: "deps phải warm trước — phase 3 đảm bảo thứ tự". Phase 3 rewrite: không generate, không "Tạo tất cả". Phase 5 nút rời, admin có thể bấm essay trước. `generateOnDemand` tự gọi deps (`:152-154`) ~90s. Proxy timeout claim "mỗi request 1 surface" vỡ khi essay lạnh.
- **Failure scenario:** Draft, admin bấm essay empty trước (Finding 1: đây là nút duy nhất). Deps lạnh + essay = 1 request 90-120s → 504. Client onError invalidate. Server có thể land sau. Essay tab refetch lệch. Plan.md success "throttle 6 route mới" cũng stale (phase 2 = 3 POST, GET đã ship).
- **Evidence:** `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-02-api-admin-generate-review-endpoints.md:55`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-03-web-admin-generate-buttons-review-dialog.md:22-28`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/plan.md:58`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/plan.md:84`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:145-155`
- **Suggested fix:** Phase 2/5: essay POST 409/400 nếu guide cache miss (admin phải gen guide trước), hoặc FE disable essay nút khi guide empty. Xóa "phase 3 đảm bảo thứ tự" + "6 route".

## Finding 10: Phase 2 cửa hậu đập GET 260817 đã ship
- **Severity:** Medium
- **Location:** Phase 2 Implementation step 3
- **Flaw:** GET 3 surface đã ship, 200+`validity`, 404 chỉ absent/unparseable. Phase 2: "Nếu GET 260817 chưa merge: … tạm 404 not implemented — cấm implement GET 404-on-stale". Nhánh chết. Cook đọc step 3 + "cấm thêm GET" lẫn "tạm 404" có thể đụng handler sống.
- **Failure scenario:** Implementer "align" GET essay version-miss thành 404-on-stale hoặc stub 404. Edit page editors gãy. Phase 5 empty/stale matrix dựa GET hiện tại sụp. Assumption "GET 260817 already shipped, reuse" bị chính phase 2 đâm.
- **Evidence:** `apps/api/src/admin/admin-writing-questions.controller.ts:132-148`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-02-api-admin-generate-review-endpoints.md:15`; `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-02-api-admin-generate-review-endpoints.md:40`; `apps/api/src/admin/admin-question-learning-content.service.ts:377-381`
- **Suggested fix:** Xóa nhánh "chưa merge / tạm 404". Phase 2 = 3 POST + module wiring. Cấm sửa 3 GET.

## Assumption verdicts (focus list)

| Assumption | Verdict |
|---|---|
| inFlight process-global đủ multi-instance | **Gãy** ngoài 1 process. Prod 1 replica nên HTTP OK; CLI = instance 2 (F8). |
| allowUnpublished default false an toàn | **Đúng** cho public. **Gãy** feature draft nếu sót thread (F2). |
| GET 260817 đã ship, reuse | **Đúng** (`controller.ts:135-148`). Phase 2 step 3 vẫn có cửa đập (F10). |
| regenerate no-force đủ sau version bump | **Đúng essay** (key mới miss). **Gãy guide/collocations** khi parse fail = 404 empty, không nút (F5). Serve-stale gãy no-force collocations (F6). |
| essay empty ≡ 404 | **Đúng** (`resolveAdminSurfaceData` 404→null). Empty guide/collocations không có nút (F1). |
| AdminModule import không re-provide | **Đúng Nest**. **Gãy** vì test 260817 cấm import + precedent re-provide (F3). |
| list flags tồn tại sau phase 1 | **Chưa có** (`toResponse:561-578`, schema `:30-45`). List spread `toResponse` — flags vào schema+toResponse thì list+detail cùng có. Phase 3 deps `[2]` thôi; ổn nếu 1→2 tuần tự. `hasSampleEssay` legacy = badge ✓ nhưng public vẫn `generateOnDemand` trước fallback (`sample-essay.service.ts:36-59`) — publish warning phase 3 im lặng, user đầu vẫn trả tiền. |

## Plan tasks

Phase 1–6 đều `todo`/`pending`. Không task nào complete. Không mutate plan.

## Unresolved

- User đã accept Finding 11 (legacy badge ✓). Không đảo. Chỉ ghi: warning publish dựa flag đó sẽ không bắt spend public thật.
- Có scale replica trong đời plan này không? Docs nói đừng. F8 hạ Medium vì vậy.

Status: DONE
Summary: 10 findings. 1 Critical (UI generate lần đầu biến mất), 6 High (allowUnpublished thread, re-provide/test lock, duplicate Map, 404 vs stale, serve-stale, legacy 200). Assumption no-force-after-bump chỉ sống cho essay key mới.
Concerns/Blockers: Cook phase 5 như viết = #196 không deliver generate guide/collocations cho draft. Sửa visibility empty trước khi implement.
