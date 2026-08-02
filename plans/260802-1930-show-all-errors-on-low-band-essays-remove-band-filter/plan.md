---
title: "Show all errors on low-band essays (remove band filter)"
description: "Bỏ filterErrorsByBand để bài band ≤6.0 vẫn hiện đủ lỗi minor/low lên UI"
status: completed
priority: P1
effort: "1h"
tags: [grading, errors, ux]
created: 2026-08-02
---

# Show all errors on low-band essays (remove band filter)

- Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/118
- Branch: `develop`

## Overview

Hiện tại `filterErrorsByBand` cắt bỏ toàn bộ lỗi `minor`/`low` khi `overallBand ≤ 6.0`, chỉ giữ `critical`/`major`. Hệ quả: bài band thấp (nhóm cần feedback nhất) chỉ hiện rất ít lỗi — ví dụ submission `6a6f32e1…` (band 5) chỉ hiện 2 lỗi dù essay có ~8–12 lỗi thật.

Quyết định của user: **bỏ lọc theo band — hiện đủ mọi lỗi lên UI, không phân biệt band, không cần lưu raw model output.**

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Bài mọi band (kể cả ≤6.0) hiện đủ lỗi model trả về, gồm cả `minor`/`low` | P1 |
| 2 | Bỏ dead code + test của cơ chế lọc theo band | P2 |

## Non-goals

- KHÔNG đổi prompt (`grading-prompt-builder.ts`) — target ~10 giữ nguyên.
- KHÔNG lưu raw model errors vào DB.
- KHÔNG đổi schema `grading_results`, contracts, hay UI web (UI vốn đã render mọi severity ở band >6.0).
- KHÔNG đụng `alignGrammarErrorsToEssay` và `dedupeAlignedGrammarErrors` — vẫn giữ (đảm bảo quote verbatim + gộp trùng).

## Context / Root cause (verified)

- Pipeline: `align → deriveCriterion(task1) → filterErrorsByBand → dedup` tại [grading.service.ts:246](../../apps/api/src/grading/grading.service.ts).
- `filterErrorsByBand` tại [grading-error-normalization.ts:93](../../apps/api/src/grading/grading-error-normalization.ts) drop `minor`/`low` khi band ≤6.0.
- Dữ liệu prod xác nhận: submission band 5 → 2 lỗi sống sót đều `critical`/`major`.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Bỏ band filter khỏi pipeline + dọn dead code/test](./phase-01-start.md) | Pending |

## Success Criteria

- [ ] `prepareGradingErrors` không còn gọi `filterErrorsByBand`; bài band ≤6.0 giữ lại lỗi `minor`/`low`.
- [ ] Hàm `filterErrorsByBand` + describe-block test tương ứng đã xóa; không còn reference/import mồ côi.
- [ ] `overallBand` không còn được truyền vào `prepareGradingErrors` (param thừa đã bỏ).
- [ ] Toàn bộ test suite `apps/api` xanh; typecheck/build sạch.

## Open Questions

- Không có. (Đã chốt: hiện đủ lỗi, không lưu raw, không giới hạn theo band.)

<!-- slug: show-all-errors-on-low-band-essays-remove-band-filter -->
