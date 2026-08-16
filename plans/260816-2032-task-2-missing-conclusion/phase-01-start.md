---
phase: 1
title: "Guide parse-on-read"
status: todo
priority: P1
effort: 2h
dependencies: []
---

# Phase 1: Guide parse-on-read

## Overview

Một predicate cấu trúc trên mọi cửa serve/prewarm guide. Version match **không** đủ. `parseGeneratedWritingGuide` fail = miss + regen. Hit = trả `doc.writingGuide.sections` gốc (không persist parse đã strip collocations).

## Context links

- Surfaces: `plans/reports/researcher-2026-08-16-task2-missing-conclusion-surfaces.md`
- Conventions: `plans/reports/researcher-2026-08-16-task2-conclusion-ielts-conventions.md`
- Gate hiện tại (version only): `apps/api/src/writing-questions/writing-guide.service.ts:99-108,123-135,182-194`
- Parser + `hasTask2Framework`: `apps/api/src/writing-questions/writing-guide-model-output.ts:23-68,88-101`
- Prewarm short-circuit: `apps/api/src/writing-questions/learning-content-prewarm.service.ts:156-160,190-203`
- Invert lock: `apps/api/src/writing-questions/writing-guide.service.test.ts:74-97`
- FE (không sửa): `AIGuide` `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx:161-178`; static `Task2Guide` Conclusion `:450-452` (không phải `:443-445` = Body 1)

## Requirements

- Functional: helper export cạnh parser, **không** service/class mới. Gọi full `parseGeneratedWritingGuide` (đã gọi `hasTask2Framework` tại `:61-63`). Cấm check "thiếu conclusion only".
- Functional: `task` ∉ `{task1,task2}` → helper `false` (miss). `JSON.stringify` throw → `false`. Không 500.
- Functional: 4 cửa cùng helper: `getOrGenerateGuide`, `prewarmQuestion`, `prewarmGuides` (dry-run + apply), `learning-content-prewarm` inventory + apply. **Không xóa** short-circuit hợp lệ — thay `version && parse`.
- Functional: `learning-content-prewarm` **xóa** short-circuit `doc.writingGuide?.version === GUIDE_SCHEMA_VERSION` (`:158-160`). Version-current + parse fail phải vào `getOrGenerateGuide`.
- Functional: parse ok → serve byte Mongo gốc. Không `$set` output parse trên read-hit (parse `stripBodyCollocations` `:79-81`).
- Functional: Task 2 intro+body×2+paraphrasing (không `kind: conclusion`) + `GUIDE_SCHEMA_VERSION` → regen. Generic 1-section + version hiện tại → regen (đảo test `:74-97`).
- Non-functional: **không** bump `GUIDE_SCHEMA_VERSION`. Không sửa FE / staleTime / rewrite / admin. Task 1 không thêm conclusion; full parser có thể regen cache Task 1 lệch scaffold — chấp nhận.

## Architecture

```text
GET /writing-questions/:id/writing-guide
  → getOrGenerateGuide
      version === GUIDE_SCHEMA_VERSION
      AND isCachedWritingGuideCurrent(task, sections)
          → parseGeneratedWritingGuide(task, JSON.stringify({sections}))
          → hasTask2Framework | hasTask1Framework | zod | script
      ├─ ok  → return doc.writingGuide.sections (Mongo bytes)
      └─ miss → generateAndPersistGuide (đã parse lúc ghi :290)
                 inFlight dedupe :64-67,244-252

prewarmQuestion / prewarmGuides / learning-content-prewarm
  cùng predicate. Parse fail ≠ cached.
```

Helper (đặt `writing-guide-model-output.ts`, cạnh parser):

```ts
export function isCachedWritingGuideCurrent(task: string, sections: unknown): boolean {
  if (task !== 'task1' && task !== 'task2') return false
  try {
    return parseGeneratedWritingGuide(task, JSON.stringify({ sections })).ok
  } catch {
    return false
  }
}
```

`hasTask2Framework` **giữ private**. Không export. Không import `GUIDE_SCHEMA_VERSION` vào file parser — version check ở call site.

Private method trên `WritingGuideService` (DRY 3 cửa trong file):

```ts
private isFreshGuide(doc: WritingQuestionDoc): boolean {
  return Boolean(
    doc.writingGuide
    && doc.writingGuide.version === GUIDE_SCHEMA_VERSION
    && isCachedWritingGuideCurrent(doc.task, doc.writingGuide.sections),
  )
}
```

`learning-content-prewarm` import helper trực tiếp (không vòng qua service).

Data in: `doc.task` + `doc.writingGuide.sections` + `version`.  
Transform: parse-only (không mutate Mongo trên hit).  
Out: `WritingGuideResponse` gốc, hoặc persist mới sau generate.

## Related Code Files

- Modify: `apps/api/src/writing-questions/writing-guide-model-output.ts` — thêm `isCachedWritingGuideCurrent`
- Modify: `apps/api/src/writing-questions/writing-guide-model-output.test.ts` — missing-conclusion + helper
- Modify: `apps/api/src/writing-questions/writing-guide.service.ts` — 4 if version-only `:102,135,182,194` → `isFreshGuide`
- Modify: `apps/api/src/writing-questions/writing-guide.service.test.ts` — đảo `:74-97`; 3-part regen; prewarm không `cached`
- Modify: `apps/api/src/writing-questions/learning-content-prewarm.service.ts` — `:158-160,190-203`
- Modify: `apps/api/src/writing-questions/learning-content-prewarm.service.test.ts` — fixture `sections: []` (`:101,184`) không còn cached
- Modify (comment only): `packages/contracts/src/writing-question-contracts.ts:53-58` — version **không** còn “single source of truth” sau parse-on-read. **Không** đụng literal `:59`.
- Không sửa: FE, rewrite, admin, `GUIDE_SCHEMA_VERSION` value

## Implementation Steps

1. `writing-guide-model-output.ts`: export `isCachedWritingGuideCurrent` (unknown task / stringify throw = `false`). Comment: version stamp có thể tồn tại không qua parser; caller serve byte gốc vì parse strip collocations. Không ghi plan-id.
2. `writing-guide.service.ts`: `isFreshGuide`; thay 4 cửa. Cập nhật comment `:99-101` và `:121-123` (không còn "version alone").
3. `getOrGenerateGuide` hit: `sections: doc.writingGuide.sections` — **không** `result.sections`.
4. `learning-content-prewarm.service.ts`:
   - Apply (`:158-160`): `version === GUIDE_SCHEMA_VERSION && isCachedWritingGuideCurrent(doc.task, doc.writingGuide.sections)` mới `cached`. Else `getOrGenerateGuide`.
   - Inventory (`:202`): cùng predicate. Sửa comment `:190-194` ("gates on version alone" sai).
5. Tests parser (`writing-guide-model-output.test.ts`):
   - Explicit: Task 2 intro + body×2 + paraphrasing, **không** conclusion → `{ ok: false, issues: ['missing_sections'] }`.
   - Helper: cùng payload → `false`; `VALID_TASK2` → `true`.
6. Tests service (`writing-guide.service.test.ts`):
   - Đổi `:74-97` "only loads published": fixture → `VALID_SECTIONS` (giữ assert `findFilter` published). Generic 1-section **không** còn được serve.
   - Thêm: generic 1-section + `GUIDE_SCHEMA_VERSION` → `getOrGenerateGuide` `assert.rejects` (không OpenAI); `prewarmQuestion === 'failed'` — **không** chỉ `!== 'cached'`.
   - Thêm: Task 2 thiếu conclusion (intro+body×2+paraphrasing) + version hiện tại → `getOrGenerateGuide` rejects; `prewarmQuestion === 'failed'`.
   - Thêm: `task: 'Task 2'` (casing) + 3-part + version hiện tại → miss (`getOrGenerateGuide` rejects).
   - Thêm: `prewarmGuides(false)` — doc version-current thiếu conclusion → `wouldGenerate`, không `cached`.
   - Thêm: hit 5-part với `body.collocations` non-empty → response **giữ** chips (chứng minh không serve parse-stripped).
   - Giữ `:99-117` cache hit 5-part.
7. `packages/contracts/src/writing-question-contracts.ts:53-58`: sửa comment — bump version vẫn lazy-regen khi stamp khác; **cùng stamp** có thể bẩn, read-path parse. Không đổi `'2026-08-15-v2'`.
8. Tests prewarm inventory (`learning-content-prewarm.service.test.ts`):
   - `warmDoc` `:101` và apply-skip `:184` đang `sections: []` + version = cached. Đổi fixture sang 5-part hợp lệ (`VALID_SECTIONS` copy local) để dry-run/apply-skip vẫn cached.
   - Thêm: version-current + 3-part/empty → dry-run `wouldGenerate`; apply **gọi** `getOrGenerateGuide` (đảo `:182-201` cho payload rỗng).

## Success Criteria

- [ ] `isCachedWritingGuideCurrent` export từ model-output; không class mới
- [ ] 4 cửa guide dùng cùng predicate version + parse
- [ ] Task 2 thiếu conclusion + version hiện tại không serve; `prewarmQuestion === 'failed'`
- [ ] `task: 'Task 2'` + 3-part không serve
- [ ] Test `:74-97` không còn lock serve generic 1-section
- [ ] Parser test missing-conclusion
- [ ] Read-hit không persist; body collocations cache gốc còn trên response
- [ ] `GUIDE_SCHEMA_VERSION` vẫn `'2026-08-15-v2'`
- [ ] `pnpm --filter @writebuddy/api test -- writing-guide-model-output.test.ts writing-guide.service.test.ts learning-content-prewarm.service.test.ts`

## Risk Assessment

| Risk | Signal | Response (pre-decided) |
|------|--------|------------------------|
| GET đầu trên cache bẩn = 1 AI guide; sample prefetch thêm 1 AI essay | inFlight `:64-67`; `generateEntry` gọi `getOrGenerateGuide` trước | Chấp nhận 1–2 call. Fail gen → 503 → FE `Task2Guide` `:450-452` có Conclusion |
| FE `staleTime` 30 phút còn payload cũ | `server-state-query-options.ts` | Không đổi staleTime (lock). Hard refresh / hết 30p |
| Full parser regen cả Task 1 lệch scaffold / script leak | `hasTask1Framework` `:64-66` | Chấp nhận — full parser, không hẹp conclusion-only |
| Lỡ serve `result.sections` → mất collocation cache cũ | `stripBodyCollocations` `:79-81` | Test hit giữ chips. Serve Mongo bytes |
| `learning-content-prewarm` quên bỏ short-circuit | test `:182-201` | Invert + test 3-part gọi service |
| Collision `260816-2012` | 2012 **không** sửa file này; bump `GUIDE_SCHEMA_VERSION` ở contracts | PR này land trước; rebase 2012 **giữ** `isFreshGuide`; bump const sau |

## Rollback

Revert helper + 4 cửa + tests. Binary cũ lại serve version-only. Không migration Mongo. Cache bẩn sống lại cho đến khi plan 2012 bump version.

## File ownership

Phase 1 only: `writing-guide-model-output.ts*`, `writing-guide.service.ts*`, `learning-content-prewarm.service.ts*`, comment-only `writing-question-contracts.ts:53-58`. Phase 2 không đụng.
