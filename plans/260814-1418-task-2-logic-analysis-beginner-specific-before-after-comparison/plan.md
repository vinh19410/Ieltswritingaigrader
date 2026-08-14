---
title: "Task 2 logic analysis: cụ thể hoá + so sánh trước/sau"
description: "Prompt + contract + UI cho logicAnalysis Task 2: chain neo vào câu văn của học viên (essayQuote) và đề bài, diễn giải beginner-friendly, thêm strip so sánh trước/sau (whatChanged + whyClearer)."
status: completed
priority: P1
effort: 4h
issue: 189
branch: develop
tags: [backend, frontend, api, contracts, grading, task2]
blockedBy: []
blocks: []
created: 2026-08-14
---

# Task 2 logic analysis: cụ thể hoá + so sánh trước/sau

## Overview

Owner complaint (VI, verbatim): "Writing task 2: phần lập luận — viết bị general, gây khó hiểu cho người mới bắt đầu học viết văn học thuật. Nên diễn giải cụ thể hơn, lập luận đơn giản và sát với đề bài hơn. Khi chỉnh lập luận của học viên phải so sánh được trước lập luận và sau lập luận khác nhau như thế nào, sau lập luận làm rõ idea ra sao."

Phần "Phân tích chuỗi lập luận" (logicAnalysis, Task 2 only) đã có UI 3 cột (PR #175) nhưng nội dung yếu cho beginner:

1. **Chain trừu tượng** — `currentLogic`/`recommendedLogic` là English keyword chain generic (vd "Human reliance on food and products → Cannot change actions → Continued environmental impact"), không dùng lại từ của học viên, không neo vào câu nào trong bài, không dùng từ đề bài.
2. **Không có so sánh trước/sau** — 2 chain nằm cạnh nhau nhưng không field nào giải thích "đã đổi gì, vì sao chain mới rõ hơn".
3. **`problem` thiếu kết nối đề bài** — giải thích gap dạng examiner, không nói "đề bài hỏi X nhưng lập luận dừng ở Y".

Fix: 3 field mới (optional, backward-compat) + rewrite prompt rules logicAnalysis + UI strip so sánh.

## Scope Challenge

| Item | Detail |
|------|--------|
| Existing | UI 3 cột + `flawType` taxonomy (PR #175); Task 2 giữ logicAnalysis + sentenceCorrections (plan 260811-2024); sanitizer deep-walk mọi string leaf → field mới tự cover; optional-field pattern có sẵn (flawType) |
| Requested | (a) feedback cụ thể/đơn giản/sát đề bài cho beginner; (b) so sánh trước–sau khi sửa lập luận: khác nhau thế nào + làm rõ idea ra sao |
| Complexity | 6 file sửa, 0 service mới, 3 phase |
| Selected mode | **HOLD SCOPE** (no `--yagni`) · planning depth **fast** + kongming design checkpoint (`--advice`) |

## Cross-Plan Dependencies

| Relationship | Plan | Note |
|-------------|------|------|
| Soft caution | `260814-1338-task-1-improved-essay-academic-report-vocabulary` (active, pending) | Khác file (nó sửa `grading-rewrite-prompt-builder.ts`, plan này sửa `grading-prompt-builder.ts`) → không hard-block; ai merge sau rebase trước |
| None | `260811-2021-logic-analysis-redesign` (completed) | Plan này extend tiếp product của plan đó |

`blockedBy: []` · `blocks: []`

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Chain neo được: `essayQuote` (verbatim ≤18 từ từ bài học viên) + chain dùng lại exact nouns của học viên / topic nouns của đề bài | P1 |
| 2 | `problem` beginner-friendly: nối thẳng với đề bài ("Đề bài hỏi X, nhưng lập luận dừng ở Y"), không examiner jargon | P1 |
| 3 | Strip "So sánh trước – sau": `whatChanged` (delta cụ thể) + `whyClearer` (làm rõ idea ra sao) hiển thị dưới 3 cột | P1 |
| 4 | Backward-compat: kết quả cũ (4 field) vẫn parse + render, strip ẩn khi thiếu field | P1 |
| 5 | Task 1 prompt/output byte-identical; flawType taxonomy + 3–5 entries cap giữ nguyên | P1 |

## Non-goals

- Đổi flawType taxonomy hay số entries (3–5)
- Đổi Task 1 (không có logicAnalysis)
- Migration Mongo / strip-on-read historical data — optional fields là đủ
- Đổi `sentenceCorrections` hay TR ALIGNMENT rule (chỉ giữ nguyên)
- Hard max-length trong zod schema cho field VI mới (bound ở prompt — xem Risks)

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contract + prompt rules](./phase-01-start.md) | Completed |
| 2 | [Web UI before/after strip + i18n](./phase-02-web-ui-before-after-strip-and-i18n.md) | Completed |
| 3 | [Regression verification + acceptance](./phase-03-regression-verification-and-acceptance.md) | Completed |

Effort: P1 1.5h · P2 1.5h · P3 1h. P1 → P2 → P3 tuần tự (P2 cần types của P1). Cả 3 phase chung MỘT feature branch → MỘT PR vào develop.

P1 → P2 → P3 tuần tự (P2 cần types của P1). Cả 3 phase chung MỘT feature branch → MỘT PR vào develop.

## Architecture (target)

```text
Prompt (Task 2 only):
  TASK_2_LOGIC_AND_SENTENCE_RULES yêu cầu mỗi entry:
    essayQuote       ← verbatim ≤18 words từ bài học viên (REQUIRED ở prompt)
    currentLogic     ← chain 3–4 links, derive từ essayQuote, reuse nouns của học viên
    problem          ← VI beginner, "Đề bài hỏi X nhưng lập luận dừng ở Y"
    recommendedLogic ← chain 3–4 links, reuse topic nouns của đề bài, thêm bridge/effect thiếu
    whatChanged      ← VI ≤35 từ: link nào được thêm/bỏ/đổi
    whyClearer       ← VI ≤35 từ: chain mới trả lời đề bài / làm rõ idea ra sao
    flawType         ← giữ nguyên 8-label taxonomy
        ↓
Contract: 3 field mới optional (preprocess empty → undefined, pattern flawType;
essayQuote non-substring của essay → dropped ở validation) — historical parse OK
        ↓
Sanitizer: deep-walk mọi string leaf → tự cover field mới
        ↓
UI: essayQuote blockquote đầu cột 1 + strip full-width "So sánh trước – sau"
    dưới 3 cột (render khi có ≥1 field mới; ẩn hoàn toàn với data cũ)
```

## Key files

| Path | Action |
|------|--------|
| `packages/contracts/src/grading-contracts.ts:196` | Thêm `essayQuote`, `whatChanged`, `whyClearer` optional (preprocess empty → undefined, pattern flawType `:205-210`) vào `logicAnalysisItemSchema` |
| `apps/api/src/grading/grading-prompt-builder.ts:155-173` | Rewrite rules logicAnalysis (155-166 neo quote, reuse nouns, bắt jargon, 2 field so sánh; GIỮ 164-173 sentenceCorrections/TR/DRY) |
| `apps/api/src/grading/grading-prompt-builder.ts:253-265` | JSON template thêm 3 field |
| `apps/api/src/grading/grading-response-validation.ts` | essayQuote alignment: non-substring của essay → undefined (precedent `alignGrammarErrorsToEssay` `grading.service.ts:255`) |
| `apps/api/src/grading/grading-response-validation.test.ts` | Parse tests: legacy / full / empty-string → undefined / alignment |
| `apps/web/src/app/components/grading-logic-analysis-section.tsx` | essayQuote blockquote + comparison strip |
| `apps/web/src/i18n/locales/vi/common.json` + `en/common.json` | Labels mới |
| `packages/contracts/test/grading-generated-response-enforcement.test.ts` | Legacy entry vẫn pass enforcement (array-presence) |
| `apps/api/src/grading/grading-prompt-builder.test.ts` | Assert rules mới + Task 1 unchanged (giữ dòng cấm hiện có) + sentenceCorrections/TR/DRY nguyên văn |
| `apps/web/test/grading-logic-analysis-section.test.tsx` | Render strip/quote + historical không strip |

Consumers audited (read-only, không sửa — passthrough giữ field mới tự động): `apps/api/src/shared-submissions/shared-submissions.service.ts:382`, `apps/api/src/submissions/submission-query-helpers.ts:115`, `apps/web/src/app/components/GradingResults.tsx:192`; improved-essay rewrite flow chỉ đọc `recommendedLogic` (`apps/api/src/grading/grading-rewrite-prompt-builder.ts:161-177`) — 3 field mới loại có chủ đích khỏi flow rewrite.

## Success Criteria

- [ ] Grading Task 2 mới: mỗi logicAnalysis entry có essayQuote (verbatim từ bài), chain dùng nouns của học viên/đề bài, problem nối đề bài, có whatChanged + whyClearer
- [ ] UI mỗi card: quote "Câu trong bài" + strip "So sánh trước – sau" với 2 nhãn Đã thay đổi gì / Vì sao rõ hơn
- [ ] Kết quả cũ (không field mới) render như hiện tại, không strip, không lỗi
- [ ] Task 1 prompt không đổi (regression assert); flawType taxonomy giữ nguyên
- [ ] `pnpm run typecheck` + contracts/api/web test suites xanh

## Risks

| Risk | Mitigation |
|------|------------|
| Model bỏ trống /填 field VI mới (fill rate) | Prompt: field REQUIRED + few-shot 1 entry mẫu đầy đủ + WRONG/RIGHT example cho chain generic; schema preprocess empty → undefined nên field thiếu chỉ ẩn strip, KHÔNG mất grade; không có metric fill-rate tự động (đã audit 0 hits) — smoke check beta + aiUsageLog, iterate prompt nếu thiếu hàng loạt |
| Token budget: worst-case 5 entries ≈ +1000–1250 tokens (~8–10% của `GRADING_MAX_COMPLETION_TOKENS = 12000`, `grading.service.ts:41`; ước cũ ~560 là best-case 3 entries). `finish_reason=length` = hard reject + chỉ 2 attempts → 500 | Prompt contingency "ưu tiên 3 entries đầy đủ 7 field hơn 5 entries cắt ngắn"; giữ cap 3–5 entries; theo dõi finishReason qua aiUsageLog sau beta deploy; nếu length-failures xuất hiện → iterate prompt trước, nâng cap là phương án cuối |
| Hard max-length hoặc min(1) hard-fail trong schema gây reject-loop tốn kém | **Quyết định:** KHÔNG max cứng trong zod (bỏ suggestion max-150 của kongming) — `problem` hiện cũng không max; bound để ở prompt. Empty string → undefined qua preprocess (pattern flawType), không reject |
| essayQuote vượt 18 từ / paraphrase thay vì verbatim | Prompt rule tường minh "copy exact words, ≤18 words, dùng '…' nếu dài hơn" (word-cap là rule MỚI; precedent gần nhất: paragraphFeedback 30 words `grading-prompt-builder.ts:285`) + runtime alignment drop non-substring quote (precedent `alignGrammarErrorsToEssay` `grading.service.ts:255`) |
| Trùng lắp với active plan Task 1 vocabulary | File khác nhau; merge sau rebase + chạy lại full grading tests |
| UI strip làm card quá dài | 2 field ngắn (≤35 từ), strip single-row responsive, mobile stack dọc như 3 cột hiện tại |

## Red Team Review

### Session — 2026-08-14 (ak:vibe pipeline, 3 reviewers: Security Adversary, Failure Mode Analyst, Assumption Destroyer)
**Findings:** 15 (12 accepted, 3 accepted-partial; 0 rejected) — mọi finding đều có file:line evidence, không finding nào bị evidence-filter loại
**Severity breakdown:** 0 Critical, 4 High, 11 Medium/Low

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Test spec "Task 1 KHÔNG chứa 'logicAnalysis'" tự mâu thuẫn — Task 1 prompt có chuỗi này ở dòng cấm (`grading-prompt-builder.ts:482`), test theo spec sẽ đỏ | High | Accept | Phase 1 (assert JSON key `"logicAnalysis": [` + 3 token mới; giữ dòng cấm) |
| 2 | `min(1)` đứng riêng → empty string fail safeParse → burn retry (2 attempts) → 500 mất grade; precedent đúng là preprocess của flawType (`grading-contracts.ts:205-210`) — 3 reviewer xác nhận độc lập | High | Accept | Phase 1 (schema preprocess empty → undefined) |
| 3 | Parse tests đặt sai file — enforcement test chỉ check array presence (`grading-generated-response-enforcement.ts:43-56`), không thể fail trên min(1) | High | Accept | Phase 1 (parse tests → `grading-response-validation.test.ts`) |
| 4 | Token estimate +~560 là best-case 3 entries; worst-case 5 entries ≈ 1000–1250 tok (8–10%); finish_reason=length hard-reject + 2 attempts → 500, không có contingency | High | Accept-partial | plan.md Risks + Phase 1 (prompt contingency "ưu tiên 3 entries đầy đủ") + Phase 3 (theo dõi aiUsageLog). KHÔNG thêm logicAnalysis trim ở validation (giữ prompt cap 3–5 theo quyết định gốc) |
| 5 | essayQuote verbatim chỉ bound ở prompt; paraphrase hiển thị sai dưới nhãn "Câu trong bài" phá trust | Medium | Accept | Phase 1 (runtime alignment: non-substring → undefined, precedent `alignGrammarErrorsToEssay` `grading.service.ts:255`) |
| 6 | Baseline "869 tests" stale — changelog v0.0.37/0.0.38 ghi 873/873 | Medium | Accept | Phase 3 (record pre-change count; gate = không giảm) |
| 7 | Consumers của logicAnalysis ngoài scope chưa enumerate (share `as never`, submission-query-helpers, rewrite flow) | Medium | Accept | plan.md Key files + Phase 3 (audit note read-only; rewrite exclusion = conscious decision) |
| 8 | essayQuote có thể trùng span đã quote trong errors[] → text lặp trong report | Medium | Accept | Phase 1 (prompt rule chống trùng span) |
| 9 | Plan tồn tại 2 nơi + next-step path trỏ main repo thay vì worktree | Low | Accept | plan.md (path worktree + ghi chú nguồn sự thật) |
| 10 | Few-shot entry đầy đủ 7 field → nguy cơ contamination (model copy giá trị ví dụ) | Medium | Accept | Phase 1 (ràng buộc chống copy trong prompt) |
| 11 | sentenceCorrections/TR/DRY (164-173) chung template literal với block sửa — không có bảo vệ nguyên văn | Medium | Accept-partial | Phase 1 (assert nguyên văn các câu; KHÔNG refactor tách constant — giữ scope) |
| 12 | "Monitor fill rate sau deploy" là phantom — grep 0 hits, không có instrumentation nào tồn tại/planned | Medium | Accept | plan.md Risks + Phase 1 Risk (thay bằng smoke check beta + aiUsageLog, ghi nhận không có metric tự động) |
| 13 | Phase 3 escape hatch "nếu có OpenAI key" vô hiệu hoá verification hành vi chính | Medium | Accept-partial | Phase 3 (live grading = gate ưu tiên; fallback đánh dấu giới hạn + bù smoke beta) |
| 14 | Web focused tests không chain contracts build (khác api) → TS2339 giả trên field mới ở worktree mới | Medium | Accept | Phase 2 (build contracts trước / dùng root pnpm test) |
| 15 | Citation drift: TASK_2 rules ở 155-173 (không phải 150-172), template 253-265 (không phải 255-262), "quote rule ≤18 words hiện có của errors[]" không tồn tại (errors[] chỉ có verbatim-substring; precedent word-cap là PF 30 words `:285`) | Medium | Accept | plan.md Key files + Phase 1 (re-anchor + ghi rõ cap là rule mới) |

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-start.md, phase-02-web-ui-before-after-strip-and-i18n.md, phase-03-regression-verification-and-acceptance.md
- Decision deltas checked: 15 (schema preprocess thay min(1)-trần; alignment step mới; test placement; token math worst-case; baseline test count; citation re-anchor; consumers audit; contingency prompt line)
- Reconciled stale references: 0 còn sót (đã bỏ "fail (min(1))", "869 baseline", anchor 150-172/255-262, claim "quote rule hiện có của errors[]")
- Unresolved contradictions: 0

## Open Questions

None — design chốt qua kongming checkpoint (Option B + essayQuote prompt-required/schema-optional).

## Advice trail

- Mode: fast + `--advice` (kongming)
- Checkpoint design: **GO** — Option B (`whatChanged` + `whyClearer`) flat VI strings + `essayQuote` required ở prompt level; schema optional cho backward compat; bound length ở prompt không ở schema (controller decision, lọc suggestion max-150 của kongming vì repair-loop risk)
- Forward `--advice` to `/ak:cook` / `/ak:ship` khi implement

## Next step after approval

```text
/ak:cook /Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-189-task2-logic-before-after/plans/260814-1418-task-2-logic-analysis-beginner-specific-before-after-comparison/plan.md --advice
```

(Nguồn sự thật của plan này là bản trong worktree `feat/189-task2-logic-before-after` — code và plan status cùng update ở đó.)

## Execution Log — 2026-08-14

- Commits (branch `feat/189-task2-logic-before-after`): `0ee5a278` feat — contract fields + prompt rules + UI strip; `0e72b185` fix — essayQuote one-letter alignment guard
- Rebase onto develop `ef345581` (PR #190 + #187 land trước, không conflict)
- Tests post-rebase: contracts 105 + api 754 + web 144 = 1003 pass, 0 fail; +21 tests mới, 0 removed (no-decrease gate PASS); workspace typecheck 5/5
- Task 1 system prompt byte-identical — md5 (bar chart + process) + prompt tests
- Code review 9.5/10, 0 critical/important → auto-approve; kongming checkpoints GO (post-plan-gates, post-implementation)
- Plan giữ `in-progress` — ship skill owns PR + final completion

<!-- slug: task-2-logic-analysis-beginner-specific-before-after-comparison -->
