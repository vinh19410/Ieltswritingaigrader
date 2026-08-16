---
phase: 1
title: "Task 1 TA taxonomy expansion"
status: pending
priority: P1
effort: 2h
dependencies: []
---

# Phase 1: Task 1 TA taxonomy expansion

## Overview

`TASK1_ERROR_TAXONOMY` (apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts) hiện chỉ có 3 codes cho taskResponse (TA): `MISSING_OVERVIEW` (critical), `NO_KEY_FEATURE` (critical), `DATA_INACCURACY` (major). Không có code cho: mechanical recount, no data support, weak/incomplete overview, irrelevant detail, format appropriateness → prompt không cue model tìm các lớp lỗi này, model không biết đặt tên.

Thêm 6 codes TA mới. Không sửa prompt builder, không sửa enforcement, không sửa normalization — `buildTask1ErrorInstruction` (grading-prompt-builder.ts:197-229) auto-render mọi entry vào prompt; `applyTask1ErrorCriterionDerivation` (grading-error-normalization.ts:98-118) auto derive criterion + fill severity cho code mới; contracts enforcement auto áp critical/major rewrite rules. Taxonomy stays single source of truth.

## Requirements

- [x] BƯỚC 0 (bắt buộc trước khi code): đối chiếu descriptor canonical với bảng researcher — thấy quyết định ở Implementation Steps bước 0
- [x] 6 codes mới trong section taskResponse của `TASK1_ERROR_TAXONOMY`, mỗi code có `viLabel` + `descriptorAnchor` verbatim từ nguồn canonical đã chốt ở bước 0
- [x] Severity suy cơ học từ SEVERITY DECISION TABLE 3 chiều (cap band × scope × descriptor-existence) — bảng ở Implementation Steps bước 2a; giá trị bảng mã dưới đây là draft đã suy theo bảng, re-derive nếu bước 0 đổi nguồn
- [x] `task1-error-taxonomy.test.ts` cập nhật: đủ 23 entries, code uniqueness, criterion mapping, default severity per code mới, descriptorAnchor non-empty
- [x] Prompt render test tự pass (grading-prompt-builder.test.ts:21-36 đã assert mọi entry được render) — chỉ chạy xác nhận
- [x] Không file nào khác đổi (verify bằng grep hardcoded count/old wording)

## Architecture

Data flow: taxonomy entry → (1) `buildTask1ErrorInstruction` render code + severity + anchor vào system prompt Task 1; (2) model emit `errorType`; (3) `applyTask1ErrorCriterionDerivation` derive criterion + fill severity (model severity wins); (4) `validateGeneratedGradingResponse` (contracts) enforce errorType bắt buộc + critical/major rewrite/explanation. Code mới rơi vào đúng pipeline sẵn có — zero wiring mới.

## Related Code Files

- Modify: `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts` — thêm 6 entries vào nhóm taskResponse (trước escape hatch `OTHER`); giữ nguyên helpers `deriveErrorCriterion` (~L171), `getDefaultSeverity` (~L181)
- Modify: `apps/api/src/ielts-writing-framework/task1-error-taxonomy.test.ts` — mở rộng assertions

Không tạo file mới. Không sửa `grading-prompt-builder.ts` / `grading-error-normalization.ts` / contracts trong phase này.

## Implementation Steps

0. **Descriptor source decision procedure (bắt buộc, trước mọi code):** hiện tồn tại ≥2 biến thể wording chính thức (biến thể ielts.org/IDP khớp code hiện tại: TA B5 "recounts detail mechanically with no clear overview"; biến thể ielts.com.au khớp bảng researcher "May-2023": B5 "The recounting of detail is mainly mechanical" + B6 "A relevant overview is attempted"). Quy trình:
   1. Fetch primary source https://ielts.org/cdn/Guides/ielts-writing-band-descriptors.pdf — đây là canonical.
   2. Đối chiếu TA band 4-7 (và TR band 4-7 phục vụ Phase 2) với bảng researcher report §1-2.
   3. Nếu KHỚP biến thể mới → tiếp tục theo bảng này. Nếu KHÔP (PDF = biến thể cũ khớp code) → DỪNG, re-derive toàn bộ anchor/severity/cap-row (Phase 1-3) từ canonical PDF, ghi rationale vào phase report; không tự ý pha trộn 2 biến thể.
   4. Fallback sources nếu primary URL chết: https://ielts.com.au/australia/results/ielts-band-scores/writing-band-score ; https://www.eiken.or.jp/cs/ielts/pdf/writing-band-descriptors-task-2.pdf ; https://ielts.ng/wp-content/uploads/2017/06/Bandscore-DescriptorsWriting.pdf (chọn nguồn chính thức ưu tiên cao nhất còn truy cập được; ghi nguồn đã dùng vào phase report).
   5. Invariant: mọi descriptorAnchor PHẢI là trích dẫn verbatim từ nguồn đã chốt — không paraphrase (bảng researcher là "thông dịch", không phải verbatim).

2a. **Severity decision table (3 chiều, suy cơ học mọi defaultSeverity — dùng cho cả Phase 2):**

   | cap band | scope | descriptor anchor | severity |
   |----------|-------|-------------------|----------|
   | ≤5 | key areas (whole-response structural) | exact | critical |
   | ≤5 | key areas | inferred | major |
   | ≤5 | areas of detail | exact | major |
   | ≤5 | areas of detail | inferred | minor |
   | ≤6 | key areas | exact | major |
   | ≤6 | key areas | inferred | minor |
   | ≤6 | areas of detail | exact/inferred | minor |
   | ≤7 | any | any (chỉ OVERGENERALIZATION) | minor |

   Ghi chú: "key areas" = lỗi cấu trúc toàn bài (thiếu overview, thiếu phần đề); "areas of detail" = lỗi cục bộ/trình bày. Bảng này thay thế mọi quy tắc severity ad-hoc; nếu bảng mã bước 2 lệch bảng này sau khi re-derive nguồn ở bước 0 → sửa bảng mã, giữ bảng quyết định.

2. Thêm 6 entries vào `TASK1_ERROR_TAXONOMY` (nhóm taskResponse, trước `OTHER`):

   | code | severity | descriptorAnchor (verify verbatim nguồn canonical ở bước 0) | viLabel |
   |------|----------|-------------------------------------|---------|
   | `MECHANICAL_RECOUNT` | major | Band 5: "The recounting of detail is mainly mechanical" | Tường thuật máy móc chi tiết |
   | `NO_DATA_SUPPORT` | major | Band 5: "There may be no data to support the description" | Không có dữ liệu bổ trợ |
   | `WEAK_OVERVIEW` | major (bảng quyết định: cap ≤6 + key areas + exact) | Band 7: "there is a clear overview of main trends, differences or stages" (overview có nhưng không đạt chuẩn "clear" của B7) | Tổng quan yếu |
   | `INCOMPLETE_OVERVIEW` | minor (cap ≤6 + areas of detail) | Band 6: "a relevant overview is attempted" (attempted, bao quát một phần key features) | Tổng quan chưa đầy đủ |
   | `IRRELEVANT_DETAIL` | minor (cap ≤6 + areas of detail) | Band 6: "Some irrelevant, inappropriate or inaccurate information may occur in areas of detail" (lưu ý: bản thông dịch của researcher "there may be irrelevant information in areas of detail" KHÔNG verbatim — dùng câu gốc) | Chi tiết không liên quan |
   | `FORMAT_INAPPROPRIATE` | major (cap ≤5 + areas of detail + exact) | Band 5: "the format may be inappropriate in places" | Định dạng không phù hợp |

3. Comment invariant cho từng severity — dẫn chiếu chiều trong SEVERITY DECISION TABLE (bước 2a), không reference plan: ví dụ MECHANICAL_RECOUNT major vì cap ≤5 + areas of detail + exact anchor; WEAK_OVERVIEW major vì cap ≤6 + key areas + exact; INCOMPLETE_OVERVIEW minor vì cap ≤6 + areas of detail.

4. Ranh giới semantics giữa các code overview (comment hoặc test doc):
   - `MISSING_OVERVIEW` (critical, sẵn có): không có overview nào
   - `INCOMPLETE_OVERVIEW` (minor): overview có, attempted, thiếu key features
   - `WEAK_OVERVIEW` (major): overview có nhưng không "clear" theo chuẩn B7 (không nêu được main trends/differences/stages)
   - Prompt guard sẵn có ở TASK_1_FEEDBACK_GUIDANCE (grading-prompt-builder.ts:138) chỉ điều chỉnh MISSING_OVERVIEW — không cần đổi ở phase này.

5. Cập nhật `task1-error-taxonomy.test.ts`:
   - total entries = 23 (17 cũ + 6 mới); codes unique
   - mỗi code mới: `criterion === 'taskResponse'`, `defaultSeverity` đúng bảng trên, `viLabel` + `descriptorAnchor` non-empty
   - `deriveErrorCriterion('MECHANICAL_RECOUNT')` → `'taskResponse'`; `getDefaultSeverity('NO_DATA_SUPPORT')` → `'major'`; tương tự 4 code còn lại
   - test tên mô tả scenario (vd `returns taskResponse for mechanical recount code`), không chứa mã plan/phase

6. Chạy:
   ```
   cd apps/api && node --import tsx --test src/ielts-writing-framework/task1-error-taxonomy.test.ts src/grading/grading-prompt-builder.test.ts
   pnpm run typecheck
   ```
   grading-prompt-builder.test.ts phải pass KHÔNG sửa (assertion đã generic theo TASK1_ERROR_TAXONOMY loop).

7. Grep xác nhận không chỗ nào hardcode số lượng 17 hoặc liệt kê code tuần tự ngoài taxonomy: `grep -rn "MISSING_OVERVIEW" apps/api/src --include="*.ts"` — chỉ taxonomy + prompt guard text; `grep -rn "TASK1_ERROR_TAXONOMY.length\|17" apps/api/src/ielts-writing-framework/task1-error-taxonomy.test.ts`.

## Success Criteria

- [x] `task1-error-taxonomy.test.ts` green với 23 entries, severity/mapping đúng bảng
- [x] `grading-prompt-builder.test.ts` green không cần sửa (taxonomy block render đủ 23 codes)
- [x] `pnpm run typecheck` pass
- [x] git diff chỉ chạm 2 file trên

## Risk Assessment

| Risk | Observable signal | Pre-decided response |
|------|-------------------|----------------------|
| Severity mis-calibration (code mới quá nặng/nhẹ so với descriptor) | Phase 4 A/B: planted-flaw case band lệch gold; severityStabilityScore trong eval metrics đổi | Điều chỉnh `defaultSeverity` theo anchor band-cap (cap ≤5 → major+, cap ≤6 → minor), không đổi theo cảm nhận |
| Trùng span giữa code mới và MISSING_OVERVIEW/DATA_INACCURACY (model report 2 lỗi 1 span) | `crossCriterionDuplicateRate` (grading-eval-metrics.ts:247-274) tăng trong Phase 4 eval; dedupe server-side (grading-error-normalization.ts:41-86) đã drop grammar-span dupes | Siết wording phân biệt semantics overview (bước 4) trong taxonomy viLabel/anchor; KHÔNG thêm prompt rule mới trừ khi duplicate rate tăng có bằng chứng |
| Prompt dài thêm 6 dòng → token cost | Prompt length tăng không đáng kể (render sẵn có) | Không hành động trừ khi Phase 4 A/B cho thấy cost/rejection tăng |
| Anchor wording sai nguồn canonical | So nguồn ở bước 0 (primary + fallbacks) | Verbatim-invariant ở bước 0 là điều kiện done trước khi commit bảng mã bước 2 |
