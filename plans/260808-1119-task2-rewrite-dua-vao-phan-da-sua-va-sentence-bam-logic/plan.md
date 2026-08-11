---
title: "Task 2: rewrite dựa vào phần đã sửa + sửa câu bám sát chuỗi lập luận"
description: "Ghép nối 3 khối output Task 2 (rewrite, sentenceCorrections, logicAnalysis) thành một mạch nhất quán — thuần prompt, không đổi schema."
status: completed
priority: P1
effort: "3-5h"
tags: [grading, task2, prompt-engineering, api]
created: 2026-08-08
---

# Task 2: rewrite dựa vào phần đã sửa + sửa câu bám sát chuỗi lập luận

## Overview

Cải thiện chất lượng feedback Task 2 bằng cách làm 3 khối output nhất quán một mạch thay vì rời rạc:

1. **Bài viết lại** (`fullEssayRewrite`) phải hiện thực đúng các bản sửa câu (`sentenceCorrections[].rewrite`) và đi theo các chuỗi logic đề xuất (`logicAnalysis[].recommendedLogic`) — **Yêu cầu 1**.
2. **Sửa lỗi theo câu** ở các câu gắn tag **TR** phải hiện thực đúng `recommendedLogic` tương ứng; câu lỗi GRA/LR/CC giữ nguyên — **Yêu cầu 2**.

Phạm vi thuần **prompt-level + 1 mối nối dữ liệu**. Không đổi schema/contracts, không đổi scoring, không thêm lệnh gọi LLM, không đụng Task 1.

**Nguồn:** brainstorm 2026-08-08 (đã chốt: "bám nội dung, linh hoạt câu chữ" + "chỉ câu tag TR").

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Rewrite Task 2 dựa vào sentenceCorrections + logicAnalysis đã có trong grading result | P1 |
| 2 | sentenceCorrections tag TR bám sát recommendedLogic của logicAnalysis | P1 |
| 3 | Suy biến an toàn cho Task 1 và grading legacy thiếu field; không regression | P1 |

## Context đã xác minh (evidence)

- `grading.service.ts:216-217` persist `logicAnalysis` + `sentenceCorrections` vào `grading_results` → **dữ liệu Yêu cầu 1 có sẵn trong DB**.
- `grading-rewrite.service.ts:73` đã đọc toàn bộ `grading` doc trước khi sinh rewrite → chỉ cần nối dây, không thêm query/LLM call.
- `logicAnalysis` + `sentenceCorrections` sinh trong **cùng 1 JSON** ở `grading-prompt-builder.ts` (`TASK_2_LOGIC_AND_SENTENCE_RULES`, dòng 155-168) → Yêu cầu 2 thuần prompt.
- `buildFullEssayRewritePrompt(essay, originalBands?, context?)` — chèn dữ liệu mới vào `context` (param 3) để không phá chữ ký + test cũ.
- Test đang assert cụm `DRY BOUNDARY` (`grading-prompt-builder.test.ts:156`) → bảo toàn cụm chữ hoặc cập nhật test đồng bộ.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Rewrite bài luận dựa vào phần đã sửa](./phase-01-start.md) | Completed |
| 2 | [Phase 2: Grading prompt — sửa câu bám sát chuỗi lập luận](./phase-02-grading-prompt-gan-sentence-corrections-voi-logic-chain.md) | Completed |

Hai phase **độc lập** (không phụ thuộc nhau) — có thể triển khai theo thứ tự bất kỳ.

## Success Criteria

- [x] Rewrite Task 2 (bài mới) phản ánh substance của sentenceCorrections + đi theo recommendedLogic.
- [x] Câu sửa tag TR hiện thực recommendedLogic; câu GRA/LR/CC không bị ép logic.
- [x] Task 1 và grading legacy thiếu field → hành vi y hệt hiện tại, không lỗi.
- [x] Không đổi schema/contracts/JSON output; không thêm LLM call.
- [x] `pnpm --filter @writebuddy/api test` (grading + grading-rewrite) xanh; `pnpm run typecheck` xanh.

## Ship

Shipped trước PR #175; được tham chiếu trong plan `260811-2018` (completed) như đã ship. Bundled vào release v0.0.36 qua PR #175 (merge `9841aa2a`).

## Non-goals

- Không đổi band descriptors / logic scoring.
- Không đổi rendering frontend / contracts công khai.
- Không đổi cơ chế validation/repair của rewrite (chỉ bổ sung input).
- Không gộp 2 lệnh gọi LLM; không invalidate cache rewrite hàng loạt.

## Open Questions

None — câu hỏi mở từ brainstorm (grading có persist 2 field không) đã xác minh: **có** (`grading.service.ts:216-217`).

<!-- slug: task2-rewrite-dua-vao-phan-da-sua-va-sentence-bam-logic -->
