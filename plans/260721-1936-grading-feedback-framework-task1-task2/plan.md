---
title: "Grading feedback framework — Task 1 guidance / Task 2 concrete examples / improved-essay body structure"
description: "Enrich grading + rewrite prompts: Task 1 feedback guidance, Task 2 concrete-example rule, improved-essay Task 2 body framework. TDD, unit tests as hard gate."
status: completed
priority: P1
effort: 5h
issue: 54
branch: feat/issue-54-grading-feedback-framework
tags: [grading, prompt, task1, task2, tdd, issue-54]
created: 2026-07-21
---

# Grading feedback framework (issue #54)

## Overview

3 yêu cầu nghiệp vụ dạy IELTS, tất cả nằm ở tầng prompt (không đổi schema, không đổi runtime):

1. **Task 1 feedback guidance** — nhánh `isTask1` trong `grading-prompt-builder.ts` hiện RỖNG. Thêm block hướng dẫn: paraphrase chủ ngữ, phát hiện số mốc thời gian rồi chọn đúng loại ngôn ngữ (≥2 mốc = trend/change; đúng 1 mốc = comparison), so sánh theo category. CHỈ áp cho data chart (map/process không có block riêng).
2. **Task 2 concrete-example rule** — thêm rule vào block Task 2 idea-depth: khi khuyên "thêm/cải thiện ví dụ", cấm gợi ý chung chung, phải nêu quốc gia/khu vực + nhóm đối tượng + hành động/kết quả cụ thể; không bịa số liệu.
3. **Improved essay Task 2 body framework** — trong `grading-rewrite-prompt-builder.ts`: body theo `topic sentence → idea1(explanation/example/effect) → idea2(...)`; "controlled expansion" (chỉ thêm 1 ví dụ khi bài gốc thiếu); reconcile mâu thuẫn với ràng buộc "Do NOT add examples not present in the original" hiện có. CHỈ Task 2.

Deliverable là nội dung prompt → test là unit assertion trên chuỗi output của prompt-builder (`node:test` + `assert.match/doesNotMatch`), theo đúng pattern có sẵn. Nghiệm thu định lượng bằng grading-evals A/B; unit test là hard gate, live eval là optional/manual (cần `OPENAI_API_KEY`).

## Locked decisions (override report nếu mâu thuẫn)

| # | Quyết định |
|---|---|
| 1 | Body framework CHỈ áp `grading-rewrite-prompt-builder.ts` (improved essay), Task 2. KHÔNG áp `sample-essay.service.ts`. |
| 2 | Task 1 ngưỡng mốc thời gian: **≥2 mốc = trend/change language**; đúng 1 mốc = comparison language. |
| 3 | Task 1 map/process (không số liệu): KHÔNG nhận guidance data-chart. Cơ chế: block được inject cho MỌI Task 1 với **caveat trong prompt** yêu cầu model bỏ qua guidance nếu visual là map/process (param `type` là free-text, không string-gate được ở code). Behavior = user intent. Không thêm nhánh guidance riêng cho map/process. |

## Data flow / touchpoints (đã verify line số trong worktree)

- `apps/api/src/grading/grading-prompt-builder.ts`
  - `buildGradingPrompt()` dòng 133; `isTask1` dòng 139.
  - Nhánh `isTask1 ? '' : ...` dòng 205 — Task 1 = chuỗi rỗng (khoảng trống cần điền).
  - Block Task 2 idea-depth dòng 205–209 (nằm trong nhánh else).
  - File 353 dòng (>200) → tách constants ở đầu file: `TASK_1_FEEDBACK_GUIDANCE`, `TASK_2_EXAMPLE_RULE`.
- `apps/api/src/grading/grading-rewrite-prompt-builder.ts`
  - `buildFullEssayRewritePrompt()` dòng 4; `isTask1` dòng 8.
  - Ràng buộc Task 2 preservation dòng 20; "realistic student voice" dòng 24; **"Do NOT add statistics, examples, or claims not present in the original"** dòng 25 (report nói dòng 32 — SAI, thực tế dòng 25).
  - Tách constant `TASK_2_BODY_FRAMEWORK`; chèn theo nhánh `isTask1` (`isTask1 ? '' : TASK_2_BODY_FRAMEWORK`).
- `apps/api/src/grading-evals/fixtures/sample-cases.json` — 3 case (task1 opinion, task1 line graph = nhiều mốc, task2 discussion). Thiếu case Task 1 **1 mốc thời gian** → thêm.
- `apps/api/src/grading-evals/grading-eval-feedback-metrics.ts` — hiện chỉ đo quote-alignment / đếm feedback / vocab. Không bắt được thay đổi định tính.

## Test infra (pattern có sẵn)

- Unit test dùng `node:test` (`describe`/`it`) + `node:assert/strict`; assert trên `buildGradingPrompt(...).system` và `buildFullEssayRewritePrompt(...).system`.
- Test files: `apps/api/src/grading/grading.service.spec.ts` (grading prompt), `apps/api/src/grading/grading-rewrite.service.test.ts` (rewrite prompt).
- Chạy: `pnpm --filter @writebuddy/api test` (hoặc narrow theo file nếu runner hỗ trợ). Không cần MongoDB / OPENAI_API_KEY cho unit test prompt-builder.

## Phases

| # | Phase | File chính (ownership) | Status | Blocked by |
|---|-------|------------------------|--------|-----------|
| 1 | [Task 1 feedback guidance block](./phase-01-task-1-feedback-guidance-block.md) | grading-prompt-builder.ts + grading.service.spec.ts | Pending | — |
| 2 | [Task 2 concrete example rule](./phase-02-task-2-concrete-example-rule.md) | grading-prompt-builder.ts + grading.service.spec.ts | Pending | Phase 1 |
| 3 | [Improved essay Task 2 body framework](./phase-03-improved-essay-task-2-body-framework.md) | grading-rewrite-prompt-builder.ts + grading-rewrite.service.test.ts | Pending | — |
| 4 | [Grading-evals fixture + guards](./phase-04-grading-evals-fixture-and-guards.md) | grading-evals/fixtures + feedback-metrics | Pending | Phases 1–3 |

**Dependency note:** Phases 1 & 2 sửa cùng file `grading-prompt-builder.ts` → PHẢI tuần tự (2 blockedBy 1), không parallel. Phase 3 độc lập file (có thể chạy song song với 1/2). Phase 4 nghiệm thu, chạy cuối.

## Cross-cutting risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| AI bịa ví dụ do nới "controlled expansion" (Phase 3) | Med | High | Wording ép: "prefer existing / only if missing / ONE example / no stats / no position change". Test assert cả câu cấm bịa số liệu + cấm đổi lập trường. |
| Mâu thuẫn nội bộ prompt: dòng 25 "Do NOT add examples" vs body framework "add ONE example" | High | Med | FIX C1: Phase 3 thay dòng 25 bằng carve-out tường minh ("SINGLE exception ... illustrative example") + ép framing hypothetical ("never as a real event that happened"); test `doesNotMatch` câu cấm tuyệt đối cũ, `match` carve-out + hypothetical framing → không còn tự mâu thuẫn qua "new claims". |
| Band accuracy regress do prompt dài thêm | Low | High | Regression guard: A/B eval band accuracy không tụt so baseline (Phase 4, documented gate). |
| Snapshot/prompt test khác vỡ ngầm | Low | Med | `grading.service.spec.ts` chỉ dùng `assert.match` chuỗi con, không snapshot toàn prompt → thêm block mới không phá test cũ. Verify bằng full test run mỗi phase. |
| Token cost tăng | Low | Low | Block nạp đúng nhánh (task1 XOR task2). Không đáng kể. |

## Backwards compatibility

- Không đổi JSON schema output, không đổi contracts, không đổi runtime/service logic → không migration. Chỉ text trong system prompt thay đổi.
- Response cache (rewrite) không invalidate: bài đã cache vẫn hợp lệ; prompt mới chỉ ảnh hưởng lần generate mới.

## Rollback

- Mỗi phase là edit prompt text độc lập; revert = git revert commit của phase đó. Không cascade (không đổi API/schema/DB).

## Success criteria

- [ ] Task 1: nhánh `isTask1` chứa guidance — subject paraphrase; timepoint detection (**≥2=trend/change**, **1=comparison**); category comparison. Block inject cho mọi Task 1, dẫn đầu bằng caveat "applies ONLY to charts/graphs/tables with numeric data; nếu map/process thì IGNORE" (không string-gate `type`). Unit test pass với anchor phrase đặc trưng.
- [ ] Task 2: prompt cấm gợi ý ví dụ chung chung, yêu cầu country/region + group + action/outcome; cấm bịa số liệu. Unit test pass.
- [ ] Improved essay Task 2: body framework `topic sentence → idea1 → idea2` (explanation/example/effect); controlled expansion; ví dụ thêm framing **hypothetical illustration** (never as a real event); no position change; no fabricated stats; giữ realistic student voice; câu cấm tuyệt đối cũ được thay bằng carve-out "SINGLE exception ... illustrative example" → KHÔNG còn mâu thuẫn nội bộ. Unit test pass.
- [ ] Constants tách: `TASK_1_FEEDBACK_GUIDANCE`, `TASK_2_EXAMPLE_RULE`, `TASK_2_BODY_FRAMEWORK`.
- [ ] Fixtures có ≥1 case Task 1 single-timepoint; band-accuracy regression guard documented; live eval optional/manual.
- [ ] `pnpm --filter @writebuddy/api test` xanh.

<!-- slug: grading-feedback-framework-task1-task2 -->
