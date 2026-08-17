# Scout Report

Task: linked 3-tab regenerate (guide + collocations + sample essay) khi admin bấm "Tạo lại theo framework hiện tại" trên `/admin/questions/$questionId`.

## Current behavior (gap)

Hôm nay **3 POST độc lập**, 1 nút / tab. Không có orchestrator "Tạo tất cả".

- Guide regen → essay stale (source hash đổi). Toast: "Kiểm tra tab Bài mẫu".
- Collocations regen → essay stale. Task 1 collocation prompt đọc `visualType` từ guide (`buildTask1TypeGuidance`) — regen guide mà không regen collocations = collocations lệch visual family.
- Essay regen **409** nếu guide/collocations chưa `validity === 'current'` (`assertEssayDependenciesCurrent`). Tab essay **disable** nút khi `!depsReady`.
- Client **không gửi `force`**. Comment: "UI never sends `force`". POST không force = cache hit nếu stamp/version đã current → không "tạo lại" thật.
- `generateOnDemand` nội bộ gọi `getOrGenerateGuide` + `getOrGenerateSuggestions` **không forward `force`**. Controller chặn deps trước khi vào đây. Không dùng như mega-request admin.
- Plan `260815-0911` từng để "Tạo tất cả tuần tự" **out-of-scope**. Feature này đảo quyết định đó.
- Copy nút hiện tại: `"Tạo theo framework hiện tại"` (không phải "Tạo lại"). Confirm guide/collocations còn cảnh báo cascade essay stale.

Thứ tự đúng nếu link 3 tab: **guide → collocations → essay**. Guide trước vì Task 1 collocations phụ thuộc visualType. Essay cuối vì hash neo cả hai.

Throttle: mỗi POST `@Throttle({ default: { limit: 2, ttl: 60000 } })`. Chain 3 POST trên 3 route khác nhau thường OK; 1 route mới cần limit/timeout riêng (essay lạnh ~15–60s+, 3 surface tuần tự có thể 45–180s).

## Relevant Files

### Web — UI + data

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/admin/questions.$questionId.tsx` — route mount `AdminQuestionEditPage`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-edit-page.tsx` — page; không own regenerate (chỉ metadata form).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-learning-surfaces.tsx` — **primary wire**: 3 `onRegenerate` tách + `generateBusy` OR 3 mutation. Đổi thành 1 chain / 1 mutation chung ở đây.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-learning-guide-tab.tsx` — nút via `shouldShowRegenerateButton` + `RegenerateSurfaceButton`; nhận `onRegenerate`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-learning-collocations-tab.tsx` — same.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-learning-sample-essay-tab.tsx` — extra `depsReady` gate; empty copy yêu cầu G/C current trước.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-regenerate-surface-button.tsx` — confirm + copy "Tạo theo…"; cascade text giả định regen 1 surface.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-surface-flags.ts` — visibility matrix per-kind (empty/stale/legacy).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-learning-surface-shared.tsx` — empty/stale copy; `useSurfaceDraft` reset theo `generatedAt`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/hooks/use-admin-question-mutations.ts` — 3 mutate độc lập; `invalidateAllSurfaces` đã invalidate prefix `question-surface` (đủ cho chain).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/api-client.ts` — 3 POST, no query `force`, no combined client.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/server-state-query-options.ts` — keys `["admin","question-surface",id,kind]`; 404 → null.

### API

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin-writing-questions.controller.ts` — 3 POST generate + archived 409 + essay deps 409 + `force` query (admin UI chưa dùng).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin.module.ts` — inject generator singletons từ `WritingQuestionsModule` (không re-provide).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin-question-learning-content.service.ts` — GET/PATCH only, **zero AI**. Generate không sống ở đây.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/writing-guide.service.ts` — `getOrGenerateGuide({ force, allowUnpublished, operatorUserId })`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/collocation.service.ts` — `getOrGenerateSuggestions`; Task 1 prompt neo `visualType` guide.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/sample-essay-framework.service.ts` — `generateOnDemand`; deps lazy không force; essay force `$unset` entry.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/writing-surface-generation-options.ts` — option bag shared 3 generator.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/learning-content-prewarm.service.ts` — CLI sweep 3 kind tuần tự; **không** phải admin HTTP path; tham khảo order/abort, đừng reuse production.

### Contracts

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/admin-question-learning-content-contracts.ts` — PATCH + GET surface + `cascade`. **Không** có generate-all request/response. POST generate reuse GET surface schema.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/index.ts` — re-export.

### Context (không sửa trừ khi đổi product copy/docs)

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-05-web-tab-ui-regenerate-buttons-tests.md` — spec nút per-surface; "không mega-request"; essay disable khi deps chưa current.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/reports/reviewer-2026-08-17-admin-generate-review-ai-surfaces-contract.md` — Finding: essay generate side-effect persist deps + invalidate sai (đã vá một phần bằng `invalidateAllSurfaces` + deps 409).

## Key call sites

- `AdminQuestionLearningSurfaces` wire 3 mutate — `apps/web/src/app/components/admin-question-learning-surfaces.tsx:24-73`
- `RegenerateSurfaceButton` copy/confirm — `apps/web/src/app/components/admin-question-regenerate-surface-button.tsx:28-70`
- `shouldShowRegenerateButton` — `apps/web/src/app/components/admin-question-surface-flags.ts:30-37`
- Essay `depsReady` + disable — `apps/web/src/app/components/admin-question-learning-sample-essay-tab.tsx:62-113`
- `regenerateWritingGuideMutation` / Collocations / SampleEssay — `apps/web/src/app/hooks/use-admin-question-mutations.ts:212-246`
- `invalidateAllSurfaces` — `apps/web/src/app/hooks/use-admin-question-mutations.ts:95-100`
- `regenerateAdminQuestionWritingGuide` — `apps/web/src/app/api-client.ts:812-852`
- `generateWritingGuide` / `generateCollocations` / `generateSampleEssay` — `apps/api/src/admin/admin-writing-questions.controller.ts:312-392`
- `assertGeneratable` / `assertEssayDependenciesCurrent` — `apps/api/src/admin/admin-writing-questions.controller.ts:394-414`
- `SURFACE_GENERATE_THROTTLE` / `ESSAY_DEPS_MESSAGE` — `apps/api/src/admin/admin-writing-questions.controller.ts:61-63`
- `WritingGuideService.getOrGenerateGuide` force skip cache — `apps/api/src/writing-questions/writing-guide.service.ts:108-118`
- `CollocationService.getOrGenerateSuggestions` force — `apps/api/src/writing-questions/collocation.service.ts:85-96`
- `buildTask1TypeGuidance` (guide → collocations) — `apps/api/src/writing-questions/collocation.service.ts:310-328`
- `SampleEssayFrameworkService.generateOnDemand` + deps `Promise.allSettled` (no force on deps) — `apps/api/src/writing-questions/sample-essay-framework.service.ts:63-71,180-196`
- Route page — `apps/web/src/routes/admin/questions.$questionId.tsx:4-10`

## Implementation fork (scout, không chọn)

1. **Web-only chain** (ít file API): 1 mutation `regenerateAllLearningContent(id)` gọi tuần tự 3 client fn. Cần `?force=true` nếu muốn "tạo lại" khi đã current. Essay tab có thể bỏ `depsReady` disable nếu chain luôn gen G/C trước. Timeout proxy 3×.
2. **API combined POST** (vd. `POST :id/generate-learning-content`): server tuần tự force 3 generator; 1 throttle; 1 toast. Cần contract mới + guard wiring + generate test. Tránh 3 hop + essay 409 mid-chain.
3. **Không** chỉ gọi essay `generateOnDemand` rồi kỳ vọng force 3 tab — deps path **bỏ `force`**.

Khuyến nghị mặc định nếu user muốn 1 click sync 3 tab: option 2 hoặc option 1 + `force=true` trên cả 3. Option 1 không force = no-op trên surface đã current.

## Test files that must be updated

### Phải sửa / thêm

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-surface-flags.test.ts` — visibility; nếu linked thì essay empty có thể hiện nút dù deps chưa current.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/test/admin-question-learning-surfaces-tabs.test.tsx` — tabs mount; thêm/đổi nếu 1 nút dùng chung hoặc copy confirm đổi.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin-writing-questions.generate.test.ts` — archived 409 + essay deps 409. Chain/combined phải update deps test (còn 409 nếu gọi essay lẻ; combined thì không).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin-writing-questions.controller.guard-wiring.test.ts` — thêm handler nếu có POST mới.

### Thiếu hôm nay — nên tạo khi implement

- `apps/web/src/app/components/admin-question-regenerate-surface-button.test.tsx` — phase-05 liệt kê, **file không tồn tại**. Confirm + copy + pending.
- Hook/client test cho sequential 3 call / 1 combined + invalidate prefix + error mid-chain.
- API test force=true trên 3 generator (guide/collocation tests hiện gần như không cover `options.force` admin path).

### Có thể giữ nguyên nếu không đổi GET/PATCH/parse

- `apps/web/src/app/components/admin-question-learning-content.test.ts` — lock shape, 404→null, banner; không cover regenerate.
- `apps/api/src/admin/admin-question-learning-content.service.test.ts` — GET/PATCH only.
- `apps/api/src/writing-questions/writing-guide.service.test.ts`
- `apps/api/src/writing-questions/collocation.service.test.ts`
- `apps/api/src/writing-questions/sample-essay-framework.service.test.ts` — regen khi guide đổi; không admin linked.
- `apps/api/src/writing-questions/learning-content-prewarm.service.test.ts` — CLI.

## Unresolved Questions

1. 1 click trên **bất kỳ** tab (kể cả current) luôn force 3 surface, hay chỉ surface empty/stale + cascade essay?
2. Web chain 3 POST + `force=true` hay 1 POST combined? Ảnh hưởng throttle, timeout, rollback khi step 2/3 fail.
3. Fail giữa chừng: giữ guide mới + essay stale, hay báo partial + bắt retry từ surface fail?
4. Essay tab còn disable khi deps chưa current không? Linked thì nên enable (chain tự gen deps).
5. Copy nút: giữ "Tạo theo…" (first gen) vs "Tạo lại theo framework hiện tại" (user wording)? Confirm còn nói essay stale không nếu chain luôn gen essay?
6. Plan cũ "không mega-request / Tạo tất cả out-of-scope" — user lần này override; confirm trước khi đảo.

Status: DONE
Summary: 3 generate độc lập đã ship; linked regenerate chưa có. Touch chính: `admin-question-learning-surfaces.tsx` + mutations/api-client + confirm button; API chỉ cần nếu muốn 1 POST + force tuần tự. Essay 409 deps + no-force cache hit là 2 blocker hành vi "tạo lại cả 3".
Concerns/Blockers: Quyết định force + orchestration (web chain vs combined POST) chưa khóa. Throttle 2/60s và wall-clock 3 AI calls.
