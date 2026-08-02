# Advise — Nâng target số lỗi mỗi bài lên ~10 (soft target)

- Date: 2026-08-02
- Input (raw prompt): "số lượng bắt lỗi còn quá ít, thêm quy định mỗi bài (nếu khả thi) bắt/liệt kê ít nhất 10 trường hợp lỗi"
- Flags: `--github` (không có issue nguồn → tạo issue mới)

## Reframing (user-confirmed)

**Vấn đề (gốc):** Không phải AI chấm sai — mà học viên **cảm nhận feedback quá mỏng**, thấy ít giá trị so kỳ vọng/đối thủ. Ngưỡng hiện tại "≥4 lỗi" (`grading-prompt-builder.ts:299`) đặt quá thấp.

**Requirements (verifiable):**
1. Nâng target lượng lỗi liệt kê lên **~10/bài khi khả thi**, áp cả Task 1 & Task 2 (prompt-builder dùng chung).
2. Target **MỀM**: bài <10 lỗi thật → liệt kê hết rồi DỪNG. Tuyệt đối không bịa, không hạ chuẩn nhặt lỗi vụn.
3. Giữ nguyên dedup (mỗi span 1 lần) + cấm 3+ lỗi cùng sub-type/tiêu chí.
4. Surface `paragraphFeedback` đang ẩn khỏi UI.
5. Mỗi lỗi giữ/đào sâu `instructorGuidance` + `ieltsSuggestion`.

**Goals:** Feedback dày hơn (cảm nhận giá trị tăng) mà KHÔNG hy sinh độ tin cậy.

**Non-goals:** Không đổi model. Không thêm `.min(10)` schema cứng. Không đụng logic band scoring.

**Constraints:** Không bịa lỗi; giữ dedup + diversity cap; đồng nhất 2 task.

## Verify vs believe

VERIFIED (đọc source):
- Ngưỡng hiện tại = "at least 4 total inline error examples ... nếu <4 issue thật thì trả hết, không bịa": `grading-prompt-builder.ts:299`.
- ERROR_QUALITY_RULES (dedup + diversity + mandatory guidance): `grading-prompt-builder.ts:73-87`. Cấm 3+ cùng sub-type: dòng 78-82.
- Schema error Zod: `packages/contracts/src/grading-contracts.ts:95-114` (`grammarErrorExampleSchema`, `grammarErrorSchema`). Có thể có `.min` quanh dòng 215 — KHÔNG đụng.
- Dedup runtime: `grading-error-normalization.ts:41-86` (giữ severity cao nhất).
- Model default gpt-4o-mini: `grading-openai-runtime.ts`.
- Report trước (`advise-260802-1518-task1-grading-vs-teacher.md`) đã note paragraphFeedback bị ẩn khỏi UI = delivery gap.

BELIEVE (chưa chạy grading thật đo lại):
- 10 lỗi đa dạng khả thi cho đa số bài band ≤6.5 (4 tiêu chí × nhiều sub-type). Bài band ≥7.5 thường <10 lỗi thật → guard mềm kích hoạt.
- gpt-4o-mini có xu hướng "dừng sớm" khi gặp lệnh "at least N"; nâng N + đổi cách diễn đạt (target + lý do) cải thiện recall mà không cần đổi model.

## Verdict

Yêu cầu **hợp lý nhưng nếu triển khai ngây thơ (ép floor cứng) sẽ phản tác dụng**. Gốc là cảm nhận giá trị, không phải recall sai — nên "10" phải là **target mềm có phanh chống bịa**, không phải điều kiện reject. Đòn bẩy rẻ + an toàn nhất KHÔNG nằm ở con số: **surface paragraphFeedback đang ẩn** cho cảm giác "dày" tức thì mà không rủi ro. Nâng số lỗi là bổ sung, không phải lõi. Rủi ro chết người duy nhất: AI bịa lỗi giả trên bài giỏi → mất niềm tin, đúng thứ đang cần cứu.

## What to do (ordered — effort-to-impact)

1. **Surface `paragraphFeedback` ra UI (apps/web)** — rẻ nhất, impact cảm nhận cao nhất, 0 rủi ro bịa. Backend đã sinh sẵn. Làm trước.
2. **Sửa dòng 299 prompt-builder** thành target mềm ~10 kèm phanh chống bịa. Đề xuất câu chữ:
   > "Aim to surface up to 10 distinct, genuine error examples across errors[].examples to give the learner substantial feedback. If the essay genuinely contains fewer than 10 real issues, return every genuine issue and STOP — never invent, pad, or downgrade trivial stylistic choices into errors to reach a count. Quality and accuracy outrank quantity."
3. **Giữ nguyên ERROR_QUALITY_RULES (73-87).** Diversity cap "no 3+ same sub-type" giờ thành bạn: ép 10 lỗi phải trải đều sub-type → chất lượng cao hơn, chống 10 lỗi tense trùng lặp.
4. **Guidance depth:** xác nhận `instructorGuidance` + `ieltsSuggestion` bắt buộc cho MỌI lỗi (đã có ở dòng 84-86). Nếu web chưa hiện 2 field này → surface luôn.
5. **Regression sau đổi prompt:** chạy grading trên 1-2 bài mẫu (1 band thấp, 1 band cao) đo: bài thấp có tiến gần 10 lỗi đa dạng không; bài cao có bị bịa không.

## What NOT to do

- **KHÔNG** thêm `.min(10)` vào schema errors → sẽ reject bài giỏi hợp lệ, ép model bịa để pass. Chống chỉ định trực tiếp với guard mềm đã chốt.
- **KHÔNG** hạ/bỏ dedup hay diversity cap để "đủ số" → sinh lỗi trùng, nhặt vụn.
- **KHÔNG** đổi model trong scope này (user đã loại).
- **KHÔNG** đặt cùng 1 con số cứng mà bỏ chữ "genuine/khi khả thi" → mất phanh.
- **KHÔNG** hiểu "10 lỗi" = 10 câu bị gạch đỏ trên bài band 8 → phản cảm, sai thông điệp band.

## Better / more efficient

- Đòn bẩy #1 (surface paragraphFeedback) cho "cảm giác dày" mà **không cần chạm con số lỗi** — rẻ, an toàn, nên tách làm bước 1 độc lập.
- Nếu vẫn lo bài giỏi trông "thiếu": thêm mục **"Điểm có thể nâng band" (suggestions, KHÔNG gắn mác lỗi)** — làm feedback dày mà trung thực. Đây là option user chưa chọn nhưng đáng cân nhắc nếu #1+#2 chưa đủ.
- Đo trước khi tăng thêm: có thể chỉ #1 đã giải quyết "chê ít giá trị"; đừng over-engineer con số.

## My take & route

Nền tảng tốt (theo report trước). Route:
1. (Frontend) Surface paragraphFeedback + 2 field guidance/suggestion ra web results.
2. (Prompt) Đổi dòng 299 sang target mềm ~10 + câu chống bịa; giữ 73-87.
3. (Verify) Chạy 2 bài mẫu (thấp/cao), đọc JSON errors: bài thấp ~≥8-10 lỗi đa dạng, bài cao KHÔNG có lỗi bịa.
4. (Test) `pnpm --filter @writebuddy/api test` + typecheck pass; schema validation không đổi.
Nếu sau #1+#2 học viên vẫn chê mỏng → mới thêm mục "gợi ý nâng band".

## Benefits

- Feedback dày hơn ngay (paragraph-level + 10 lỗi khi khả thi) → cảm nhận giá trị tăng.
- Không đánh đổi niềm tin: bài giỏi không bị bịa lỗi.
- Diversity cap biến ép-số thành ép-đa-dạng → chất lượng lỗi cao hơn.
- Đổi 1 dòng prompt + frontend display; không phá schema, không đổi model, low risk.

## Trade-offs

- Prompt dài thêm vài dòng → token/chi phí/độ trễ tăng nhẹ.
- Nâng target 4→10 với gpt-4o-mini: bài trung bình có thể sinh lỗi biên (borderline) nhiều hơn → cần verify không phải nhặt vụn.
- Surface paragraphFeedback → output UI dài hơn, cần thiết kế hiển thị gọn (accordion/tab).
- "Soft target" khó đo tuyệt đối "khả thi" → dựa vào câu chống bịa + spot-check thủ công, không có glate tự động 100%.

## Work checklist

- [ ] Surface `paragraphFeedback` (+ `instructorGuidance`, `ieltsSuggestion` nếu chưa hiện) ra web results (`apps/web`)
- [ ] Sửa `grading-prompt-builder.ts:299`: "at least 4" → target mềm ~10 + câu chống bịa (giữ mệnh đề "genuine / không bịa")
- [ ] Giữ nguyên ERROR_QUALITY_RULES dòng 73-87 (dedup + diversity cap)
- [ ] Xác nhận KHÔNG thêm `.min(10)` vào `grading-contracts.ts` (~dòng 215)
- [ ] Chạy grading 2 bài mẫu (1 band thấp, 1 band cao), đọc JSON errors
- [ ] `pnpm --filter @writebuddy/api test` + typecheck pass
- [ ] (Optional) Thêm mục "gợi ý nâng band" nếu #1+#2 chưa đủ dày

## Success metrics

- Bài band thấp (nhiều lỗi thật): grading trả ≥8-10 lỗi đa dạng sub-type (verify: đếm JSON `errors[].examples`, kiểm sub-type spread).
- Bài band cao (ít lỗi thật): số lỗi = số issue thật, KHÔNG có lỗi bịa/nhặt vụn (verify: đọc từng error, đối chiếu bài).
- Không lỗi nào trùng span (dedup giữ nguyên) và không 3+ cùng sub-type/tiêu chí (verify: JSON).
- `paragraphFeedback` (+ guidance/suggestion) hiển thị trên web results (verify: DOM/screenshot).
- `pnpm --filter @writebuddy/api test` + typecheck: pass.

## Unresolved questions

- gpt-4o-mini có ổn định đạt ~10 lỗi đa dạng trên bài band 5-6 không, hay cần few-shot ví dụ? (chỉ biết sau khi chạy thử — nếu recall vẫn yếu, cân nhắc option "tăng recall/model" user đã tạm loại).
- Web hiện đã render `instructorGuidance`/`ieltsSuggestion` chưa, hay chỉ text+correction? (cần scout apps/web trước khi implement bước 1).
- Có bộ bài mẫu chuẩn (band thấp + cao) để regression, hay tự soạn?
