---
phase: 3
title: "Prewarm inherit and live smoke"
status: completed
priority: P1
effort: "3h"
dependencies: [2]
---

# Phase 3: Prewarm inherit and live smoke

## Overview

Prewarm/admin inherit inventory (không CLI/UI mới). Sửa short-circuit prewarm đang bỏ qua `getOrGenerate*` — nếu không, T1 độc cache vẫn `cached`. Docs 1 đoạn. Smoke force đúng 3 câu sau deploy — không fleet `$unset`.

## Requirements

- Functional: `LearningContentPrewarmService` dry-run `inventory()` (`learning-content-prewarm.service.ts:201-224`) và apply guide short-circuit (`:156-165`) coi T1 **thiếu inventory hoặc stamp lệch** là `wouldGenerate` / không `cached`. Reuse helper freshness P2 cho **cả** guide **và** colloc (`writingGuide.visualContentHash` **và** `collocationSuggestions.visualContentHash` === inventory hash). Essay `isEntryCurrent` tự miss vì hash P2 — test T1 không inventory **hoặc** stamp lệch → `wouldGenerate`.
- Functional: apply vẫn G→C→E (`:156-181`). Inventory **không** thành kind thứ 4 / flag CLI mới. `prewarm --task task1` (`apps/api/src/commands/prewarm-learning-content.command.ts:101-106`) inherit vì G gọi `getOrGenerateGuide` → inventory.
- Functional: admin POST generate-* không đổi (`admin-writing-questions.controller.ts:312-392`). `force=true` trên surface không bắt buộc re-vision nếu hash+version current (P1). Muốn redo vision: `$unset visualInventory` rồi force.
- Functional: docs — **một** đoạn trong `docs/system-architecture.md` cạnh learning-content note (`:320`). Nội dung: T1 learning có internal `visualInventory` (luna / `OPENAI_MODEL_TASK1` + dataUrl); 3 surface vẫn Flash; không public field; official DeepSeek vẫn text-only; T1 generate fail-closed khi thiếu ảnh; không bump 3 version stamps. Không changelog dài. Không sửa `deployment-guide.md` trừ khi operator smoke cần 3 dòng force (optional, 1 bullet nếu sửa).
- Functional: sau API live — force **chỉ** 3 câu: live map `6a156b2648e1713b2ca370c6` + 1 published T1 chart + 1 published T1 process. **Không** fleet `$unset` / prewarm `--apply` toàn bộ T1.
- Acceptance smoke map: 0 `warehouse` / `kiln` / `visitor centre` / `car park` / `river` / `trench` (và VI: nhà kho, lò nung, trung tâm khách). Có label thật: house/temple/stadium/toilet/palace/sea (ancient house, ancient temple, …). Chart/process: inventory features khớp label ảnh; surface không bịa noun ngoài inventory.
- Tests: prewarm dry-run T1 + guide version current + **không** inventory → `wouldGenerate` writing-guide (và colloc). T2 version-current vẫn `cached`. Apply short-circuit không gọi `getOrGenerateGuide` khi T2 fresh; T1 thiếu inventory **có** gọi.
- Non-functional: `assertLocalOnlyRun` giữ (`:53-58`). Không job prod.

## Architecture

```text
prewarm dry-run
  T2: version+parse / essay hash như cũ
  T1: (version+parse) AND isCurrentTask1VisualInventory
      missing inventory → wouldGenerate

prewarm apply --task task1
  guide phase: nếu T1 !inventory → getOrGenerateGuide → inventory + Flash
  colloc / essay inherit

operator post-deploy (prod admin, 3 ids)
  POST generate-writing-guide?force=true
  POST generate-collocations?force=true
  POST generate-sample-essay?force=true
  GET 3 public surfaces — đọc nouns
```

Data in: published T1 docs. Transform: same P2 path. Data out: grounded caches trên 3 câu smoke; docs paragraph.

## Related Code Files

- Modify: `apps/api/src/writing-questions/learning-content-prewarm.service.ts` — `inventory()` + apply guide predicate. Import `isCurrentTask1VisualInventory`.
- Modify: `apps/api/src/writing-questions/learning-content-prewarm.service.test.ts` — T1 vs T2 cases (`makeDoc` thêm `visualInventory?` / `task:'task1'`).
- Verify only (P2 owned): `collocation.service.ts` `prewarmQuestion` đã AND stamp+inventory. P3 **không** sửa file này.
- Modify: `docs/system-architecture.md` (~`:320`)
- Optional: `docs/deployment-guide.md` 1 bullet force 3 ids — chỉ nếu file đã có learning-content operator notes (`:157-158` vùng Flash).
- Do not: new command, new admin route, public DTO, fleet script, bump versions, watermark pipeline, `writing-guide.service.ts` (P2 xong).

File ownership P3: prewarm service+test, docs. Không đụng prompt builders. Không đụng `collocation.service.ts`.

## Implementation Steps

1. Helper dùng chung trong prewarm:

```ts
function isFreshPrewarmGuide(doc): boolean {
  const versionOk = doc.writingGuide?.version === GUIDE_SCHEMA_VERSION
    && isCachedWritingGuideCurrent(doc.task, doc.writingGuide.sections)
  if (!versionOk) return false
  if (doc.task !== 'task1') return true
  return isCurrentTask1VisualInventory(doc)
    && doc.writingGuide?.visualContentHash === doc.visualInventory?.imageContentHash
}
```

Dùng ở `inventory()` và apply guide phase. Đừng duplicate lệch P2 `isFreshGuide`.

2. Colloc dry-run (`:216-220`): T1 = version **và** inventory current **và** `collocationSuggestions.visualContentHash === visualInventory.imageContentHash`. Test: inventory current + colloc version current + stamp thiếu → `wouldGenerate`.
3. Test dry-run + apply short-circuit.
4. Đoạn docs (EN hoặc VI, khớp file — file đang EN):

> Task 1 learning surfaces now depend on an internal `visualInventory` (vision via `OPENAI_MODEL_TASK1` + image bytes hashed by `resolveQuestionVisualContentIdentity`). Guide, collocations, and sample essay still generate on the learning Flash runtime from that text. The field is not on public or admin question DTOs. Official DeepSeek stays text-only. Task 1 generation fails closed if image bytes are missing or invalid (this reverses the previous lenient Task 1 guide). Cache invalidation is the inventory hash gate — do not bump `GUIDE_SCHEMA_VERSION` / `COLLOCATION_PROMPT_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION`.

5. Operator smoke (không commit secret; không chạy trong PR):

```text
# Dev/prod admin, sau deploy image mới
# 1) Map (bắt buộc). Recaption: $unset visualInventory trước 3 POST
#    (force surface không được reuse inventory độc — P1 reuse hash+version)
POST /admin/questions/6a156b2648e1713b2ca370c6/generate-writing-guide?force=true
POST /admin/questions/6a156b2648e1713b2ca370c6/generate-collocations?force=true
POST /admin/questions/6a156b2648e1713b2ca370c6/generate-sample-essay?force=true
GET  /writing-questions/6a156b2648e1713b2ca370c6/writing-guide
GET  /writing-questions/6a156b2648e1713b2ca370c6/collocations
GET  /writing-questions/6a156b2648e1713b2ca370c6/sample-essay
# reject (all 3 surfaces): warehouse, kiln, visitor centre, car park, river, trench
# inventory JSON: house, temple, stadium, toilet, palace, sea (verbatim labels)
# guide/colloc/essay: được VI; label thật nếu xuất hiện phải khớp inventory (quoted)

# 2) 1 published T1 chart + 1 process — cùng 3 POST force
# ai_usage_log: 1× task1_visual_inventory (luna) + 3× Flash per question nếu inventory miss
```

Chart/process id: operator chọn lúc deploy (published, có `imageUrl` allowlist). Ghi id vào reports nếu chạy.

6. Không `prewarm:learning-content --apply` fleet.

## Success Criteria

- [ ] Dry-run T1 không inventory = wouldGenerate; T2 current = cached
- [ ] Apply `--task task1` không skip T1 độc
- [ ] Docs 1 đoạn; `visualInventory` không public
- [ ] Live map: 0 invented warehouse/kiln/visitor centre/car park/river/trench; real labels có
- [ ] 1 chart + 1 process force xong, không fleet unset
- [ ] Prewarm tests + typecheck xanh

## Risk Assessment

| Risk | L×I | Mitigation | Rollback |
|---|---|---|---|
| Short-circuit quên → serve độc | H×H | Test T1 missing inventory wouldGenerate + apply gọi guide | — |
| Inventory bịa trên smoke | M×H | Đọc 3 GET; nếu fail `$unset visualInventory` + force lại; không ship thêm validator | `$unset` 3 surface + inventory trên 3 id |
| Operator force nhầm fleet | L×H | Plan cấm `$unset` hàng loạt; chỉ 3 POST | — |
| Docs claim sai "public field" | L×L | Verify projection `writing-questions.service.ts:49-58,76` | Sửa đoạn |

Rollback P3: revert prewarm predicates + docs. Cache 3 câu force: `$unset visualInventory writingGuide collocationSuggestions sampleEssayFrameworks` **chỉ** 3 id nếu cần. T2 không đụng.
