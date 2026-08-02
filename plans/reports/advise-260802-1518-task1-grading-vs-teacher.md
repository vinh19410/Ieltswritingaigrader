# Advise — Task 1 grading system vs teacher sample

- Date: 2026-08-02
- Input: `raw-data/teacher-granding-sample.md` (feedback giáo viên thật, Task 1 bar chart "watching vs participating", 6 môn)
- Goal (user-confirmed): sửa prompt/rubric chấm Task 1 để sát chuẩn giáo viên
- Scope (user-confirmed, all 4): (a) nội dung prompt/rubric, (b) thêm loại lỗi taxonomy, (c) hiện feedback đang ẩn, (d) nâng model + calibration
- Model constraint: user muốn đổi Task 1 sang `gpt-5.6-luna` NẾU khả dụng qua endpoint OpenAI-compatible (chưa xác minh)

## Verify vs believe

VERIFIED (đọc source):
- Hệ thống branch Task 1/2 đúng: `grading-prompt-builder.ts:203-217`. Task 1 dùng `TASK_ACHIEVEMENT_DESCRIPTORS`, sub-criteria riêng (relevanceToPrompt, keyDataSelection, depthOfIdeas, appropriatenessOfFormat, dataAccuracy, wordCount), paragraph labels intro/overview/body1/body2.
- Taxonomy 17 loại + OTHER: `task1-error-taxonomy.ts:31-149`. Có SVA(critical), TENSE(major), WORD_ORDER(major), WORD_CHOICE(major), COLLOCATION(minor), MISSING_OVERVIEW(critical), NO_KEY_FEATURE(critical), DATA_INACCURACY(major).
- Guidance single-timepoint: `grading-prompt-builder.ts:132-139`. Single time point => "require category grouping and COMPARISON language"; "prefer comparison over isolated listing".
- Model: default gpt-4o-mini; Task 1 override qua env `OPENAI_MODEL_TASK1` (`grading-openai-runtime.ts:26-31`). Đổi model = 1 env var, không cần deploy code.
- paragraphFeedback + subCriteria persist nhưng HIDDEN khỏi web UI (scout risk #7).
- `IELTS Result.docx` trong raw-data = bài Task 2 (gaming), dùng nhãn Task 2 ĐÚNG — KHÔNG phải lỗi dùng nhầm nhãn. Giả thuyết ban đầu bị bác.

BELIEVE (suy luận, chưa chạy grading thật trên đúng bài này):
- gpt-4o-mini có thể bỏ sót sắc thái teacher-level (collocation tự nhiên, chọn đặc điểm overview, logic nhóm body).

## 5 điểm lệch (đã hiệu chỉnh mức độ)

1. Overview QUALITY chỉ nhị phân. Taxonomy chỉ có MISSING_OVERVIEW / NO_KEY_FEATURE (có/không). Teacher chấm overview *có nhưng sai cấu trúc, chưa foreground đặc điểm nổi bật* (football+horse riding cao nhất viewers; fishing ngoại lệ duy nhất; fishing nhiều participants nhất). => UNDER-SPECIFIED.
2. Cấu trúc so sánh "prefer/rather X to Y" VẮNG khỏi taxonomy 17 loại => rơi OTHER (low). Đây là lỗi trọng tâm của CHÍNH đề này ("prefer watching sports to participating"). Teacher sửa "who rather watching...than" -> "who preferred watching...to participating". => CONFIRMED ABSENT (lệch nặng nhất).
3. Logic nhóm body. Guidance có nói "category grouping" (dòng 135) nhưng generic — không dạy gom nhóm theo XU HƯỚNG chung + tách NGOẠI LỆ (5 môn watching>participating vs Fishing). Teacher feedback cấu trúc lớn nhất chính là điểm này. => UNDER-SPECIFIED.
4. Thì trên chart KHÔNG có mốc thời gian. Branch single-timepoint chỉ nói comparison language, KHÔNG có luật "no time reference => present simple chấp nhận, đừng flag thiếu past". TENSE major luôn có sẵn => rủi ro spurious flag. Teacher note thì chỉ "nếu đề có năm". => UNDER-SPECIFIED.
5. paragraphFeedback + subCriteria bị ẩn khỏi UI. Teacher feedback vốn ở mức đoạn+tiêu chí; output người dùng thấy mỏng hơn teacher dù backend có thể đã sinh ra. => DELIVERY GAP.

## Verdict

Hệ thống KHÔNG "chấm sai kiến trúc" — nền tảng Task 1 tốt và đã sát LexiBot (đối thủ) về cấu trúc sub-criteria. Lệch so với teacher nằm ở 4 chỗ nhỏ + 1 chỗ hiển thị. Việc "sửa prompt Task 1" là chỉnh sửa gia tăng (incremental), KHÔNG phải viết lại. Đòn bẩy lớn nhất theo thứ tự effort-to-impact: (1) thêm error type comparative-structure, (2) surface paragraphFeedback, (3) làm rõ overview-quality + body-grouping trong guidance, (4) chốt luật tense timeless, (5) model + calibration.

## What to do (ordered)

1. Taxonomy: thêm `COMPARISON_STRUCTURE` (criterion grammaticalRange, severity major) vào `task1-error-taxonomy.ts` — phủ "prefer/rather X to Y", "X times as many", "compared with". `buildTask1ErrorInstruction()` tự inject vào prompt (single source of truth). Cập nhật `docs/task1-error-taxonomy.md`.
2. UI: surface `paragraphFeedback` (overview/body comment+rewrite) ra web results. Đây là nơi teacher-style feedback đã tồn tại backend nhưng người dùng không thấy. subCriteria có thể để sau (tùy UX).
3. Prompt guidance (`TASK_1_FEEDBACK_GUIDANCE`, dòng 132-139): thêm 2 dòng —
   - Overview quality: overview phải nêu 2-3 đặc điểm nổi bật (cao nhất/thấp nhất, ngoại lệ nghịch xu hướng); nếu có mà không foreground => weakness dù không thiếu overview.
   - Body grouping: gom category cùng xu hướng vào 1 nhóm, tách ngoại lệ (nghịch xu hướng) sang nhóm riêng; cite khi gom sai.
4. Tense rule: thêm vào single-timepoint branch — "Nếu visual không có mốc thời gian nào, present simple là chấp nhận được; KHÔNG flag TENSE chỉ vì thiếu past."
5. Model: đặt `OPENAI_MODEL_TASK1=gpt-5.6-luna` SAU khi xác minh model id khả dụng + JSON-mode/schema tương thích. Nếu không khả dụng, fallback model mạnh hơn gpt-4o-mini (vd gpt-4o). Rồi chạy lại calibration đo MAE so teacher-sample.

## What NOT to do

- Đừng đụng Task 2 path.
- Đừng biến MISSING_OVERVIEW thành đa mức band — giữ nó binary, xử lý "overview yếu" bằng guidance + weakness, không phá schema severity.
- Đừng hardcode past-tense requirement cho Task 1 (chart này không year).
- Đừng đổi model mù — verify `gpt-5.6-luna` trước; đổi rồi mới chạy calibration, đừng đổi + release thẳng.
- Đừng surface subCriteria (0-10) ra UI nếu chưa map sang ngôn ngữ học viên hiểu — dễ gây nhiễu.

## Better / more efficient

- Ưu tiên #1 (comparative type) + #2 (surface paragraphFeedback): rẻ, impact cao, không phá schema. #1 chỉ thêm 1 entry mảng; #2 là frontend display.
- #5 (model) impact cao nhất về chất lượng nhưng phụ thuộc verify + calibration => để sau các fix rẻ.

## Benefits

- Bắt đúng lỗi trọng tâm của đề (comparative structure) thay vì dồn OTHER low-severity.
- Output người dùng thấy = mức đoạn/tiêu chí, sát teacher.
- Overview + grouping được chấm theo tiêu chuẩn giáo viên, không chỉ "có/không".
- Không over-penalize tense trên chart timeless.

## Trade-offs

- Thêm error type => cần chạy lại calibration (severity distribution đổi).
- Surface paragraphFeedback => tăng độ dài output UI, cần thiết kế hiển thị.
- gpt-5.6-luna: chưa xác minh; nếu endpoint không hỗ trợ => phải fallback, tốn thời gian verify.
- Guidance dài thêm => prompt token tăng nhẹ, chi phí/độ trễ tăng chút.

## Work checklist

- [ ] Thêm `COMPARISON_STRUCTURE` (grammaticalRange, major) vào `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts`
- [ ] Cập nhật `docs/task1-error-taxonomy.md` (loại mới + severity + band anchor)
- [ ] Thêm 2 dòng overview-quality + body-grouping vào `TASK_1_FEEDBACK_GUIDANCE` (`grading-prompt-builder.ts:132-139`)
- [ ] Thêm tense rule "no time reference => present simple ok" vào single-timepoint branch
- [ ] Surface `paragraphFeedback` ra web results (apps/web)
- [ ] Verify `gpt-5.6-luna` khả dụng + JSON schema tương thích; set `OPENAI_MODEL_TASK1`
- [ ] Chạy lại calibration/benchmark, đo MAE với teacher-sample làm 1 case
- [ ] Regression: unit test grading Task 1 + schema validation vẫn pass

## Success metrics

- Chạy grading trên đúng bài student trong teacher-sample: hệ thống flag lỗi "who rather watching...than" với errorType=COMPARISON_STRUCTURE (không phải OTHER). (verify: đọc JSON errors)
- paragraphFeedback overview + body1/body2 hiển thị trên web results (verify: screenshot/DOM)
- Guidance khiến weakness nêu rõ "overview chưa foreground đặc điểm nổi bật" khi overview yếu (verify: output text)
- Không có TENSE error nào bị flag chỉ vì thiếu past trên chart không year (verify: JSON errors)
- Calibration MAE không tệ hơn baseline hiện tại (docs/system-architecture.md ghi MAE 0.72); mục tiêu <= baseline
- `pnpm --filter @writebuddy/api test` + typecheck pass

## Unresolved questions

- `gpt-5.6-luna` là model id thật trên endpoint đang dùng? Hỗ trợ JSON/structured output như gpt-4o-mini không? (chưa xác minh — chặn bước model)
- Có bộ teacher-sample nhiều bài hơn để calibration đủ mẫu, hay chỉ 1 bài này?
- Surface subCriteria (0-10) ra UI có nằm trong mong muốn không, hay chỉ paragraphFeedback?
