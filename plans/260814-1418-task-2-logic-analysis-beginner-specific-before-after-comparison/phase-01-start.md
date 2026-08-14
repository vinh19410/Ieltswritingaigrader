---
phase: 1
title: "Contract + prompt rules"
status: completed
priority: P1
effort: "1.5h"
dependencies: []
---

# Phase 1: Contract + prompt rules

## Overview
Thêm 3 field optional (`essayQuote`, `whatChanged`, `whyClearer`) vào `logicAnalysisItemSchema` và rewrite prompt rules logicAnalysis Task 2 để chain neo vào bài viết + đề bài, diễn giải beginner-friendly, luôn kèm so sánh trước/sau.

## Requirements
- Functional: prompt Task 2 mới luôn emit đủ 7 field mỗi entry (3 field mới là REQUIRED ở prompt level); chain reuse exact nouns từ bài học viên và topic nouns từ đề bài; `problem` nối thẳng đề bài.
- Non-functional: historical results (4 field) parse không lỗi; Task 1 prompt byte-identical; token tăng trưởng bounded (~5% của 12000 completion tokens).

## Architecture
Field mới là optional strings trong zod schema dùng đúng pattern `flawType` — `z.preprocess` map empty/whitespace string → `undefined` (`grading-contracts.ts:196-212`, flawType preprocess tại `:205-210`). KHÔNG dùng `min(1)` đứng riêng: string rỗng sẽ fail `safeParse` → `GradingResponseRejection` → burn retry (chỉ 2 attempts, `grading-openai-runtime.ts:10`) → 500 mất toàn bộ kết quả chỉ vì 1 field coaching optional. Prompt-level required ≠ schema-required: model bắt buộc emit khi chấm mới, data cũ không có vẫn validate, model bỏ trống thì field bị drop gracefully (UI strip ẩn) thay vì mất grade. Sanitizer deep-walk mọi string leaf nên không cần đụng sanitizer.

## Related Code Files
- Modify: `packages/contracts/src/grading-contracts.ts` (logicAnalysisItemSchema + doc comment)
- Modify: `apps/api/src/grading/grading-prompt-builder.ts` (`TASK_2_LOGIC_AND_SENTENCE_RULES` lines 155-173 — sửa block logicAnalysis 155-166, GIỮ NGUYÊN đoạn sentenceCorrections/TR ALIGNMENT/DRY 164-173 vì chung 1 template literal + `task2JsonBlocks` template lines 253-265)
- Modify: `apps/api/src/grading/grading-prompt-builder.test.ts`
- Modify: `apps/api/src/grading/grading-response-validation.ts` (essayQuote alignment — drop quote không phải substring của essay)
- Modify: `apps/api/src/grading/grading-response-validation.test.ts` (parse tests: legacy / full / empty-string / alignment)
- Modify: `packages/contracts/test/grading-generated-response-enforcement.test.ts` (legacy entry vẫn pass enforcement — array-presence)

## Implementation Steps
1. **Contract** — thêm vào `logicAnalysisItemSchema` sau `flawType`:
   ```typescript
   // Empty/whitespace string → undefined (graceful drop, không reject) — pattern flawType
   const optionalFilledString = z.preprocess(
     (v) => (typeof v === "string" && v.trim() ? v : undefined),
     z.string().min(1).optional(),
   );
   // Verbatim anchor (≤18 words) từ bài học viên — neo chain vào câu cụ thể
   essayQuote: optionalFilledString,
   // VI ≤35 từ: delta cụ thể giữa currentLogic và recommendedLogic (link nào thêm/bỏ/đổi)
   whatChanged: optionalFilledString,
   // VI ≤35 từ: chain mới trả lời đề bài / làm rõ idea ra sao
   whyClearer: optionalFilledString,
   ```
   KHÔNG hard max-length trong schema (repair-loop risk; `problem` cũng không max) và KHÔNG để `min(1)` đứng riêng không preprocess — string rỗng phải thành `undefined` thay vì reject (cùng lý do repair-loop; pattern `flawType` tại `grading-contracts.ts:205-210`). Cập nhật doc comment của schema.
2. **Prompt rules** — sửa block logicAnalysis trong `TASK_2_LOGIC_AND_SENTENCE_RULES` (CHỈ block logicAnalysis 155-166; đoạn sentenceCorrections/TR/DRY 164-173 trong cùng template literal phải giữ nguyên từng chữ):
   - Thêm rule `essayQuote`: REQUIRED, copy exact words từ Essay, ≤18 words, dùng "…" nếu dài hơn. Lưu ý: word-cap này là rule MỚI — errors[] hiện chỉ có rule "verbatim contiguous substring" không kèm cap (`grading-prompt-builder.ts:384`); precedent word-cap gần nhất là paragraphFeedback 30 words (`:285`).
   - Thêm rule chống trùng span: `essayQuote` chọn câu/span CHƯA được quote trong errors[] và CHƯA là `sentenceCorrections.original` — tránh học viên thấy cùng đoạn text lặp 2–3 lần trong 1 report.
   - `currentLogic`: derive từ essayQuote — bắt đầu bằng cách tóm tắt câu vừa trích; chain 2–4 links; reuse exact nouns học viên dùng; simple words. Thêm negative constraint với WRONG/RIGHT example:
     - WRONG: "Human reliance on food and products → Cannot change actions → Continued environmental impact" (generic, không có trong bài)
     - RIGHT: chain dùng lại nouns của học viên từ essayQuote
   - `problem`: Vietnamese beginner-friendly; PHẢI nối đề bài theo mẫu "Đề bài hỏi [X], nhưng lập luận dừng ở [Y]"; KHÔNG dùng examiner jargon (flawType badge đã mang jargon); nói rõ thiếu gì (explanation / ví dụ / effect / logic jump).
   - `recommendedLogic`: reuse topic nouns từ đề bài; 2–4 links; thêm bridge/effect còn thiếu.
   - NEW `whatChanged` (VI, ≤35 từ): chỉ ra cụ thể link nào được thêm/bỏ/đổi giữa 2 chain.
   - NEW `whyClearer` (VI, ≤35 từ): giải thích chain mới làm rõ idea / trả lời đề bài tốt hơn ra sao.
   - Thêm 1 few-shot entry mẫu đầy đủ 7 field (dùng ví dụ môi trường từ screenshot làm base) + ràng buộc chống copy: "ví dụ chỉ mang tính minh hoạ; không bao giờ tái sử dụng quote/cụm từ của ví dụ cho bài thật" (chống few-shot contamination).
   - Thêm 1 dòng token contingency: "Nếu response sắp dài: ưu tiên 3 entries đầy đủ 7 field hơn 5 entries bị cắt ngắn" (finish_reason=length là hard reject, chỉ 2 attempts).
3. **JSON template** (`task2JsonBlocks`): thêm 3 key mới vào entry logicAnalysis với placeholder mô tả (`"<verbatim ≤18 words from the essay>"`, `"<Vietnamese ≤35 words: what was added/removed/reordered>"`, `"<Vietnamese ≤35 words: how the new chain answers the prompt>"`).
4. **essayQuote alignment (runtime)** — trong `grading-response-validation.ts` sau parse: nếu `essayQuote` (normalize whitespace + lowercase, strip "…") không phải substring của `learnerInput.essay` (normalize tương tự) → set `undefined`. Precedent: `alignGrammarErrorsToEssay` (`grading.service.ts:255`) — model paraphrase bị drop thay vì hiển thị dưới nhãn "Câu trong bài" làm mất trust. Zero repair-loop (map fail → undefined, không reject).
5. **Prompt tests** (`grading-prompt-builder.test.ts`):
   - Task 2 prompt chứa: essayQuote required rule, "Đề bài hỏi" pattern, whatChanged/whyClearer rules, WRONG/RIGHT generic-noun example, chống trùng span rule, chống copy few-shot, 3 key mới trong JSON template.
   - Task 1 prompt KHÔNG chứa "essayQuote"/"whatChanged"/"whyClearer" và KHÔNG chứa JSON template key `"logicAnalysis": [`. LƯU Ý: chuỗi "logicAnalysis" VẪN xuất hiện trong Task 1 prompt ở dòng cấm có chủ đích `Task 1 must NOT include "logicAnalysis" or "sentenceCorrections"` (`grading-prompt-builder.ts:482`) — assertion hiện có tại `grading-prompt-builder.test.ts:186` giữ nguyên, KHÔNG assert `!includes("logicAnalysis")` trần.
   - Assert nguyên văn các câu sentenceCorrections/TR ALIGNMENT/DRY trong `TASK_2_LOGIC_AND_SENTENCE_RULES` (đoạn 164-173) — chống edit tràn khi sửa chung 1 template literal (phủ rộng cho 2 câu đã assert sẵn ở test hiện có).
6. **Parse + enforcement tests**:
   - `apps/api/src/grading/grading-response-validation.test.ts` (nơi `generatedGradingResponseSchema.safeParse` chạy thật — `:112`): entry legacy 4 field vẫn pass; entry đủ 7 field pass; field rỗng string → parse thành `undefined` entry vẫn pass (graceful drop, KHÔNG reject); essayQuote non-substring → dropped (alignment step 4).
   - `packages/contracts/test/grading-generated-response-enforcement.test.ts` (chỉ check array presence — `grading-generated-response-enforcement.ts:43-56`, không thấy item fields): entry legacy 4 field vẫn pass enforcement (mirror test "omits the optional flawType" line 117). KHÔNG đặt parse/min-length assertions ở file này — chúng không thể fail ở đây.

## Success Criteria
- [x] Schema có 3 field optional mới (empty → undefined qua preprocess, không reject); typecheck xanh
- [x] Task 2 prompt chứa đầy đủ rules mới + template 7 field; Task 1 prompt unchanged (không chứa 3 token mới + JSON key, giữ nguyên dòng cấm hiện có)
- [x] Parse tests: legacy pass, full pass, empty-string → undefined, non-substring essayQuote → dropped; sentenceCorrections/TR/DRY sentences nguyên văn
- [x] `pnpm --filter @writebuddy/contracts test` + `pnpm --filter @writebuddy/api test -- grading-prompt-builder grading-response-validation` xanh

Evidence (2026-08-14):
- Contracts 105/105 pass — `optionalFilledString` preprocess thêm `essayQuote`/`whatChanged`/`whyClearer` vào `logicAnalysisItemSchema`
- Task 2 prompt rewrite verified by `grading-prompt-builder.test.ts` (+9 tests)
- `essayQuote` alignment trong `grading-response-validation.ts` (+8 tests, incl. one-letter guard — commit `0e72b185`)
- Enforcement test chấp nhận 7-field entry (legacy 4-field vẫn pass)

## Risk Assessment
Model bỏ trống field VI mới → prompt REQUIRED + few-shot đầy đủ; schema preprocess empty → undefined nên field thiếu chỉ làm strip ẩn, KHÔNG mất grade (không thêm schema hard-fail). Không có metric fill-rate tự động (đã audit: grep fillRate trong apps/ + packages/ = 0 hits; grading-evals không đo logicAnalysis) — theo dõi bằng smoke check beta + aiUsageLog, iterate prompt wording nếu thiếu field hàng loạt. Chain vẫn generic → WRONG/RIGHT example + "derive từ essayQuote" rule; accept residual rate, re-tune ở cook nếu cần.
