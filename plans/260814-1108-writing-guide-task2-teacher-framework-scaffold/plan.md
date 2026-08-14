---
title: "Writing Guide Task2 Teacher Framework Scaffold"
description: "Nâng panel Hướng dẫn viết bài (writing-guide) Task 2 thành scaffold giáo viên: Intro paraphrase+thesis, Body Idea/Explain/Example/Effect + collocation nhúng, Conclusion, Paraphrasing chains; versioned cache + prewarm."
status: completed
priority: P1
effort: "2-3d"
branch: "develop"
tags: [ai, writing-guide, task2, contract-change, prewarm]
blockedBy: []
blocks: [260608-1648-preseed-writing-guides]
created: 2026-08-14
---

# Writing Guide Task2 Teacher Framework Scaffold

## Overview

Panel "Hướng dẫn viết bài" (writing-guide) Task 2 hiện quá sơ sài (4 section, content ≤15 từ). Nâng thành scaffold theo framework giáo viên IELTS: **Intro** (gợi ý paraphrase đề + thesis), **Body 1 & Body 2** (topic sentence + chuỗi Idea→Explain→Example→Effect + collocation nhúng theo đoạn), **Conclusion**, và mục **Paraphrasing** (chuỗi biến đổi câu). Nâng cấp TẠI CHỖ với **versioned cache** (regenerate khi version cũ, không big-bang invalidate), 1 lần gọi AI, budget token nâng + check `finish_reason`. Task 1 GIỮ guide ngắn cũ. Giữ panel collocation riêng + fallback tĩnh.

Nguồn: brainstorm `plans/reports/brainstorm-260814-1056-writing-guide-teacher-framework.md` (kongming-supervised, GO).

**Cross-plan:** Plan `260608-1648-preseed-writing-guides` (pending, schema guide CŨ, chưa chạy) bị plan này thay thế — Phase 4 cung cấp prewarm cho schema MỚI. Kiến nghị archive plan cũ sau khi plan này ship.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Contract guide đa hình (discriminated union theo `kind`) + `GUIDE_SCHEMA_VERSION` | P1 |
| 2 | API sinh scaffold Task 2 giàu, 1 call, versioned cache, finish_reason-safe | P1 |
| 3 | FE render section đa hình + collocation nhúng, giữ fallback tĩnh | P1 |
| 4 | Command `prewarm-writing-guide` + rollout prod trước release | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Contract Schema + Version](./phase-01-start.md) | Pending |
| 2 | [Phase 2: API Generation Versioned Cache](./phase-02-api-generation-versioned-cache.md) | Pending |
| 3 | [Phase 3: Frontend Rich Guide Render](./phase-03-frontend-rich-guide-render.md) | Pending |
| 4 | [Phase 4: Prewarm Command And Rollout](./phase-04-prewarm-command-and-rollout.md) | Pending |

Dependencies: P1 → P2 → {P3, P4}. P3 cần types của P1; P4 cần service prewarm method của P2.

**⚠️ Merge: P1-P3 chung MỘT feature branch → MỘT PR vào develop.** P1 xóa interface phẳng làm api+web typecheck đỏ ngay (writing-guide.service.ts:139-145, writing-guide-panel.tsx) → không merge P1 lẻ. P4 (command + rollout) có thể cùng PR hoặc PR nối tiếp. Lưu ý: features merge vào develop; CI chỉ chạy khi push main.

## Decisions (chốt từ brainstorm)

- Phạm vi: **chỉ Task 2**; Task 1 giữ guide ngắn cũ (emit `generic` sections).
- **Không** thêm IPA collocation lần này (giữ `{phrase, meaning}`).
- Giữ **panel collocation riêng** + nhúng thêm collocation vào guide.
- **Prewarm toàn bộ** câu Task 2 published trước khi release FE.
- Versioned cache **nhẹ** (`writingGuide.version` + lazy-regen), KHÔNG dùng activate/rollback config như sample-essay (writing-guide có fallback tĩnh nên không cần atomic switch).
- Tái dùng `runValidatedWritingGeneration` + `serializeUntrustedWritingData` (retry/repair + chống injection) thay vì tự viết call thô.

## Success Criteria

- [ ] Chọn đề Task 2 → panel hiện đủ 5 khối framework, có gợi ý paraphrase + collocation nhúng theo body.
- [ ] Đề Task 1 vẫn hiển thị guide ngắn cũ (không vỡ render).
- [ ] Cache lần 2 không gọi lại AI; cache version cũ/thiếu → tự regenerate.
- [ ] `finish_reason === 'length'` → fail có tên rõ, KHÔNG parse JSON cụt âm thầm.
- [ ] `prewarm-writing-guide` dry-run đếm đúng, `--apply` fill cache; chạy prod trước release.
- [ ] `pnpm typecheck` + `pnpm test` (contracts + api + web) xanh.

## Open Questions

1. Số câu Task 2 published thực tế trên prod (ước lượng cost prewarm) — đếm ở Phase 4.
2. Prewarm tất cả một lượt hay theo lô ưu tiên câu có traffic — quyết định khi biết cost.

<!-- slug: writing-guide-task2-teacher-framework-scaffold -->
