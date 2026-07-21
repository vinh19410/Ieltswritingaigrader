# Brainstorm — Cải thiện feedback chấm bài (Task 1 / Task 2) & framework bài mẫu

- Date: 2026-07-21 19:04
- Branch: develop
- Loại: brainstorm (chưa code, chờ handoff plan)

## 1. Problem statement & requirements

3 yêu cầu nghiệp vụ (dạy học IELTS):

- **TASK 1** — feedback chấm Task 1 phải gợi ý: (a) paraphrase chủ ngữ để đa dạng; (b) nhóm số liệu đúng theo loại đề (đề 1 mốc thời gian vs nhiều mốc); (c) dùng ngôn ngữ chỉ trend/changes giữa các năm; (d) dùng ngôn ngữ comparison cho các categories.
- **TASK 2** — khi feedback yêu cầu học viên "thêm ví dụ", AI phải minh hoạ **cụ thể** (quốc gia/khu vực nào, nhóm đối tượng nào, hành động gì). Cấm gợi ý chung chung.
- **Bài mẫu** — body viết theo framework: `topic sentence → idea 1 (explanation/example/effect) → idea 2 (explanation/example/effect)`.

### Quyết định phạm vi đã chốt

| Quyết định | Chốt |
|---|---|
| Framework áp cho surface nào | CHỈ **improved essay** (`grading-rewrite-prompt-builder.ts`). KHÔNG áp `sample-essay.service.ts`. |
| Framework áp Task nào | CHỈ **Task 2** |
| Ví dụ improved essay khi bài gốc thiếu | **Nới có kiểm soát**: ưu tiên cụ thể hoá ý/ví dụ sẵn có; nếu gốc thiếu hẳn, cho thêm 1 ví dụ minh hoạ hợp lý. Không bịa số liệu, không đổi lập trường. |
| Nghiệm thu | **grading-evals A/B** |

## 2. Touchpoints (từ scout)

- `apps/api/src/grading/grading-prompt-builder.ts` — TASK 1 + TASK 2 (chấm điểm, sinh weaknesses/suggestions/errors/paragraphFeedback).
- `apps/api/src/grading/grading-rewrite-prompt-builder.ts` — framework bài mẫu (Task 2).
- `apps/api/src/grading-evals/` — fixtures + `grading-eval-feedback-metrics.ts` (nghiệm thu).
- **Khoảng trống phát hiện được:** nhánh `isTask1` ở `grading-prompt-builder.ts:205` đang RỖNG (chỉ Task 2 có guidance phát triển ý). Rewrite prompt chưa ép cấu trúc body. Feedback-metrics chỉ đo band accuracy + số lượng + quote alignment → không bắt được 3 thay đổi định tính này.

## 3. Approaches cân nhắc

| Điểm | Approach A (chọn) | Approach B | Lý do chọn |
|---|---|---|---|
| Chèn guidance TASK 1 | Thêm block trong nhánh `isTask1` (đối xứng block Task 2) | Tách file constants riêng | A: KISS, đối xứng pattern có sẵn; tách constants là bước phụ lúc implement |
| TASK 2 ví dụ cụ thể | Thêm vào block Task 2 idea-depth + rule ở `suggestions`/`paragraphFeedback` | Sửa `ERROR_QUALITY_RULES` | B sai chỗ: ERROR rules là về từ vựng/grammar; ví dụ nội dung thuộc `taskResponse`/`exampleQuality` |
| Framework | Block `bodyFramework = isTask1 ? '' : '...'` trong rewrite prompt | Prompt riêng cho Task 2 | A: 1 file, ít trùng lặp (DRY) |

## 4. Giải pháp đề xuất (kèm draft prompt)

### 4.1 TASK 1 block — điền vào nhánh `isTask1` (grading-prompt-builder.ts:205)
```
Task 1 feedback guidance (applies to weaknesses, suggestions, paragraphFeedback):
- Subject paraphrase: if the essay repeats the same grammatical subject
  ("the number of...", "the figure...", "the percentage of..."), flag it and
  suggest 2-3 varied reformulations (nominalisation, "there was a rise in...",
  inverted structures).
- Detect the chart's time dimension FIRST, then require the matching language:
  - SINGLE time point (no change over time): require category grouping and
    COMPARISON language (the highest/lowest, X times as many, compared with,
    whereas, while). Do NOT expect trend language.
  - MULTIPLE time points: require TREND/CHANGE language (rose steadily,
    declined sharply, peaked, fluctuated, remained stable) plus comparison of
    the magnitude of change across years.
- Category comparison: when several categories exist, prefer comparison over
  isolated listing.
- When any of the above is missing, cite it in weaknesses and give a concrete
  IELTS suggestion; when present, credit it in strengths.
```

### 4.2 TASK 2 ví dụ cụ thể — thêm vào block Task 2 idea-depth (dòng 205–209)
```
- When advising the student to add or improve an example, DO NOT give generic
  advice ("add a specific example"). You MUST model a concrete illustration:
  name a specific country/region, a specific group of people, and a concrete
  action or outcome (e.g. "university students in Finland...", "smallholder
  farmers in the Mekong Delta..."). Do not fabricate statistics.
```
Áp cho `suggestions[].fix` / `.explanation` và `paragraphFeedback.rewrite` của Task 2.

### 4.3 Framework improved essay (Task 2) — grading-rewrite-prompt-builder.ts
```
Task 2 body structure — each body paragraph MUST follow:
- Topic sentence stating the paragraph's main point
- Idea 1 + support: explanation -> concrete example -> effect/consequence
- Idea 2 + support: explanation -> concrete example -> effect/consequence
Concrete example handling (CONTROLLED expansion): specify a country/region, a
group of people, or a concrete outcome. Prefer sharpening the student's
EXISTING ideas/examples; only if the original lacks an example for an idea may
you add ONE plausible illustration to complete the structure. Never change the
student's position; never fabricate statistics.
```
- Cần **điều chỉnh wording** ràng buộc hiện có (dòng 20 & 32: "Do NOT add examples... not present in the original") để nới đúng mức "controlled expansion" — tránh mâu thuẫn nội bộ prompt.
- Giữ nguyên "realistic student voice" (dòng 24): framework tác động ở mức CẤU TRÚC, không biến bài thành Band 9 hoàn hảo.

## 5. Implementation considerations & risks

- **Token/chi phí**: block Task 1/Task 2 chỉ nạp đúng nhánh → tăng không đáng kể mỗi lần chấm.
- **Rủi ro AI bịa ví dụ** (do nới ràng buộc): giảm thiểu bằng "prefer existing / only if missing / ONE example / no stats / no position change".
- **Test hồi quy prompt**: cần rà `grading.service.spec.ts`, `grading-rewrite.service.test.ts`, `grading-generated-rewrite-response.test.ts` xem có assert nội dung prompt/snapshot không → cập nhật nếu có.
- **Modularization** (theo CLAUDE.md): `grading-prompt-builder.ts` đã ~353 dòng (>200). Khuyến nghị tách các hằng mới (`TASK_1_FEEDBACK_GUIDANCE`, `TASK_2_EXAMPLE_RULE`) thành constants ở đầu file, giữ hàm `buildGradingPrompt` gọn.

## 6. Success metrics & validation (grading-evals A/B)

- Chạy `pnpm --filter @writebuddy/api eval:grading` baseline (before) → after, cùng fixtures.
- **Bổ sung cần thiết** (vì metric hiện tại không bắt được thay đổi định tính):
  - Thêm ≥1 case Task 1 **"1 mốc thời gian"** (vd bar chart 1 năm) vào fixtures — hiện chỉ có task1 nhiều-năm + line graph.
  - Kiểm tra định tính (thủ công hoặc keyword-check) trên N case:
    - Task 1: feedback nhắc paraphrase + chọn ĐÚNG loại ngôn ngữ theo số mốc thời gian.
    - Task 2: suggestion chứa tên quốc gia/nhóm đối tượng cụ thể.
    - Improved essay Task 2: mỗi body có topic sentence + 2 ý (explanation/example/effect); không đổi lập trường; không số liệu bịa.
  - **Regression guard**: band accuracy không được tụt so với baseline.

## 7. Next steps & dependencies

- (Đã chọn) **chỉ viết report**. Khi sẵn sàng implement: chạy `/ak:plan --tdd` với report này làm input (khuyến nghị `--tdd` để khoá hành vi test prompt hiện có trước khi sửa).
- Dependency: cần `OPENAI_API_KEY` + `.env` để chạy `eval:grading`. Unit test prompt-builder không cần MongoDB.

## 8. Unresolved questions

- Ngưỡng "nhiều mốc thời gian": 2 mốc đã tính trend chưa hay cần ≥3? (ảnh hưởng cách AI chọn ngôn ngữ Task 1).
- Task 1 dạng **map/process** (không có số liệu): có cần guidance riêng, hay để block này chỉ áp cho chart số liệu?
- Có nên áp quy tắc "ví dụ cụ thể" (TASK 2) cho `sample-essay.service.ts` ở vòng sau không? (hiện đã loại khỏi scope).
