---
title: "API: prompt bỏ collocations + academic tone + version bump"
status: todo
priority: P1
effort: 1h
dependencies: []
---

# Phase 1: API — prompt bỏ collocations + academic tone + version bump

## Overview

Sửa `buildTask2System` để (a) ngừng yêu cầu sinh `collocations` trong body section — ở mọi đường kể cả repair paths, (b) thêm rule register học thuật cho hint + example chain trang trọng, (c) strip collocations sau parse để deterministic, và bump `GUIDE_SCHEMA_VERSION` để cache cũ regenerate. Task 1: `buildTask1System` source không đổi (repair text dùng chung `guideRepairFor` sẽ đổi — chấp nhận).

## Requirements

- Functional: prompt Task 2 không còn chữ "collocation" nào trong system output (JSON shape line ~67, hard limit line ~84, repair paths `truncated` line ~127 + `structure` line ~137); có rule academic register; example paraphrasing chain nâng register học thuật (chain hiện tại đã không contraction — đổi wording trang trọng hơn).
- Non-functional: contracts zod schema shape KHÔNG đổi (`bodySectionSchema.collocations` giữ `.max(6).default([])` — tolerate absent/empty, verified `packages/contracts/src/writing-question-contracts.ts:108`); chỉ bump version constant + cập nhật comment blocks (comment-only). Dist là artifact gitignored (`.gitignore:23`) — KHÔNG commit dist.

## Related Code Files

- Modify: `apps/api/src/writing-questions/writing-guide-prompt-builder.ts` (buildTask2System shape/limits/example/rule + guideRepairFor `truncated` & `structure` text — text dùng chung cho cả 2 task)
- Modify: `packages/contracts/src/writing-question-contracts.ts` (dòng `GUIDE_SCHEMA_VERSION` + comment blocks của `guideCollocationSchema`/`bodySectionSchema` — comment-only)
- Modify: `apps/api/src/writing-questions/writing-guide-model-output.ts` (strip `collocations: []` cho body sections sau zod parse thành công)
- Modify: `apps/api/src/writing-questions/writing-guide-prompt-builder.test.ts` (assertions mới) + test cho strip (trong model-output test tương ứng nếu có, ngược lại thêm vào prompt-builder test file)

## Implementation Steps

1. `buildTask2System` (`apps/api/src/writing-questions/writing-guide-prompt-builder.ts:46-90`):
   - Xoá dòng `'"collocations": [ { "phrase": "2-5 English words", "meaning": "<=5 words Vietnamese" } ]',` khỏi JSON shape block (line ~67).
   - Xoá hard limit line ~84: `'- Each body has 3-5 collocations; collocation.phrase is English, collocation.meaning is Vietnamese.',`.
   - Thay example chain paraphrasing (line ~74: `["People talk loudly", "It is distracting", "I cannot concentrate"]`) bằng phrasing register học thuật, vd: `["Noise levels rise sharply", "Concentration becomes difficult", "Readers lose focus"]`.
   - Thêm 1 rule line academic register (đặt sau OUTPUT LANGUAGE line ~53), viết tương thích ràng buộc hiện có: hint text tiếng Việt phải theo văn phong học thuật — trang trọng, chính xác, phù hợp learner; KHÔNG gợi ý khẩu ngữ/casual; paraphrase/thesis hint có thể nêu academic openers như ví dụ trích dẫn ("It is widely acknowledged that..."); giữ word limits hiện có ("<="N words Vietnamese") và "IELTS terms in English".
2. `guideRepairFor` (text dùng chung — `describeGuideRepairs` được gọi từ cả `buildTask1System` :93 lẫn `buildTask2System` :47; chấp nhận ảnh hưởng repair path của cả 2 task):
   - Case `'truncated'` (line ~127): bỏ cụm "2-3 collocations per body" khỏi chỉ thị shorten.
   - Case `'structure'` (line ~137): bỏ `+collocations` khỏi field list body → `body: title+topicSentence+ideas[idea/explain/example/effect]`.
   - Sau khi sửa, grep `collocation` trong toàn file phải trả về 0 match.
3. `packages/contracts/src/writing-question-contracts.ts`: `GUIDE_SCHEMA_VERSION` (line ~59) `'2026-08-14-v1'` → `'2026-08-14-v2'` (giữ comment mô tả bump semantics). Cập nhật comment-only: comment `guideCollocationSchema` (~61-66) + `bodySectionSchema` (~98-101) ghi rõ "legacy field kept for cached-doc compatibility; new guides never populate (stripped after parse)" — schema shape giữ nguyên.
4. Strip sau parse: trong `parseGeneratedWritingGuide` (`writing-guide-model-output.ts` ~49-58), sau khi zod parse thành công, map body sections → `collocations: []`. Cover cả generate lần đầu lẫn repair loop (cùng entry parse). Cached doc cũ KHÔNG strip khi đọc (chỉ strip lúc parse output mới).
5. Rebuild contracts local: `pnpm --filter @writebuddy/contracts build` — chỉ để test/typecheck local pickup constant mới. Dist gitignored — KHÔNG commit.
6. Test additions (`writing-guide-prompt-builder.test.ts` + strip test):
   - Task 2 system no-repair: `assert.ok(!/collocation/i.test(system))` — chặn mọi mention (mạnh hơn `!includes('"collocations"')`).
   - Task 2 system repair: `buildWritingGuideMessages(QUESTION, ['truncated', 'structure'])` → `assert.ok(!/collocation/i.test(system))` — repair text sạch.
   - Task 2 system: academic rule match nội dung cụ thể (vd `/academic/i` + một phrase đặc trưng như "widely acknowledged" hoặc "khẩu ngữ").
   - Strip: parse một JSON mẫu có body section chứa collocations → output body sections có `collocations` rỗng array.
   - Task 1: `buildTask1System` existing tests xanh là đủ (source không đụng).

## Todo

- [x] Prompt builder Task 2: bỏ collocations khỏi shape + hard limits
- [x] Prompt builder: bỏ collocations khỏi repair paths `truncated` + `structure` (grep verify 0 match)
- [x] Prompt builder Task 2: academic register rule (tương thích Vietnamese output) + example chain register học thuật
- [x] Strip `collocations: []` sau parse trong model-output parser
- [x] Bump GUIDE_SCHEMA_VERSION + comment-only updates trong contracts
- [x] Test assertions mới (no-repair + repair + academic + strip) + existing tests xanh

## Success Criteria

- [x] `cd apps/api && node --import tsx --test src/writing-questions/writing-guide-prompt-builder.test.ts` pass
- [x] `pnpm --filter @writebuddy/api test` (writing-questions subset) pass — fixtures `collocations: []` trong service test vẫn hợp lệ
- [x] `grep -in collocation apps/api/src/writing-questions/writing-guide-prompt-builder.ts` → 0 match
- [x] `git diff develop` không có dòng nào trong `buildTask1System` thay đổi (repair text dùng chung đổi — chấp nhận, đã ghi rõ)
- [x] Contracts rebuild local xong: grep `2026-08-14-v2` thấy trong `packages/contracts/dist/` (không commit dist)
- [x] Strip test pass: parse body section có collocations → output rỗng

## Risk Assessment

Risk: model habit vẫn sinh collocations dù prompt sạch → strip sau parse đảm bảo doc mới sinh luôn rỗng (deterministic); cached cũ giữ field (compat, FE mới không render).
Risk: version bump regenerate cả Task 1 guides vô ích (version check task-agnostic, prompt Task 1 không đổi) — chấp nhận (cùng cơ chế bump trước); sau deploy chạy prewarm command hiện có thay vì dồn lazy cost lên user.
Rollback: revert 4 files (prompt-builder, contracts, model-output, test); dist rebuild tự động qua turbo/api test script.
