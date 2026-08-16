---
phase: 1
title: "Contracts: task1 guide kinds + version bumps"
status: pending
priority: P1
effort: 2h
dependencies: []
---

# Phase 1: Contracts — task1 guide kinds + version bumps

## Overview

Thêm 3 section kind mới cho Task 1 teacher scaffold vào `guideSectionSchema` discriminated union + `task1VisualType` enum (4 dạng đề), bump `GUIDE_SCHEMA_VERSION` → `'2026-08-15-v1'` (phase 2 sẽ bump tiếp → `'2026-08-15-v2'` — self-heal deploy gap, xem Risk). Thuần contracts — không đụng logic API/FE. Public response schemas khác không đổi; collocation response KHÔNG đổi (version field collocation là cached-doc nội bộ API, làm ở phase 3).

## Requirements

**Functional**
- `task1VisualTypeSchema = z.enum(['no-change', 'changes-over-time', 'map', 'process'])` — export type `Task1VisualType`
- `t1IntroductionSectionSchema`: `{ kind: 't1-introduction', paraphraseHint: z.string().min(1) }` — hướng dẫn paraphrase đề thành ĐÚNG 1 CÂU (owner doctrine 2026-08-16; word limit enforce ở prompt builder, phase 2)
- `t1OverviewSectionSchema`: `{ kind: 't1-overview', visualType: task1VisualTypeSchema, overviewHint: z.string().min(1) }`
- `t1BodySectionSchema`: `{ kind: 't1-body', title: z.literal('Body 1') | z.literal('Body 2')... }` — chấp nhận string title `'Body 1'`/`'Body 2'` (dùng `z.string()` + parity check ở API validator, mirror cách task2 body title không enum — `writing-question-contracts.ts:104-111`; zod enum ở đây sẽ làm repair khó, parity check là chỗ chặn đúng — xem Implementation step 3)
  - Fields: `dataGrouping: z.string().min(1)` (gộp dữ liệu), `comparisonFocus: z.string().min(1)` (so sánh dữ liệu)
- 3 schema mới join `guideSectionSchema` union (trước `genericSectionSchema`)
- `GUIDE_SCHEMA_VERSION = '2026-08-15-v1'` + update doc comment (lí do bump: task1 shape mới)

**Non-functional**
- Old cached docs (generic sections, version cũ) vẫn parse qua schema — union thêm member là non-breaking
- FE chưa có renderer mới (phase 4) — kind mới chỉ tồn tại trong types, chưa có surface nào emit

## Architecture

Data flow: contracts là shared types giữa API (parse/persist guide docs) và FE (render). Thêm union member = mọi consumer hiện có (`guideSectionSchema.safeParse` tại `apps/api/src/writing-questions/writing-guide-model-output.ts:49`) tự động chấp nhận kind mới; kind-switch FE (`writing-guide-panel.tsx:150-176`) fallback generic cho kind chưa có renderer. Version bump kích hoạt lazy regenerate ở API read gate (`writing-guide.service.ts:100-107`) — phase 2 mới có prompt sinh kind mới; giữa phase 1 và 2, regen vẫn sinh generic (parity task1 mới chỉ chặn khi phase 2 land).

## Related Code Files

- **Modify**: `packages/contracts/src/writing-question-contracts.ts`
- **Modify**: `packages/contracts/test/writing-question-contracts.test.ts`

## Implementation Steps

1. Mở `packages/contracts/src/writing-question-contracts.ts`. Trước `genericSectionSchema` (`:137-142`), thêm 4 export:
   ```ts
   export const task1VisualTypeSchema = z.enum(['no-change', 'changes-over-time', 'map', 'process'])
   export type Task1VisualType = z.infer<typeof task1VisualTypeSchema>

   /** Task 1 introduction scaffold: how to paraphrase the prompt into one sentence. */
   export const t1IntroductionSectionSchema = z.object({
     kind: z.literal('t1-introduction'),
     paraphraseHint: z.string().min(1),
   })

   /** Task 1 overview scaffold: the visual's family drives the overview strategy. */
   export const t1OverviewSectionSchema = z.object({
     kind: z.literal('t1-overview'),
     visualType: task1VisualTypeSchema,
     overviewHint: z.string().min(1),
   })

   /** Task 1 body scaffold: how to group the data and what to compare. */
   export const t1BodySectionSchema = z.object({
     kind: z.literal('t1-body'),
     title: z.string(),
     dataGrouping: z.string().min(1),
     comparisonFocus: z.string().min(1),
   })
   ```
   Word limits (paraphraseHint ≤25, overviewHint ≤30, dataGrouping/comparisonFocus ≤25 từ VN) KHÔNG encode trong zod — mirror task2: limit là contract prompt-side (`writing-guide-prompt-builder.ts:60-86`). Hint fields dùng `.min(1)` (red-team F3): `z.string()` thuần accept `''` — hint rỗng sẽ persist vĩnh viễn vì read gate chỉ so version, không re-validate shape; precedent `.min(1)` tại `grading-contracts.ts:253-255`. Comment doc mỗi schema nêu word limit để người đọc biết ranh giới.
2. Thêm 3 schema vào `guideSectionSchema` discriminatedUnion (`:149-155`), trước `genericSectionSchema`. Update comment docblock union: task1 giờ có kind riêng, generic vẫn là fallback cho static fallback + unknown kind.
3. Quyết định đã chốt: `t1BodySectionSchema.title` là `z.string()`, KHÔNG phải literal union. Lý do: mirror task2 body (`:104-111` dùng `z.string()` + parity check titles ở `hasTask2Framework` tương đương); zod literal sẽ reject `Body 1 ` (whitespace) và đẩy vào repair loop thay vì normalize. Parity task1 (phase 2, `writing-guide-model-output.ts`) sẽ chặn titles phải là `'Body 1'`/`'Body 2'` đúng thứ tự — đó là boundary đúng để enforce.
4. Bump `GUIDE_SCHEMA_VERSION` (`:59`) → `'2026-08-15-v1'`; update doc comment `:53-58`: thêm dòng lý do (Task 1 scaffold kinds + type-aware prompt). **Choreography version (red-team F1)**: đây là bump TRUNG GIAN — phase 2 bump tiếp → `'2026-08-15-v2'` (final) ngay khi scaffold prompt land, để self-heal mọi guide generic bị bake tại v1 trong cửa sổ deploy. **CẤM chạy prewarm guide giữa 2 lần land**: prewarm tính version-match là cached — chạy sai thời điểm sẽ bake guide generic vào version mới và nó được serve vĩnh viễn (read gate `writing-guide.service.ts:100-107` chỉ so version, không re-validate shape).
5. Tests — mở `packages/contracts/test/writing-question-contracts.test.ts` (convention: node:test + `assert/strict`, import từ `../src/writing-question-contracts.ts`). Thêm trong `describe('guideSectionSchema')`:
   - parse `t1-introduction` hợp lệ; reject `paraphraseHint: ''` (rỗng) với throw — `.min(1)` gate (red-team F3)
   - parse `t1-overview` với cả 4 giá trị visualType; reject visualType lạ (e.g. `'static'`) với throw; reject `overviewHint` rỗng
   - parse `t1-body` với title `'Body 1'`; reject thiếu `dataGrouping`
   - old generic section vẫn parse (đã có test — giữ nguyên, không sửa)
   - `writingGuideResponseSchema` parse guide gồm 4 section kind mới đúng thứ tự
6. Chạy: `pnpm --filter @writebuddy/contracts test` (narrowest test trước). Sau đó `pnpm run typecheck` — API/FE chưa dùng kind mới nên không type break (union thêm member không hẹp type hiện có).

## Success Criteria

- [x] 3 kind mới + `task1VisualTypeSchema` export từ contracts, parse OK; hint rỗng bị reject (`.min(1)`)
- [x] `GUIDE_SCHEMA_VERSION === '2026-08-15-v1'` tại thời điểm phase 1 land (regex test format `[A-Za-z0-9_-]+` tại test `:140-143` tự xanh); phase 2 bump tiếp → `'2026-08-15-v2'`
- [x] Test contracts pass: cases mới + 13 cases cũ không đổi
- [x] `pnpm run typecheck` pass toàn workspace (không consumer nào break)

## Risk Assessment

| Risk | L | I | Mitigation |
|------|---|---|-----------|
| Giữa phase 1 và phase 2 land, prewarm/read gate regen guide bằng prompt cũ (generic) nhưng persist version mới — cache "new version, old shape" | M | M | **Self-heal bắt buộc (red-team F1 Critical)**: phase 2 bump `GUIDE_SCHEMA_VERSION` tiếp → `'2026-08-15-v2'` — mọi guide generic bake tại v1 bị read gate mismatch sau phase 2 → regenerate thành scaffold. **CẤM chạy prewarm guide giữa 2 lần land** (prewarm tính version-match là cached — sẽ bake generic vào version mới). Land phase 1+2 cùng PR (mandatory) để thu hẹp cửa sổ gần bằng 0. Signal nếu vẫn xảy ra: ai-usage-log type `writing_guide` count per question > 1 trong cửa sổ deploy; verify doc thật `sections[0].kind === 't1-introduction'` sau deploy (xem phase 2 smoke) |
| Zod discriminatedUnion thêm member làm TS exhaustiveness check ở consumer fail (nếu có `default: never`) | L | L | Đã verify: FE kind-switch dùng fallback render không phải `never` (`writing-guide-panel.tsx:171-172`); grep `default: never` không có trong guide consumers. Typecheck bước 6 là gate |
| Hint rỗng persist vĩnh viễn nếu chỉ dùng `z.string()` (read gate không re-validate shape) | M | M | Red-team F3: dùng `.min(1)` cho 4 hint fields + test reject rỗng (bước 5) |

Ghi chú: land phase 1+2 trong cùng PR — **mandatory** (red-team F1), không còn "tùy operator". Phase 3 land cùng cửa sổ deploy với phase 1+2; prewarm guide/essay/collocation chỉ chạy sau khi cả 3 phase land.
