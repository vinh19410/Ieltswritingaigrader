---
title: "Wrap iPad writing-guide labels"
description: "Stack writing-guide LabeledHint/IdeaChain when the guide pane is narrow so iPad 3-col no longer clips; keep desktop default 22% pane as a side-by-side row."
status: completed
priority: P1
effort: 2h
issue: 207
branch: develop
tags: [bugfix, frontend, ux]
blockedBy: []
blocks: []
created: 2026-08-16
---

# Wrap iPad writing-guide labels

## Overview

Sau khi submit official hiện 3 cột từ `lg` 1024, pane hướng dẫn ~22% (~180–263px trên Mini/Air/Pro 11). `LabeledHint` giữ label `w-32 shrink-0` cạnh hint → text bị `overflow-hidden` cắt. Stack label/hint khi pane hẹp; desktop default 22% ở ≥1280 vẫn hàng ngang như hiện tại.

Kongming GO approach B (2026-08-16). Mode: FAST. Scope: HOLD. Red-team gate (vibe, 2026-08-16): GO — accepted findings folded in: container root = div wrapper quanh ScrollArea (không ScrollArea Root); source-read test thêm behavior asserts `min-w-0` / `break-words` / `flex-wrap`.

## Cross-Plan Dependencies

Không block / không bị block. Plan `260816-1558-show-ipad-collocation-right-frame` đã ship 3 cột; plan này chỉ wrap chữ trong pane, không đụng ratio / helper.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Mini/Air/Pro 11 3-col: `LabeledHint` + `IdeaChain` + title/badge không bị cắt | P1 |
| 2 | Desktop default 22% pane ≥1280: vẫn hàng ngang label + text | P1 |
| 3 | Kéo hẹp pane → stack; kéo rộng → row. Không JS, không đổi layout helper | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Container-query wrap](./phase-01-start.md) | Done |
| 2 | [Tests, docs, iPad QA](./phase-02-tests-docs-and-ipad-qa.md) | Done |

## Decision

Container query `@container/guide` trên wrapper full-pane (ScrollArea root / aside body), **không** trên box `p-4`. Default **column**. Row tại `@min-[272px]/guide`. Không dùng `@3xs` (256px). Stacked: bỏ `w-32` / `w-16`. Text luôn `min-w-0 break-words`. Header chỉ `flex-wrap`. Task 1 views inherit `LabeledHint` — không sửa file view.

## Acceptance Criteria

- [ ] Width 1024 / 1180 / 1194 official 3-col: mỗi `LabeledHint` + `IdeaChain` + "Hướng dẫn viết bài" + "Theo đề bài" hiện đủ, không clip
- [ ] Width 1280 / 1366 default 22%: vẫn hàng ngang
- [ ] Desktop kéo guide về `minSize` 15%: stack; kéo rộng: row
- [ ] Custom iPad (vẫn 22%): stack
- [ ] Task 2 "Câu 1 — Paraphrase đề" và Task 1 "Paraphrase đề" / "Định hướng" không clip
- [ ] `getEssaySubmissionLayout` / 22/56/22 / `minSize` không đổi
- [ ] Cook cả 2 phase trong một run / một PR

## Out of Scope

- Đổi `22/56/22` hoặc `minSize`
- ProductDeviceGuard / portrait / Split View / Android 768–1023
- Full Test exam pane
- Collocation panel
- Always-stack; đổi copy label / i18n
- Primitive design-system mới; Playwright iPad farm
- Padding/ratio “tiện tay”; breakpoint `@3xs`

## Docs impact

none — wrap nội bộ, không đổi contract layout 3 cột.

## Reports

- [Analysis + kongming](./reports/analysis-ipad-writing-guide-wrap.md)

## Next

`/ak:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260816-1957-wrap-ipad-writing-guide-labels/plan.md --advice`

<!-- slug: wrap-ipad-writing-guide-labels -->
