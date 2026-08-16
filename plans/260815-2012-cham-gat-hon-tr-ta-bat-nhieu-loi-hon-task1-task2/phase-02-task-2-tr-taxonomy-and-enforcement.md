---
phase: 2
title: "Task 2 TR taxonomy and enforcement"
status: pending
priority: P1
effort: 4h
dependencies: [1]
---

# Phase 2: Task 2 TR taxonomy and enforcement

## Overview

Task 2 hiện: taskResponse errors là free-text category (không errorType, severity optional) → model không có cue tìm lỗi TR theo lớp, recall thấp (researcher-llm-grader-strictness-techniques.md §2: "Free-text categories là nguyên nhân recall thấp — model không biết tìm gì"). Contracts enforcement (grading-generated-response-enforcement.ts) task2 branch hiện no-op với errors[] (chỉ check logicAnalysis + sentenceCorrections rồi return).

Phase này: (1) tạo `TASK2_TR_ERROR_CODES` (8 codes: 7 lớp TR + OTHER_TR escape hatch); (2) generalize prompt builder render per-task taxonomy block; (3) generalize criterion-derivation per-task; (4) contracts enforcement task2 branch áp structured rules TR-ONLY — errors có `criterion === 'taskResponse'` MUST mang errorType từ TR list + severity; các criterion khác (CC/LR/GRA) giữ free-text category + optional severity.

## Requirements

- [x] File mới `task2-tr-error-taxonomy.ts` với 8 codes (7 lớp lỗi TR + `OTHER_TR` escape hatch) + helpers mirror shape task1 (criterion derivation, default severity, taxonomy map)
- [x] Prompt Task 2 render block TR taxonomy: liệt kê codes + rule "taskResponse errors MUST set errorType từ list này; other criteria free-text"
- [x] Prompt nhất quán toàn bộ: JSON template (grading-prompt-builder.ts:465-466), rule line L492, criterion routing L388-392 — KHÔNG còn chuỗi "<optional for Task 2>" cho errorType sau khi đổi (test cũ grading-prompt-builder.test.ts:135-139 assert chuỗi đó phải được cập nhật)
- [x] Prompt Task 1 giữ nguyên taxonomy block 23 codes (Phase 1) — shared builder render theo task
- [x] Derivation per-task: task2 derive criterion + fill severity CHỈ cho TR codes đã biết; không đụng errors của criterion khác (model criterion/severity kept)
- [x] Contracts enforcement task2: taskResponse error thiếu errorType / errorType không trong list (gồm OTHER_TR) → reject; thiếu severity sau fill → reject; critical/major → correction phải rewrite span + explanation non-empty (mirror task1 rules)
- [x] Final-attempt degrade: ở attempt cuối, taskResponse examples không conform (thiếu/sai errorType, thiếu severity) bị STRIP + log usage-error thay vì reject request — mirror precedent sanitizer (grading-response-validation.ts:196-218); các attempt không phải cuối vẫn reject để retry có cơ hội sửa
- [x] Task 2 rewrite coupling bảo toàn: `grading-rewrite-prompt-builder.ts` KHÔNG đổi; snapshot `grading-rewrite-prompt-builder.task2-prompt-snapshot.json` KHÔNG đổi
- [x] Schema contracts KHÔNG đổi optionality (`grammarErrorExampleSchema` giữ errorType/severity optional — backward-compat với stored results)

## Architecture

Data flow Task 2 mới:

1. Prompt builder render `=== TASK 2 TASK RESPONSE ERROR TAXONOMY ===` block từ `TASK2_TR_ERROR_CODES` (shared render helper) — model biết tìm gì + biết phải gán errorType cho taskResponse errors.
2. Model emit errors[]: taskResponse errors có errorType (TR code) + optional severity; other criteria free-text.
3. `applyErrorCriterionDerivation(errors, 'task2')`: TR code đã biết → derive criterion `taskResponse` + fill severity default khi model bỏ trống (model severity wins). Không đụng non-taskResponse errors.
4. `validateGeneratedGradingResponse(record, 'task2')`: sau check logicAnalysis/sentenceCorrections (giữ nguyên), iterate errors[] — với example có `criterion === 'taskResponse'`: errorType bắt buộc + thuộc TR list; severity bắt buộc sau fill; critical/major → rewrite + explanation rules (dùng lại `normalizeForComparison` + error messages mirror task1). Examples criterion khác: bỏ qua (free-text). Ở final attempt (`isFinalAttempt`), thay vì throw: strip các taskResponse examples không conform khỏi response + ghi `usageError` vào ai usage log — user vẫn nhận grading result (giảm nhẹ có kiểm soát, mirror sanitizer degrade ở grading-response-validation.ts:196-218).
5. `grading.service.ts` pipeline (L255-257) gọi derivation per-task thay vì task1-only.

Enforcement là TR-only structured — có chủ đích: không bắt toàn bộ Task 2 errors[] structured (CC/LR/GRA của Task 2 giữ linh hoạt), chỉ chốt criterion có taxonomy.

## Related Code Files

- Create: `apps/api/src/ielts-writing-framework/task2-tr-error-taxonomy.ts` — `TASK2_TR_ERROR_CODES` + `deriveTask2TrErrorCriterion()` + `getTask2TrDefaultSeverity()` + export list code cho enforcement membership check
- Create: `apps/api/src/ielts-writing-framework/task2-tr-error-taxonomy.test.ts`
- Modify: `apps/api/src/grading/grading-prompt-builder.ts` — (a) đổi `buildTask1ErrorInstruction()` (L197-229) thành shared builder `buildErrorTaxonomyInstruction(task)` render per-task: Task 1 → block 23 codes như cũ (delimiter giữ `=== TASK 1 ERROR TAXONOMY ===`); Task 2 → block `=== TASK 2 TASK RESPONSE ERROR TAXONOMY ===` chỉ chứa TR codes + rule structured-vs-free-text; call site L257 đổi theo; (b) JSON template L465-466: nhánh task2 đổi `"errorType": "<optional for Task 2>"` → hướng dẫn per-criterion (vd `"<required TR taxonomy code when criterion is taskResponse; omit otherwise>"`) và severity template tương ứng; (c) rule line Task 2 L492 thêm yêu cầu errorType cho taskResponse errors; (d) criterion routing L388-392: dòng "Task relevance, missing key points, unsupported claims → taskResponse" bổ sung ghi chú errorType bắt buộc cho nhóm này
- Modify: `apps/api/src/grading/grading-prompt-builder.test.ts` — (a) update describe "task 2 isolation" (hiện assert task2 KHÔNG chứa taxonomy block, L60+): giờ task2 phải chứa TR block (đủ 8 codes + viLabel + anchor + severity), vẫn KHÔNG chứa task1 codes; (b) update assertion L135-139 (`system.includes('"errorType": "<optional for Task 2>"')`) → assert hướng dẫn structured mới + assert chuỗi "optional for Task 2" KHÔNG còn xuất hiện trong task2 system prompt
- Modify: `apps/api/src/grading/grading-error-normalization.ts` — `applyTask1ErrorCriterionDerivation` (L98-118) → `applyErrorCriterionDerivation(errors, task)`; task1 path giữ nguyên hành vi; task2 path dùng TR helpers; giữ export cũ nếu còn caller khác (grep trước khi remove)
- Modify: `apps/api/src/grading/grading-error-normalization.test.ts` — thêm cases per-task
- Modify: `apps/api/src/grading/grading-response-validation.ts` — L172-193 gọi derivation per-task
- Modify: `apps/api/src/grading/grading-response-validation.test.ts` — task2 enforcement accept/reject cases
- Modify: `apps/api/src/grading/grading.service.ts` — L255-257 pipeline per-task
- Modify: `packages/contracts/src/grading-generated-response-enforcement.ts` — task2 branch thêm TR error rules sau check logicAnalysis/sentenceCorrections. Contracts không được import apps/api, nên chia ownership: `TASK2_TR_ERROR_TYPES` (array các code string) định nghĩa trong contracts làm source of truth cho membership enforcement; taxonomy entries đầy đủ (viLabel, descriptorAnchor, defaultSeverity — prompt concern) giữ ở `task2-tr-error-taxonomy.ts` apps/api và consume codes từ contracts. Test đồng bộ (fail nếu 2 bên lệch code list) bảo vệ tính nhất quán.

## Implementation Steps

1. Contracts: thêm `TASK2_TR_ERROR_TYPES` (readonly array, 8 codes gồm OTHER_TR) vào `packages/contracts/src/grading-generated-response-enforcement.ts` (hoặc file const riêng nếu module cleaner — theo convention package). Build: `pnpm --filter @writebuddy/contracts build`.

2. Tạo `apps/api/src/ielts-writing-framework/task2-tr-error-taxonomy.ts` với 8 entries (severity suy theo SEVERITY DECISION TABLE Phase 1 bước 2a; anchor verbatim từ nguồn canonical đã chốt ở Phase 1 bước 0):

   | code | severity | descriptorAnchor (verify verbatim) | viLabel |
   |------|----------|-----------------------------------------------------|---------|
   | `PARTIAL_ADDRESS` | critical | Band 5: "the main parts of the prompt are incompletely addressed" | Trả lời thiếu phần của đề |
   | `QUESTION_TYPE_MISMATCH` | critical (cap ≤5 + key areas structural: xử lý sai loại câu hỏi làm response lệch yêu cầu) | Band 5: "the format may be inappropriate in places" (opinion → both-sides không position, advantages → 1 phía, solutions → causes) | Xử lý sai loại câu hỏi |
   | `POSITION_UNCLEAR` | major (cap ≤5 khi position không nhận diện/mâu thuẫn; conclusions unclear đơn thuần chỉ cap ≤6 — xem cap table Phase 3) | Band 6: "the conclusions drawn may be unclear, unjustified or repetitive" | Lập trường không rõ ràng |
   | `UNDERDEVELOPED_IDEA` | major | Band 6: "presents relevant main ideas but some may be insufficiently developed" | Ý tưởng chưa được phát triển |
   | `UNSUPPORTED_CLAIM` | major | Band 6: "supporting arguments and evidence may be less relevant or inadequate" | Luận điểm thiếu dẫn chứng |
   | `IRRELEVANT_CONTENT` | major | Band 5: "there may be irrelevant detail" | Nội dung không liên quan |
   | `OVERGENERALIZATION` | minor | Band 7: "there may be a tendency to over-generalise" | Khái quát hóa quá mức |
   | `OTHER_TR` | low (escape hatch — mirror pattern `OTHER` của Task 1, task1-error-taxonomy.ts:153-159) | Band 4: "the answer is tangential" (dùng khi không code TR nào fit) | Lỗi Task Response khác |

   Comment invariant cho OVERGENERALIZATION: minor vì descriptor chỉ hạn chế ở band 7 — KHÔNG tự hạ dưới 7 vì lỗi này đơn lẻ. Comment invariant cho OTHER_TR: escape hatch chống 2 hành vi xấu — ép vào code sai, hoặc relabel criterion sang CC/LR/GRA để né enforcement (mất lỗi TR).
   Test guard: codes trong apps/api entries === `TASK2_TR_ERROR_TYPES` contracts (không lệch).

3. Shared prompt builder: refactor `buildTask1ErrorInstruction` → generic `renderErrorTaxonomyBlock(entries, {title, extraRules})`; Task 1 dùng như cũ; Task 2 block thêm rule: `For Task 2, every error whose criterion is "taskResponse" MUST set "errorType" to exactly one code from the list below and a "severity"; errors for other criteria keep a free-text category and optional severity.` Không đổi nội dung task1 block (delimiter + format giữ nguyên để test cũ task1 pass nguyên vẹn). ĐỒNG THỜI sửa 3 chỗ còn nói "optional" cho task2 errorType (nếu không prompt tự mâu thuẫn): JSON template L465-466, rule line Task 2 L492, criterion routing L388-392 — chi tiết ở Related Code Files (b).

4. Normalization per-task: rename + thêm branch task2 như Architecture mục 3. Grep mọi caller của `applyTask1ErrorCriterionDerivation` (expect: grading-response-validation.ts + grading.service.ts + tests) — cập nhật tất cả, list Caller khi implement nếu >3.

5. Validation wiring: `grading-response-validation.ts` truyền task vào derivation call (task1 → taxonomy 23 codes; task2 → TR codes).

6. Contracts enforcement task2 branch — sau 2 check hiện có, thêm loop errors[].examples với example.criterion === 'taskResponse':
   - errorType empty → throw `errorType required: error span "..." is missing a Task 2 taskResponse taxonomy errorType.`
   - errorType không thuộc `TASK2_TR_ERROR_TYPES` (gồm OTHER_TR) → throw unknown-code error (include span + code nhận được)
   - severity undefined → throw (sau derivation fill)
   - critical/major → mirror task1: correction khác text sau normalize + explanation non-empty
   - Comment invariant: structured enforcement chỉ áp cho taskResponse — other criteria cố ý free-text.
   - Final-attempt degrade (áp tại caller `grading-response-validation.ts`, nơi biết `isFinalAttempt`): attempt cuối gặp bất kỳ vi phạm taskResponse-error nào ở trên → KHÔNG throw; strip toàn bộ taskResponse examples không conform khỏi response, ghi `usageError` (vd `task2 taskResponse error dropped on final attempt: missing errorType`) vào ai usage log; response vẫn hợp lệ schema. Các attempt không cuối throw như thường để retry sửa. Pattern mirror sanitizer degrade (grading-response-validation.ts:196-218) — đề phòng essay hợp lệ bị 500 sau 2 attempts và tránh kẻ tấn công ép retry burn tokens.

7. Tests:
   - `task2-tr-error-taxonomy.test.ts`: 8 entries unique, criterion='taskResponse', severity đúng bảng, helpers derive/fill (kể cả OTHER_TR), sync với contracts codes
   - `grading-error-normalization.test.ts`: task2 — TR code derive criterion + fill severity khi omit; model severity wins; unknown code → untouched; non-taskResponse error untouched
   - `grading-response-validation.test.ts`: task2 reject (attempt không cuối) — thiếu errorType trên taskResponse error; sai code; thiếu severity; critical không rewrite. Task2 accept — đúng code + severity; non-taskResponse free-text pass; OTHER_TR pass. Final-attempt degrade — attempt cuối với taskResponse error thiếu errorType → KHÔNG throw, example bị strip, usage-error được ghi; legacy shape (taskResponse không errorType) REJECT trên write path attempt thường (đây là generation contract mới, không phải stored-read path)
   - `grading-prompt-builder.test.ts`: update "task 2 isolation" như Related Files; thêm test task2 block chứa 8 codes đủ field; assert task2 system prompt KHÔNG chứa chuỗi `"errorType": "<optional for Task 2>"` (chống hồi quy mâu thuẫn template)
   - Backward-compat stored-read: schema parse legacy doc (errors không errorType) vẫn pass — assertion trong contracts/validation test suite

8. Rewrite coupling check: chạy `cd apps/api && node --import tsx --test src/grading/grading-rewrite-prompt-builder.test.ts`. Snapshot phải pass nguyên vẹn (rewrite prompt không tiêu thụ errors[]; severity ranking thuộc sentenceCorrections pipeline — không đổi). Nếu fail: trace nguyên nhân — CHỈ accept regen snapshot khi diff chứng minh đến từ thay đổi hợp lệ của phase này, không phải leak ngoài ý muốn.

9. Chạy full:
   ```
   pnpm --filter @writebuddy/contracts build
   cd apps/api && node --import tsx --test src/ielts-writing-framework/*.test.ts src/grading/grading-prompt-builder.test.ts src/grading/grading-error-normalization.test.ts src/grading/grading-response-validation.test.ts src/grading/grading-rewrite-prompt-builder.test.ts
   pnpm run typecheck
   ```

## Success Criteria

- [x] Task 2 prompt chứa TR taxonomy block đủ 8 codes (gồm OTHER_TR); task1 prompt giữ block 23 codes nguyên format; KHÔNG còn "optional for Task 2" cho errorType trong task2 prompt (test assert)
- [x] Enforcement task2 reject/accept đúng các nhóm case trên; final-attempt degrade strip + log đúng (test)
- [x] Rewrite snapshot không đổi; grading-rewrite tests green
- [x] Contracts build + typecheck + narrowed tests green
- [x] Legacy stored results (không errorType) vẫn parse qua schema (test assertion)

## Risk Assessment

| Risk | Observable signal | Pre-decided response |
|------|-------------------|----------------------|
| Rejection rate spike (model quen free-text, hay emit taskResponse error thiếu errorType → reject → retry burn) | GradingResponseRejection rate trong Phase 4 A/B + eval runs; retry loop đã có (isFinalAttempt) | Fix prompt clarity (rule wording bước 3) TRƯỚC; KHÔNG weaken enforcement; nếu vẫn >5% sau 1 vòng wording → escalate decision giữ/hạ strictness |
| Model lạm dụng OVERGENERALIZATION (dễ bắt, minor, an toàn) | Eval: severityStabilityScore per errorType (grading-eval-metrics.ts:282-334); tần suất code trong Phase 4 fixtures | Siết anchor wording; FP-guard essays band 7-8 trong Phase 4 bắt lỗi này |
| Refactor rename `applyTask1ErrorCriterionDerivation` lỡ caller | typecheck + grep caller trước remove | Full-test run bắt; giữ old export làm alias 1 release nếu có caller ngoài src |
| Snapshot rewrite fail do leak ngoài ý muốn | grading-rewrite-prompt-builder.test.ts fail | Trace diff; KHÔNG regen mù — chỉ regen với nguyên nhân đã chứng minh thuộc phase |
| Prompt Task 2 dài thêm (block mới) | Prompt length +~15 dòng | Chấp nhận — nhỏ so với budget; theo dõi cost ở Phase 4 |
| Double-criterion tagging (1 span vừa TR error vừa CC error) | crossCriterionDuplicateRate trong eval | Dedupe span toàn cục đã có (ERROR_QUALITY_RULES #1 + dedupeAlignedGrammarErrors); không thêm rule mới nếu metric không tăng |
