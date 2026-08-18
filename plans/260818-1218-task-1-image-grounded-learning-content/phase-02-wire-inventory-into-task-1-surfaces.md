---
phase: 2
title: "Wire inventory into Task 1 surfaces"
status: completed
priority: P1
effort: "5h"
dependencies: [1]
---

# Phase 2: Wire inventory into Task 1 surfaces

## Overview

3 surface T1: miss nếu không inventory; generate đọc inventory TEXT; drop `image_url` T1; đảo lenient guide. Essay hash thêm inventory digest (T1 only). T2 builders + T2 hash không đổi.

**Overlap:** `writing-guide.service.ts` + `writing-guide-prompt-builder.ts` cũng là file của stub `260818-1204-fix-writing-guide-english-leak`. Không cook 2 plan song song trên các file đó.

## Requirements

- Functional: T1 `getOrGenerateGuide` / `getOrGenerateSuggestions` / essay `generateOnDemand` gọi `Task1VisualInventoryService.getOrGenerate` **trước** Flash khi cache miss. Public GET miss đầu = 1 vision + Flash surface (lock 8).
- Functional: T1 freshness **không** presence-only. Guide/colloc hit chỉ khi version+parse **và** persisted surface stamp `visualContentHash` === `visualInventory.imageContentHash` **và** `isCurrentTask1VisualInventory(doc)`. Missing inventory **hoặc** stamp lệch = miss. Persist guide/colloc phải `$set` stamp (cùng object `writingGuide.visualContentHash` / `collocationSuggestions.visualContentHash`). T2 freshness giữ nguyên (version+parse / hash) — **không** thêm field.
- Functional: GET hit **không** fetch bytes. Chỉ so persisted `visualInventory.imageUrl` vs `question.imageUrl` + version + hash non-empty (`isCurrentTask1VisualInventory`). Re-fetch nằm trong inventory service trên generate/force.
- Functional: inject `serializeUntrustedWritingData('visual-inventory', serializeVisualInventoryForPrompt(inv))` vào T1 guide user text, colloc `buildPrompt`, essay user text. Prompt T1: chỉ dùng label trong inventory; cấm bịa feature. Mọi label inventory trong hint **bắt buộc ngoặc kép**; phần còn lại VI có dấu — giữ `validateGeneratedWritingGuide` / `not_vietnamese` (#227). Cấm nới `checkGuideTeacherLanguage`. Cập nhật `writing-guide-task1-system-prompt.ts`: classify từ question + visual-inventory, **không** “attached image”.
- Functional: **drop** `image_url` T1 sau khi có inventory. `buildWritingGuideMessages` T1 không còn parts `image_url` (`writing-guide-prompt-builder.ts:44-48`). `buildSampleEssayMessages` T1 không attach image (`sample-essay-prompt-builder.ts:61-63`). Official flatten trở thành no-op trên T1 (đã string). Custom host cũng không gửi pixels learning — đúng lock 2–3.
- Functional: T1 generate **FAIL-CLOSED**. Xóa `validateGuideImage` lenient (`writing-guide.service.ts:306-309,386-394`). Invalid/missing bytes → inventory throw → guide throw. **Đảo Aug 15 lenient.** Essay giữ throw `'Missing or invalid Task 1 visual'` nếu inventory vắng sau deps (`sample-essay-framework.service.ts:215-216`).
- Functional: colloc vẫn string-only (`collocation.service.ts:291-304`). Thêm `visualInventory` (+ `imageUrl` nếu cần đọc URL so khớp) vào `WritingQuestionDoc` colloc (`:31-47` hiện **không** có `imageUrl`). Nhét nouns; không multimodal. T1 + (inventory miss **hoặc** stamp lệch **hoặc** inventory/Flash throw): `suppressStale=true` — **cấm** serve-stale warehouse. Gọi `inventory.getOrGenerate` **trước** `try` AI.
- Functional: `createSampleSourceHash` tại `apps/api/src/ielts-writing-framework/sample-source-identity.ts:32-42` thêm `visualInventoryDigest` **chỉ khi `input.task === 'task1'`**. T2 JSON **omit** key (không ghi `'absent'` — `digestCachedSurface` luôn trả `'absent'` nếu gọi). Test T2: so hash fixture **không** field inventory với hash sau khi thêm optional field unused — phải equal hash **production hiện tại** của cùng fixture. T1 cũ (hash không field) ≠ T1 mới → miss. Pass `visualInventory` từ doc: thêm field optional trên `SampleSourceIdentityInput`, `WritingQuestionSampleDoc` (`sample-essay-types.ts:10-36`), `AdminLearningContentQuestion` (`admin-question-learning-content.service.ts:46-57`).
- Functional: T1 public essay **không** fallback độc. `sample-essay.service.ts:43-46` — nếu `task==='task1'` và gen fail: throw, **không** `firstCleanTask1Fallback`. T2 fallback giữ. Essay `generateOnDemand` T1: C reject **hoặc** C không stamp khớp inventory → **throw**, không `allSettled` rồi neo warehouse. Flip `sample-essay.service.test.ts` (các case 200 legacy khi T1 gen fail → phải throw).
- Functional: admin GET guide/colloc T1 `validity === 'current'` chỉ khi version match **và** `isCurrentTask1VisualInventory` **và** surface stamp hash khớp (`admin-question-learning-content.service.ts:92,107`). PATCH `$set` **giữ** `visualContentHash` (không replace object mất stamp); return validity = cùng helper, **cấm** literal `'current'`. `hasWritingGuide` / `computeSurfaceFlags` trong `admin-writing-questions.service.ts:587-608` cùng AND — T1 version-current không inventory/stamp → `hasWritingGuide=false`. Badge xanh trên guide độc = cấm.
- Functional: không bump `GUIDE_SCHEMA_VERSION` (`writing-question-contracts.ts:62`), `COLLOCATION_PROMPT_VERSION` (`collocation.service.ts:29`), `IELTS_WRITING_FRAMEWORK_VERSION` (`ielts-writing-framework.ts:3`).
- Functional: không endpoint/UI mới. Admin generate (`admin-writing-questions.controller.ts:312-392`) inherit qua `getOrGenerate*`.
- Tests: flip describe `'WritingGuideService Task 1 image input (lenient)'` (`writing-guide.service.test.ts:577+`) → fail-closed. Official flatten host: `:621-643` (0 `image_url`, có `<untrusted-visual-inventory>`). **Không đụng** describe English-cache `#227` (`:518-575`) — serve English current-stamp vẫn hit; English generate 2 lần 0 persist. Thêm test: inventory `ancient temple`/`stadium` quoted → language check pass. Flip prompt-builder + `sample-essay-framework.service.test.ts` image_url → inventory envelope. Flip `sample-essay.service.test.ts` T1 gen-fail 200 → throw. `sample-source-identity.test.ts`: T1 digest đổi khi inventory đổi; T2 hash **equal** khi thêm/bỏ `visualInventory`. T2 guide/colloc tests không đổi hành vi.
- Non-functional: public response schema không đổi. `visualInventory` không vào `mapDocToResponse` (`writing-questions.service.ts:83-93` — projection `:49-58,:76` đã omit; **đừng** thêm). Admin `toResponse` (`admin-writing-questions.service.ts:567-585`) đã omit.

## Architecture

```text
T1 public GET / admin generate / prewarm.getOrGenerate*
  read doc
  if !force && surfaceFresh && inventoryCurrent && surface.visualContentHash === inventory.imageContentHash
    → serve (0 fetch, 0 AI)
  else
    inventory = Task1VisualInventoryService.getOrGenerate  // re-fetch + maybe luna
    Flash surface(serializeUntrustedWritingData('visual-inventory', text))
    persist surface (version stamps CŨ)

T2: không gọi inventory. isFresh / colloc version / essay hash như cũ.
```

Data in: persisted inventory JSON. Transform: untrusted envelope → Flash. Data out: guide sections / colloc groups / essay sections (shape cũ).

`writing-guide.service.ts` 395 dòng, colloc 416, essay framework 384. Hook mỏng: inject service + 1 freshness predicate + xóa `validateGuideImage`. Logic inventory ở file P1. Không nhét vision vào 3 service.

## Related Code Files

- Modify: `writing-guide.service.ts` — inject inventory; `isFreshGuide` (`:246-251`) AND T1 inventory; xóa lenient image; generate gọi inventory rồi `buildWritingGuideMessages` không imageUrl.
- Modify: `writing-guide-prompt-builder.ts` — T1 nhận `visualInventoryText?`; append untrusted; **bỏ** `image_url` parts. T2 không đổi (`:32-34` system T2).
- Modify: `writing-guide-task1-system-prompt.ts:35` — "classify from question + visual-inventory untrusted data"; cấm feature ngoài inventory.
- Modify: `collocation.service.ts` — inject; freshness T1 + inventory (`:85-97`, `prewarmQuestion:124-127`); `buildPrompt` T1 thêm inventory (`:291-304`); `WritingQuestionDoc` thêm `imageUrl?` + `visualInventory?`.
- Modify: `sample-essay-framework.service.ts` — inject; sau deps (`:197-213`) require current inventory T1; drop `image_url` (có thể xóa `validateTask1Image` HTTPS-only nếu inventory đã fail-closed bytes — giữ throw message cũ nếu inventory missing).
- Modify: `sample-essay-prompt-builder.ts` — T1 inventory text; không `image_url`.
- Modify: `apps/api/src/ielts-writing-framework/sample-source-identity.ts` + `.test.ts`
- Modify: `apps/api/src/writing-questions/sample-essay.service.ts` — T1 bỏ fallback độc
- Modify: `apps/api/src/admin/admin-question-learning-content.service.ts` — T1 GET validity AND; PATCH preserve `visualContentHash`; type field `visualContentHash?`
- Modify: `apps/api/src/admin/admin-writing-questions.service.ts` — `computeSurfaceFlags` / `hasWritingGuide` / `hasCollocations` T1 AND inventory+stamp
- Modify: `sample-essay-types.ts`
- Modify tests listed in Requirements + factories 3 service (thêm inventory stub) + `sample-essay.service.test.ts` + admin PATCH/list flag tests.
- Do not: `learning-content-completion-params.ts` (official flatten giữ — T2/custom vẫn cần), version constants, public contracts, web UI, GradingModule, `learning-content-prewarm.service.ts` (P3), `docs/`, `#227` English-cache tests.

File ownership P2: các file Modify trên **kể cả** `collocation.service.ts` `prewarmQuestion` gate và `admin-writing-questions.service.ts` flags. P3 không sửa các file này. Không đụng `task1-visual-inventory.service.ts` trừ inject.

## Implementation Steps

1. Mở rộng `isFreshGuide` / colloc cache predicate: T1 = version+parse AND inventory current AND `surface.visualContentHash === inventory.imageContentHash`. T2 không stamp.
2. `generateAndPersistGuideUncached`: T1 `const inv = await inventory.getOrGenerate(question, options)` trước Flash. Stamp persist = `inv.imageContentHash` — **cấm** đọc `question.visualInventory` sau generate (snapshot stale). Pass serialized inventory vào builder. `imageUrl` không đưa vào T1 messages. Xóa `validateGuideImage`. Giữ `validateGeneratedWritingGuide`.
3. Colloc: inventory **trước** `try`. T1 stamp-miss / inventory fail → `suppressStale`. `buildPrompt` T1 append visual-inventory envelope + "chỉ nouns trong inventory, quote labels".
4. Essay: deps G+C (G đã tạo inventory). Re-read. T1 không inventory → throw `'Missing or invalid Task 1 visual'`. T1 C reject hoặc C không stamp → throw, không neo stale. Messages: inventory, 0 image part. `createSampleSourceHash(question)` tự gồm `visualInventory` sau khi thêm field.
5. Hash: 

```ts
const payload: Record<string, unknown> = { task, type, prompt, imageUrl, writingGuideDigest, collocationDigest }
if (input.task === 'task1') payload.visualInventoryDigest = digestCachedSurface(input.visualInventory)
// T2: do not call digestCachedSurface(inventory) — omit key entirely
```

6. Flip tests lenient → fail-closed. T2 hash test: `createSampleSourceHash(t2Base) === createSampleSourceHash({...t2Base, visualInventory: {features:[]}})`.
7. Guide/essay official-host tests: assert không `image_url`, user string chứa `<untrusted-visual-inventory>` (sau serialize). Custom host T1 cũng không `image_url`.

## Success Criteria

- [ ] T1 không inventory → miss → vision (nếu bytes OK) + Flash
- [ ] T1 ảnh invalid → throw; test lenient cũ đỏ nếu còn fallback
- [ ] T1 messages không `image_url`; có `<untrusted-visual-inventory>`
- [ ] T2 hash ổn định; 3 version constants không đổi
- [ ] Colloc không có image parts
- [ ] Public/admin DTO không thêm field
- [ ] Tests trên xanh; T2 guide/colloc/essay tests cũ xanh

## Risk Assessment

| Risk | L×I | Mitigation | Rollback |
|---|---|---|---|
| Hash T2 đổi silent | L×H | Unit test equality; field chỉ T1 | Revert `sample-source-identity.ts` |
| Merge conflict với 1204 | M×H | Không cook song song `writing-guide.service.ts` | Sequential rebase |
| Essay fallback T1 ungrounded (`sample-essay.service.ts:43-46`) | M×H | T1 gen fail **throw**; flip tests 200→throw. Không fallback | — |
| Guide file >200 dòng | — | Xóa `validateGuideImage`; không nhét schema vào service | — |
