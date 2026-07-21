# Brainstorm — IELTS Grading Spec ↔ Grader Gap Fixes

- Date: 2026-07-21 11:04 (Asia/Saigon)
- Branch: develop
- Mode: brainstorm (advisory only, no code)
- Focus chosen by user: đối chiếu spec + lấp gap

## Problem Statement

User spec (chấm essay bám band descriptor IDP, sửa lỗi full câu theo tiêu chí, cảnh
báo số từ, tổng hợp khen 5-7 câu). Scout kết luận: grader hiện tại đã implement ~80%
spec. Việc thật cần làm = lấp gap, không xây lại.

## Scout Findings (hiện trạng)

- Grader = prompt-based, output JSON + Zod validate. Core:
  `apps/api/src/grading/grading-prompt-builder.ts` (333 dòng),
  `packages/contracts/src/grading-contracts.ts`.
- Có sẵn eval suite `apps/api/src/grading-evals/` + spec tests → feature trưởng thành.
- Band descriptors 4 tiêu chí (band 4-9), sub-criteria, sửa lỗi full câu
  (`errors[].correction` bắt buộc câu hoàn chỉnh) + gắn `criterion` +
  `instructorGuidance`/`ieltsSuggestion`, calibration nghiêm ngặt: ĐÃ CÓ, khớp official.
- `wordCount` được đếm trong `grading.service.ts:47` nhưng chỉ lưu/trả, không cảnh báo.

## Đối chiếu IDP (đã fetch)

- Trang IDP là overview marketing; descriptor chi tiết band 4-9 nằm trong 2 PDF tải về
  ("WRITING TASK 1/2 - Band Descriptors") = bản official prompt đang embed →
  KHÔNG lệch descriptor.
- IDP nêu quy tắc: "Task 2 chiếm tỷ lệ điểm gấp đôi Task 1" → overall = (T1 + 2×T2)/3.
  App đang tính SAI ở Full Test.

## Gap Analysis

| # | Gap | Hiện trạng | Loại |
|---|-----|-----------|------|
| G1 | Cảnh báo số từ (dưới min + quá dài) | chỉ đếm | thêm mới |
| G2 | Đoạn khen tổng hợp 5-7 câu + coaching | chỉ strengths rời | thêm mới (field+UI) |
| G3 | Điểm tổng Full Test đúng trọng số | `(T1+T2)/2` SAI | sửa bug |
| G4 | Chấm sâu result/consequence (Task 2) | có ideaDevelopment/exampleQuality | tinh chỉnh prompt |
| — | Descriptors + calibration | khớp official | KHÔNG đụng |

## Recommended Solution (đã chốt với user)

### G1 — Word-count warning (tính bằng code, không hỏi LLM)
- Thêm optional field `wordCountWarning?: { status: 'under'|'over', min, count, messageVi }`
  vào `gradingResponseSchema`.
- Tính trong `grading.service.ts` (đã có `wordCount`).
- Ngưỡng chốt: T1 min 150 / cảnh báo dài khi >220; T2 min 250 / cảnh báo dài khi >340.
- UI: banner cảnh báo cạnh điểm tổng.
- Lý do code thay vì LLM: đếm từ deterministic, chính xác, tiết kiệm token.

### G2 — Holistic strengths summary
- Field mới `strengthsSummary: string[]`, Zod `.min(5).max(7)` (chốt: mảng 5-7 câu, bullet).
- Sinh trong cùng lượt chấm, coach 4 chiều: tư duy · mạch lạc · từ vựng · ngữ pháp.
- UI: block riêng "Điểm mạnh & định hướng nâng cao" trên trang kết quả.

### G3 — Fix Full Test weighting (đã chốt: CÓ sửa)
- `apps/web/src/app/components/full-test-results.tsx:64`:
  `roundToNearestHalf((t1 + 2*t2) / 3)`.
- Lưu ý: thay đổi điểm hiển thị cho bài có T2 ≠ T1 (đúng theo official IELTS + IDP).

### G4 — result/consequence depth
- Tăng cường 1-2 câu hướng dẫn prompt (Task 2): đánh giá chuỗi cause→effect→
  result/consequence + ví dụ cụ thể. Không đổi schema. Rủi ro thấp.

## Approaches Considered

- Word-count warning: (A) LLM tự đánh giá vs (B) tính bằng code. → Chọn B (deterministic).
- Strengths summary shape: mảng 5-7 (chọn) vs 1 đoạn văn vs nhóm 4 chiều. → mảng dễ validate.
- Full Test bug: sửa ngay (chọn) vs giữ vs tách plan riêng. → sửa trong scope.

## Implementation Considerations & Risks

- Contract thay đổi (thêm 2 field optional) → touch `packages/contracts` + FE/BE consumers.
  Optional nên backward-compatible với record cũ.
- G2 thêm output → tăng token/latency mỗi lần chấm; theo dõi qua eval cost metrics.
- G3 đổi điểm hiển thị → nếu có screenshot/E2E snapshot cần cập nhật kỳ vọng.
- KHÔNG đụng descriptors/calibration để tránh regression eval đã tune.

## Success Metrics / Validation

- T1<150 / T2<250 → banner thiếu từ; T1>220 / T2>340 → banner dài.
- Kết quả có `strengthsSummary` 5-7 câu phủ 4 chiều.
- Full Test 2 bài → điểm tổng = round0.5((T1+2×T2)/3).
- `pnpm typecheck` + `pnpm check` pass; grading eval không regression.

## Touchpoints

- `packages/contracts/src/grading-contracts.ts` (2 field mới)
- `apps/api/src/grading/grading-prompt-builder.ts` (G2 prompt, G4 guidance)
- `apps/api/src/grading/grading.service.ts` (G1 tính warning)
- `apps/web/src/app/components/grading-results-*.tsx` (G1 banner, G2 block)
- `apps/web/src/app/components/full-test-results.tsx:64` (G3)

## Scope OUT

Không đổi band descriptors, không đổi calibration, không thêm tài khoản/lịch sử essay.

## Unresolved Questions

- G4: có cần thêm sub-criterion key riêng (vd `consequenceReasoning`) cho Task 2 không,
  hay chỉ tăng cường prompt? (Đề xuất: chỉ prompt, quyết ở bước plan.)
- i18n: app đang song ngữ — `messageVi` warning có cần bản EN kèm không? (quyết ở plan.)
