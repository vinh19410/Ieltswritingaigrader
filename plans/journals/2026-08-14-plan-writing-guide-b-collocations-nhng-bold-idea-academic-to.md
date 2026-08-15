---
title: "Plan writing-guide: bỏ collocations nhúng, bold idea, academic tone"
date: 2026-08-14
summary: "Plan 260814-1528 cho cải thiện writing-guide panel Task 2 — kongming GO cả 3 thay đổi, issue #191"
---

# Plan writing-guide: bỏ collocations nhúng, bold idea, academic tone

## What happened
Owner yêu cầu 3 cải thiện panel "Hướng dẫn viết bài" Task 2: (1) xoá collocation chips nhúng cuối body section vì panel Collocations bên phải đã đủ, (2) bold idea chính, (3) hint theo văn phong học thuật. Điều tra xác nhận: panel phải dùng endpoint độc lập `fetchCollocations` (server-state-query-options.ts:208) nên xoá collocations khỏi guide không ảnh hưởng; contracts `bodySectionSchema.collocations` đã `.max(6).default([])` nên KHÔNG cần đổi schema — chỉ bump version.

## Decision
- Prompt-only + FE styling: bỏ field collocations khỏi Task 2 JSON shape + hard limits + repair text; thêm rule academic register; example chain paraphrasing đổi từ casual sang formal.
- Bump `GUIDE_SCHEMA_VERSION` → `2026-08-14-v2` (lazy regen + prewarm ăn theo constant).
- Giữ `guideCollocationSchema`/`GuideCollocation` trong contracts (kongming: xoá là breaking, không cần).
- Bold: topicSentence font-semibold, idea row font-medium text-foreground — FE-only.

## Next steps
- Cook plan `plans/260814-1528-writing-guide-remove-embedded-collocations-bold-academic-tone` (issue #191, label ready to review).
- Sau deploy: spot-check 5-10 sample Task 2 guide xem hint có bị cứng nhắc quá không (risk lớn nhất theo kongming — LLM có thể over-formalize).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
