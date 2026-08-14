---
phase: 3
title: "Regression verification + acceptance"
status: completed
priority: P1
effort: "1h"
dependencies: [2]
---

# Phase 3: Regression verification + acceptance

## Overview
Chạy full regression (typecheck + contracts + api + web tests) và đối chiếu acceptance với owner complaint; xác nhận backward-compat với dữ liệu cũ.

## Requirements
- Functional: mọi suite xanh; prompt Task 1 byte-identical.
- Non-functional: không test nào bị weaken để pass.

## Related Code Files
- Read-only verification — không sửa file (nếu regress: quay lại phase tương ứng sửa, không weaken test).

## Implementation Steps
1. `pnpm run typecheck` (workspace).
2. Focused trước (nếu chưa chạy ở phase 1-2): `pnpm --filter @writebuddy/contracts test`, `pnpm --filter @writebuddy/api test -- grading-prompt-builder grading-response-validation grading-output-script-sanitizer`, `pnpm --filter @writebuddy/web test -- grading-logic-analysis-section`.
3. Full sweep: `pnpm test` — record số test tại HEAD feature branch TRƯỚC khi sửa (tham chiếu: ~873 theo `docs/project-changelog.md` v0.0.38; con số 869 là stale v0.0.36). Gate = toàn xanh + số test không giảm so với pre-change run trên cùng branch.
4. Acceptance đối chiếu owner complaint:
   - "viết bị general, khó hiểu" → gate ƯU TIÊN: 1 lần chấm thử thật với dev OpenAI key, verify essayQuote là substring của essay + 7 field filled. Nếu không có key: đối chiếu prompt diff + parse/contract tests, ĐÁNH DẤU GIỚI HẠN trong phase report, bù bằng smoke check trên beta sau deploy (aiUsageLog ghi completionTokens/finishReason — `grading.service.ts:104-107`).
   - "so sánh trước/sau khác nhau thế nào, làm rõ idea ra sao" → UI strip có 2 nhãn Đã thay đổi gì / Vì sao rõ hơn.
   - Historical submission (Task 2 cũ) mở từ history/share → card 3 cột như cũ, không strip, không lỗi runtime. Consumers đã audit (read-only, passthrough giữ field mới): `shared-submissions.service.ts:382` (`as never` cast), `submission-query-helpers.ts:115`, web `GradingResults.tsx:192`; improved-essay rewrite flow chỉ đọc `recommendedLogic` (`grading-rewrite-prompt-builder.ts:161-177`) — 3 field mới được loại CÓ CHỦ ĐÍCH khỏi flow rewrite (nếu owner muốn strip trong improved-essay screen → follow-up issue).
5. Kiểm tra git diff prompt builder: block Task 1 không đổi (hoặc chỉ đổi whitespace vô hại), chỉ `TASK_2_LOGIC_AND_SENTENCE_RULES` + `task2JsonBlocks` đổi.

## Success Criteria
- [x] `pnpm run typecheck` xanh
- [x] `pnpm test` xanh toàn workspace, số test không giảm so với pre-change run (không skip/weaken)
- [x] Task 1 prompt byte-identical (diff check)
- [x] Historical Task 2 render không strip + không lỗi
- [x] Token budget: risk math ghi nhận ở worst-case 5 entries (~1000–1250 tok ≈ 8–10% của 12000); sau beta deploy theo dõi finishReason qua aiUsageLog — nếu xuất hiện length-failures: iterate prompt theo contingency "ưu tiên 3 entries đầy đủ" trước khi cân nhắc nâng cap

Evidence (2026-08-14):
- Workspace typecheck 5/5; full sweep sau rebase onto develop `ef345581`: contracts 105 + api 754 + web 144 = 1003 pass, 0 fail
- +21 tests mới, 0 removed — baseline no-decrease gate PASS
- Task 1 system prompt byte-identical — md5 (bar chart + process) + prompt tests
- Tester subagent DONE; code review 9.5/10, 0 critical/important → auto-approve; kongming checkpoints GO (post-plan-gates, post-implementation)
- Nits chấp nhận (documented, non-blocking): 18-word cap prompt-only (quyết định plan); final-attempt sanitize strip có thể persist empty string cho optional VI fields (UI truthiness gates che); không live OpenAI grading run trong pipeline (beta smoke post-deploy theo plan)

## Risk Assessment
Nếu full sweep đỏ ở vùng không liên quan (vd do active plan Task 1 vocabulary merge song song) → xác định nguyên nhân theo file, không sửa qua loa; nếu conflict rebase với `260814-1338`, resolve giữ cả hai vùng (khác file nên conflict thực tế gần như không có).
