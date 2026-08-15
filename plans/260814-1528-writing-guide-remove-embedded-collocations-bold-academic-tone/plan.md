---
title: "Writing guide: bỏ collocations nhúng, bold idea chính, văn phong học thuật"
description: "Cải thiện panel Hướng dẫn viết bài Task 2: (1) xoá collocation chips nhúng cuối mỗi body section — panel Collocations bên phải (endpoint riêng) đã đủ; (2) bold topic sentence + idea chính; (3) prompt hướng văn phong học thuật cho hint. Prompt + parse-strip (collocations rỗng guarantee) + FE styling + GUIDE_SCHEMA_VERSION bump."
status: completed
priority: P2
effort: 2h
branch: develop
issue: 191
tags: [frontend, api, writing-guide, task2, prompt-only, cache-version]
blockedBy: []
blocks: []
created: 2026-08-14
---

# Writing guide: bỏ collocations nhúng, bold idea chính, văn phong học thuật

## Overview

Owner request (VI verbatim): "cải thiện phần hướng dẫn bài viết — xoá collocations gợi ý bên dưới (bên cột phải là đủ rồi); bold đậm các idea chính / hoặc là collocations gợi ý; ngôn ngữ gợi ý văn phong nên theo hướng học thuật."

Panel trái "Hướng dẫn viết bài" (Task 2 teacher scaffold, ship ở plan `260814-1108`) đang render `CollocationChips` nhúng cuối mỗi body section — trùng lặp với panel phải `CollocationSuggestionsPanel` (endpoint riêng `fetchCollocations`, verified `apps/web/src/app/server-state-query-options.ts:208-221`). Text idea hiển thị phẳng toàn `text-muted-foreground`. Hint do AI sinh theo prompt chưa ràng buộc register học thuật.

3 thay đổi (kongming-reviewed GO cả 3, checkpoint 2026-08-14):

1. **Xoá collocations nhúng** — FE bỏ render chips; prompt ngừng yêu cầu sinh collocations **ở mọi đường**: JSON shape (line ~67), hard limit (line ~84), repair paths `truncated` (line ~127 "2-3 collocations per body") + `structure` (line ~137 "+collocations" trong field list); **strip `collocations: []` cho body sections sau zod parse** để deterministic bất kể model habit. Bump `GUIDE_SCHEMA_VERSION` (`2026-08-14-v1` → `2026-08-14-v2`) để cache regenerate. Contracts **schema shape không đổi** — `bodySectionSchema.collocations` giữ `.max(6).default([])` để cached doc cũ vẫn parse (verified `packages/contracts/src/writing-question-contracts.ts:108`); chỉ bump version constant + cập nhật comment blocks (comment-only).
2. **Bold idea chính** (FE-only) — `topicSentence` `font-medium` → `font-semibold`; row `idea.idea` → `font-medium text-foreground`; explain/example/effect giữ muted.
3. **Văn phong học thuật** (Task 2 prompt-only) — hint phải hướng register học thuật: văn phong trang trọng, chính xác, tránh khẩu ngữ; academic openers chỉ nêu như ví dụ gợi ý (IELTS terms giữ English), hint text vẫn tiếng Việt theo OUTPUT LANGUAGE rule hiện có; example chain paraphrasing nâng register học thuật (chain hiện tại `["People talk loudly", "It is distracting", "I cannot concentrate"]` đã không có contraction — đổi sang phrasing trang trọng hơn, ví dụ `["Noise levels rise sharply", "Concentration becomes difficult", "Readers lose focus"]`).

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Body section guide không còn collocation chips; panel phải giữ nguyên | P1 |
| 2 | Topic sentence + idea chính nổi bật (visual hierarchy) | P1 |
| 3 | Hint Task 2 sinh ra theo register học thuật; cache cũ regenerate qua version bump | P1 |
| 4 | Task 1 **non-repair** system prompt không đổi (repair text dùng chung `guideRepairFor` sẽ đổi bỏ mention collocations — chấp nhận cho cả 2 task); zod contract schema shape không đổi | P1 |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [API: prompt bỏ collocations + academic tone + version bump](./phase-01-api-prompt-academic-tone.md) | todo |
| 2 | [FE: bỏ chips nhúng + bold hierarchy](./phase-02-fe-panel-bold-ideas.md) | todo |

## Success Criteria

- [ ] Panel trái: body section không render collocation chips; panel phải `CollocationSuggestionsPanel` hoạt động như cũ (endpoint độc lập, không đụng)
- [ ] Prompt Task 2: JSON shape không còn field `collocations`, KHÔNG còn chữ "collocation" nào trong toàn bộ system output (shape + hard limits + repair paths `truncated`/`structure`); có rule academic register hoà hợp Vietnamese output; example chain register học thuật
- [ ] Body section **mới sinh** luôn `collocations: []` (strip sau zod parse — bất kể model habit); cached doc cũ giữ field nguyên vẹn để parse-compat, FE mới không render
- [ ] `GUIDE_SCHEMA_VERSION = '2026-08-14-v2'`; contracts rebuild local (dist **gitignored** — `.gitignore:23`; turbo `^build` + api test script tự build, KHÔNG commit dist)
- [ ] Test prompt builder pass (assertions: `!/collocation/i.test(system)` cho cả no-repair lẫn repair system; academic rule match nội dung cụ thể; strip có test riêng)
- [ ] Task 1: `buildTask1System` source không đổi (non-repair path output không đổi; repair text dùng chung đổi — chấp nhận); zod contract schema shape không đổi
- [ ] Rollout skew an toàn 2 chiều (không crash): old API + new FE (cached data có collocations → không render); new API + old FE (collocations stripped → `.default([])`/empty, FE guard `length > 0` → không render)

## Cross-Plan Notes

- Base feature: `260814-1108-writing-guide-task2-teacher-framework-scaffold` (completed) — không conflict, chỉ tinh chỉnh output của nó.
- Không đụng hệ grading/improved-essay (plans 188/189 pending) — subsystem khác (`grading/` vs `writing-questions/`), zero file overlap.

## Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| Version bump → regenerate toàn bộ guide cache (cả Task 1, prompt Task 1 không đổi nên regenerate Task 1 tốn token vô ích) | Chấp nhận — cùng cơ chế bump lần trước; version check task-agnostic (`writing-guide.service.ts:100`). Sau deploy chạy prewarm command hiện có (`prewarm-writing-guide.command.ts`, hỗ trợ taskFilter) thay vì dồn lazy latency + cost lên user request đầu |
| Prompt academic → LLM sinh hint cứng nhắc/quá formal | Rule ghi rõ "formal nhưng phù hợp learner"; sau deploy spot-check 5-10 sample với tiêu chí cụ thể (0/10 sample có khẩu ngữ/contraction trong hint tiếng Việt), iterate prompt nếu cần |
| Rule academic xung đột OUTPUT LANGUAGE (hint <=25 từ tiếng Việt) | Rule viết tương thích: hint text tiếng Việt văn phong trang trọng; academic openers English chỉ là ví dụ trích dẫn; không nhét nguyên câu English vào field hint |
| Model habit vẫn sinh collocations dù prompt bỏ | Strip `collocations: []` sau zod parse — deterministic cho doc mới sinh |
| Rebuild contracts local bị quên | Không cần thao tác thủ công: turbo `^build` + `apps/api` test script đã tự chạy `pnpm --filter @writebuddy/contracts build` (dist gitignored, không commit) |

## Red Team Review

### Session — 2026-08-14 (ak:vibe pipeline gate)
**Reviewers:** 2 (Security Adversary + Assumption Destroyer, Light tier — Fact Checker role)
**Findings:** 9 raw → 6 sau dedup (6 accepted, 0 rejected)
**Severity breakdown:** 3 High, 3 Medium (sau dedup)

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Repair path `truncated` (line ~127) vẫn lệnh "2-3 collocations per body" — plan bỏ sót; assertion `!includes('"collocations"')` không bắt được | High | Accept | plan.md #1, phase-01 steps + tests |
| 2 | Premise "contracts dist committed" SAI — `.gitignore:23` ignore `dist/`, không track file dist nào; criterion "committed" không thể hoàn thành | High | Accept | plan.md criteria + risks, phase-01 step 4 + criteria |
| 3 | "Task 1 prompt byte-identical" vỡ qua shared `guideRepairFor` (cả `buildTask1System` line 93 lẫn `buildTask2System` line 47 đều gọi `describeGuideRepairs`) — criterion "git diff buildTask1System" đo source function, không phải composed prompt | High | Accept | plan.md Goal 4 + criteria, phase-01 |
| 4 | Version bump ép regenerate Task 1 vô ích (version check task-agnostic, prompt Task 1 không đổi); plan không có step prewarm/số liệu | Medium | Accept (note + prewarm step sau deploy, không đổi code) | plan.md risks |
| 5 | Rule academic register xung đột OUTPUT LANGUAGE + hint "<=25 words Vietnamese" (`writing-guide-prompt-builder.ts:53,59,63`); "casual có contraction" premise sai — chain line ~74 đã không contraction | Medium | Accept | plan.md #3 + risks, phase-01 step 1 |
| 6 | Contracts JSDoc (`writing-question-contracts.ts:61-66,100`) mô tả hành vi chết sau change ("rendered as chips"); plan cấm sửa mọi dòng ngoài version | Medium | Accept (comment-only update, schema shape giữ nguyên) | phase-01 step 3 |
| 6b | Success criterion "new API + old FE → không render" là conditional (model habit có thể sinh) — sửa thành deterministic bằng strip sau parse | Medium | Accept | plan.md criteria, phase-01 step strip + test |

Evidence: mọi finding kèm `file:line` do 2 reviewer xác minh độc lập; controller spot-check lại trực tiếp (line 127 text, `.gitignore:23`, `git ls-files packages/contracts`, `describeGuideRepairs` tại :47/:93, chain :74).

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-api-prompt-academic-tone.md, phase-02-fe-panel-bold-ideas.md
- Decision deltas checked: 6 (repair-path coverage, dist gitignored, Task 1 non-repair scope, prewarm note, academic-Vietnamese reconcile, strip step)
- Reconciled stale references: 5 ("dist committed" ×4 vị trí, "byte-identical" ×2, "casual/no contractions" ×2, "contract dist rebuilt + committed" criterion, risk row dist)
- Unresolved contradictions: 0

## Open Questions

None.
