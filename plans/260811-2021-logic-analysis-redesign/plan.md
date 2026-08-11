---
title: "Logic Analysis Redesign"
description: "Redesign phần 'Phân tích chuỗi lập luận' theo Stitch export — 3-cột ngang + badge + arrow connectors + thêm field flawType mới. Scope: component + i18n + contract schema + API prompt."
status: completed
priority: P1
effort: "1.5d"
tags: [frontend, redesign, task2, logic-analysis]
created: 2026-08-11
---

# Logic Analysis Redesign

## Overview

Redesign UI component `GradingLogicAnalysisSection` theo Stitch export `stitch-exports/logic-analysis-redesign/`. Đồng thời thêm field `flawType` (optional) vào contract để hiển thị "Logical Flaw" tag trên cột Problem (vd "Slippery Slope", "Anecdotal Evidence"). Scope frontend-only cho UI; contract + API prompt mở rộng tối thiểu để LLM sinh `flawType`.

## Design Source

- Stitch HTML: `stitch-exports/logic-analysis-redesign/design.html`
- Stitch PNG: `stitch-exports/logic-analysis-redesign/design.png`
- DESIGN.md: `stitch-exports/logic-analysis-redesign/DESIGN.md`

## Key Design Decisions (verified)

1. **Layout:** Mỗi item là 1 card riêng (full-width, không grid 2-cột như cũ), có 3 cột ngang: Current Logic | Problem | Recommended Logic. Badge số thứ tự góc trên-trái. Arrow icon giữa các cột.
2. **flawType field:** Thêm `flawType: z.string().optional()` vào `logicAnalysisItemSchema` (`packages/contracts/src/grading-contracts.ts:168`). Optional để existing data không bị hỏng.
3. **Scope container:** Không đổi `GradingResults.tsx` render order. Chỉ đổi `grading-logic-analysis-section.tsx`.
4. **Stitch tokens (darkMode/container/palette từ design.html) KHÔNG áp dụng** — project có design system riêng (`docs/design-guidelines.md`, shadcn/ui, radius `0.625rem`, destructive `#d4183d`). Chỉ mượn **layout structure** (3-cột, badge, arrow), giữ design tokens hiện tại.

## Open Question — Content Shape

Stitch design hiển thị `currentLogic`/`recommendedLogic` là **full sentences** (vd "Technology has advanced rapidly. Therefore, people are interacting less..."), nhưng API prompt hiện tại yêu cầu **English keyword chains** ("A → B → C"). **Giải pháp:** giữ keyword chain format hiện tại (không đổi prompt cho 2 field cũ), UI hiển thị đúng như data trả về — keyword chain. Design PNG chỉ là mockup minh họa; production data vẫn là keyword chain. `flawType` là field mới duy nhất.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | UI 3-cột + badge + arrow theo Stitch layout, dùng shadcn/ui tokens hiện tại | P1 |
| 2 | Thêm optional `flawType` field vào contract + API prompt sinh field này | P1 |
| 3 | i18n labels cho 3 cột (đã có, chỉ thêm flawType label nếu cần) | P2 |
| 4 | Backward-compatible: existing results không có flawType vẫn render đúng | P1 |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| [1](./phase-01-contract-api-flaw-type.md) | Contract + API prompt — thêm flawType | Completed |
| [2](./phase-02-frontend-redesign.md) | Frontend redesign — 3-cột layout | Completed |
| [3](./phase-03-tests-verification.md) | Tests + verification | Completed |

## Success Criteria

- [x] `logicAnalysisItemSchema` có field `flawType: z.string().optional()`
- [x] API prompt builder hướng dẫn LLM sinh `flawType` (Task 2 only)
- [x] UI render 3-cột ngang trên desktop, stack dọc trên mobile
- [x] Badge số thứ tự góc trên-trái mỗi card
- [x] Arrow connector giữa các cột (desktop only)
- [x] Existing grading results (không có flawType) vẫn render không lỗi
- [x] `pnpm run typecheck` + `pnpm test` pass
- [x] `pnpm --filter @writebuddy/api test` pass (prompt builder + sanitizer tests)

## Ship

Shipped via PR #175 (v0.0.36, develop → main, merge `9841aa2a`, 2026-08-11). Commit `719b665f` "feat(grading): logic analysis redesign with flawType enum (issue #170)". All 869 tests pass (655 api + 128 web + 86 contracts).

## Dependencies

- Không block/dependent plan nào khác (scan `plans/` — không có plan nào chạm `logicAnalysis`).
