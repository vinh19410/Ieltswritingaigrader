---
phase: 3
title: "Strictness calibration and May 2023 descriptors"
status: pending
priority: P1
effort: 4h
dependencies: [1, 2]
---

# Phase 3: Strictness calibration and May 2023 descriptors

## Overview

Strictness band hiện thuần prompt-driven (scout xác nhận KHÔNG có server-side clamping — grading-band-scores.ts thuần trung bình 4 criterion). Prompt hiện có 3 điểm yếu:
1. `TASK_ACHIEVEMENT_DESCRIPTORS` (grading-prompt-builder.ts:12-18) + `TASK_RESPONSE_DESCRIPTORS` (L4-10) — nguồn canonical sẽ chốt ở Phase 1 bước 0 (có ≥2 biến thể wording chính thức đang lưu hành; bảng researcher gọi là "May-2023" nhưng phải verify). Cho đến khi chốt, mọi anchor/cap-row trong phase này là draft theo bảng researcher.
2. Cap duy nhất: 1 dòng chung L59 "Keep Task Response/Achievement at band 6 or below when key requirements are missing..." — không evidence-keyed, không phân biệt key areas vs areas of detail, không có hướng up-cap (overview clear → 7+).
3. L393 "Aim to surface up to 10 distinct, genuine error examples..." — cap cứng làm model dừng ở few errors (budget output thay vì exhaustive detection).

Phase này rewrite calibration: swap descriptor text theo nguồn canonical, cap-table evidence-keyed, boundary 6/7 anti-leniency, linking rule, norm+gate thay count-cap, TA/TR checklist sweeps.

## Requirements

- [x] Swap text 2 descriptor blocks TA/TR sang wording nguồn canonical (Phase 1 bước 0, band 4-9); CC/LR/GRA blocks UNTOUCHED
- [x] Align 3 descriptorAnchor cũ của TA taxonomy (MISSING_OVERVIEW, NO_KEY_FEATURE, DATA_INACCURACY) sang wording nguồn canonical — tránh mixed-version anchors trong cùng prompt (codes mới Phase 1/2 đã theo nguồn canonical)
- [x] SCORING_CALIBRATION_RULES: thay section cap TA/TR bằng evidence-keyed CAP TABLE (fenced block dưới); giữ nguyên cap rows CC/LR/GRA
- [x] Thay dòng L393 count-cap bằng band-tiered NORM + two-way GATE
- [x] Thêm TA sweep (Task 1) + TR sweep (Task 2) checklist vào prompt
- [x] 6/7 boundary anti-leniency rule + linking rule (error count ≠ band)
- [x] Prompt snapshot/assertion tests cập nhật; grep sạch old wording trong tests

## Architecture

Prompt-only change — không đổi code shape, không đổi schema, không đổi enforcement. Mọi thay đổi là const string trong `grading-prompt-builder.ts`. Thứ tự thông tin giữ nguyên (descriptors → calibration → error rules → taxonomy → task rules) để tránh diff nhiễu.

Cap-table semantics: best-fit descriptor model (researcher-ielts §3) — mỗi cap row yêu cầu (1) verbatim essay evidence quote, (2) scope classification (key areas vs areas of detail) TRƯỚC khi quyết band. NO_CAP row chống invent-flaw-to-cap.

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts` — L4-18 (2 descriptor blocks), L44-71 (SCORING_CALIBRATION_RULES section 3), L393 + L491 (cả 2 chỗ count-cap → norm+gate+sweeps)
- Modify: `apps/api/src/grading/grading.service.spec.ts` — cập nhật assertions theo norm wording mới: L201 `/up to 10 distinct, genuine error examples/`, L202 `/If the essay genuinely contains fewer than 10 real issues, return every genuine issue and STOP/`, L203 `/never invent, pad, or downgrade trivial stylistic choices into errors to reach a count/` (tinh thần anti-padding giữ trong two-way gate mới), L205 `/Identify all significant error categories found, with 1-2 examples each/` (liên quan câu L491 bị thay)
- Modify: `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts` — 3 descriptorAnchor cũ align theo nguồn canonical Phase 1
- Modify: `apps/api/src/ielts-writing-framework/task2-tr-error-taxonomy.ts` — verify anchors đã đúng nguồn canonical (Phase 2 đặt, double-check)
- Modify: `apps/api/src/grading/grading-prompt-builder.test.ts` — assertions theo wording mới
- Modify (nếu cần): `apps/api/src/ielts-writing-framework/task1-error-taxonomy.test.ts` — nếu test match anchor string cũ

## Implementation Steps

1. Dùng nguồn canonical đã chốt ở Phase 1 bước 0 (đối chiếu ielts.org PDF với bảng researcher; fallback sources đã wire) — KHÔNG quyết lại nguồn ở phase này. Trích verbatim Task 1 TA + Task 2 TR band 4-9 từ nguồn đó. Replace 2 block. Verify bằng diff: chỉ 2 block đổi, CC/LR/GRA byte-identical. Lưu ý: tồn tại ≥2 biến thể wording chính thức (biến thể ielts.org/IDP khớp code hiện tại vs biến thể ielts.com.au) — nếu nguồn canonical trùng wording code hiện tại thì descriptor swap có thể là no-op; khi đó vẫn giữ cap-table/anchors thống nhất theo nguồn, ghi nhận vào phase report.

2. Align 3 anchors cũ TA taxonomy (MISSING_OVERVIEW, NO_KEY_FEATURE, DATA_INACCURACY) + verify 8 anchors TR (Phase 2) — tất cả trích nguồn canonical.

3. Rewrite section 3 của SCORING_CALIBRATION_RULES (giữ rules 1,2,4,5,6 nguyên vẹn; rules CC/LR/GRA của section 3 giữ) — TA/TR caps thay bằng block sau (wording draft, giữ tiếng Anh):

```
3. EVIDENCE-KEYED CAP TABLE (Task Achievement / Task Response):
   Before assigning a Task Achievement (Task 1) or Task Response (Task 2) band, apply this cap
   table. A cap applies ONLY when BOTH hold: (1) you can quote the verbatim essay evidence that
   matches the descriptor flaw, and (2) you have classified the scope of the flaw as "key areas"
   or "areas of detail" BEFORE deciding the band.
   - Task 1: no overview present -> TA <= 5
   - Task 1: overview attempted but weak or incomplete -> TA <= 6
   - Task 1: overview clear (main trends, differences or stages) -> TA may reach 7+
   - Task 1: recounting of detail is mainly mechanical -> TA <= 5
   - Task 1: no data to support the description -> TA <= 5
   - Task 1: inaccurate or inappropriate material in key areas -> TA <= 5;
             inaccurate only in areas of detail -> TA <= 6
   - Task 2: main parts of the prompt incompletely addressed -> TR <= 5
   - Task 2: position not evident, or contradictory across the response -> TR <= 5
   - Task 2: conclusions unclear, unjustified or repetitive ALONE (position still evident) -> TR <= 6
   - Task 2: main ideas unsupported or underdeveloped -> TR <= 6
   - Task 2: over-generalisation only -> TR <= 7 (never cap below 7 for this flaw alone)
   - NO MATCH: no descriptor-matched flaw with verbatim evidence -> the cap is 9.
     Do NOT invent a flaw to apply a cap.
```

4. Thêm 6/7 boundary rule (mới, ngay sau cap table hoặc trong section KEY DIFFERENTIATORS):

```
   - BAND 6/7 BOUNDARY: band 7 requires all parts of the task addressed, a clear position
     developed throughout, and main ideas presented, extended and supported — EXCEPT the flaws
     band 7 itself tolerates (a tendency to over-generalise, supporting ideas that may lack
     focus, key features that could be more fully extended). Missing any non-tolerated positive
     feature places the criterion at band 6 or below, regardless of language quality.
   - ERROR COUNT LINKING: error COUNT alone never lowers a band — only descriptor-matching error
     SEVERITY does. A criterion band may not exceed the level implied by its own verified,
     descriptor-matched errors.
```

5. Thay CẢ HAI chỗ đếm cap cứng (chuỗi "up to 10" xuất hiện 2 nơi — grep trước khi sửa):

   - `grading-prompt-builder.ts:393`: "Aim to surface up to 10 distinct, genuine error examples..."
   - `grading-prompt-builder.ts:491`: "...with 1-2 examples each and up to 10 genuine inline error examples across the errors array..."

   bằng:

```
ERROR-SURFACING NORM AND GATE:
- Norm: a typical band 5-6.5 response contains 8-20 distinct, verifiable issues across the four
  criteria; a band 4-5 response often contains 3-7; a band 7+ response contains fewer but precise
  issues. Treat error-finding as exhaustive: report every issue you can verify with a verbatim
  excerpt from the response.
- Gate: never fabricate an issue to reach any count. Never omit a genuine, verifiable issue to
  stay below any count. If you cannot quote the verbatim evidence, the issue does not exist.
```

6. Thêm sweeps (Task 1 vào gần TASK_1_FEEDBACK_GUIDANCE / taxonomy block; Task 2 vào gần TASK_2_LOGIC_AND_SENTENCE_RULES / TR taxonomy block):

```
TASK ACHIEVEMENT SWEEP (Task 1) — answer each check explicitly against the response text;
report each failed check as an error with a verbatim excerpt:
(a) Is an overview present and supported by data?
(b) Are the key features of the visual selected and highlighted, not listed sequentially?
(c) Is every figure/claim verifiable against the given data?
(d) Are trends compared rather than recounted mechanically?
(e) Is the format continuous prose (no notes or bullet points)?

TASK RESPONSE SWEEP (Task 2) — answer each check explicitly against the response text;
report each failed check as an error with a verbatim excerpt:
(a) Are all parts of the question addressed?
(b) Is the question type handled correctly (opinion / discussion / problem-solution /
    advantage-disadvantage / double question)?
(c) Is the position clear in every paragraph and consistent with the conclusion?
(d) Is each main idea extended AND supported with relevant evidence or examples?
(e) Are all examples and details relevant to the question?
```

7. Cập nhật `grading-prompt-builder.test.ts`:
   - Replace mọi assertion trỏ old wording (grep: "no clear overview", "up to 10", "band 6 or below when key requirements") bằng assertions mới: cap-table markers ("EVIDENCE-KEYED CAP TABLE", "NO MATCH", "<= 5", "never cap below 7"), norm/gate markers ("8-20", "never fabricate", "never omit"), sweep markers ("TASK ACHIEVEMENT SWEEP", "TASK RESPONSE SWEEP"), boundary rule marker ("BAND 6/7 BOUNDARY")
   - Test task-agnostic guards: task1 prompt chứa TA sweep không chứa TR sweep; task2 ngược lại
   - Taxonomy render tests giữ (Phase 1/2) — anchor strings đổi ở bước 2 phải cập nhật test nếu chúng match literal

8. Chạy:
   ```
   cd apps/api && node --import tsx --test src/grading/grading-prompt-builder.test.ts src/ielts-writing-framework/task1-error-taxonomy.test.ts src/ielts-writing-framework/task2-tr-error-taxonomy.test.ts
   pnpm run typecheck
   ```
   Sau đó full `pnpm --filter @writebuddy/api test` (prompt wording có thể leak vào test khác — grep old wording toàn repo trước: `grep -rn "up to 10\|no clear overview" apps/api/src --include="*.ts"`).

9. Đo prompt length before/after (wc chars trên system prompt của 2 task) — ghi vào phase report để theo dõi token budget.

## Success Criteria

- [x] 2 descriptor blocks = nguồn canonical verbatim; CC/LR/GRA byte-identical (git diff chứng minh)
- [x] Cap table + NO_CAP row + boundary + linking rule hiện diện trong prompt, có test assertions
- [x] Count-cap L393 bị thay bằng norm + two-way gate; grep "up to 10" = 0 kết quả trong src
- [x] Sweeps TA/TR render đúng task; tests green; typecheck pass
- [x] Prompt length delta được ghi nhận (< ~2x ban đầu)

## Risk Assessment

| Risk | Observable signal | Pre-decided response |
|------|-------------------|----------------------|
| Descriptor-swap drift (đổi TA/TR text làm model đánh lại CC/LR/GRA khác đi) | Phase 4 A/B: other-criteria MAE ngoài ±0.1 | Git diff chứng minh CC/LR/GRA untouched; nếu vẫn drift → revert TOÀN BỘ cluster descriptor-captable-anchors về một trạng thái nhất quán (hoặc dùng lại nguyên bản cũ ở cả 3 chỗ, hoặc soften cap-table rows mà không đụng descriptors) — KHÔNG revert riêng descriptor swap vì sẽ tái tạo mixed-version anchors mâu thuẫn cap-table/anchors mới |
| Sycophancy padding (model bịa lỗi đạt norm 8-20) | Phase 4 FP-guard cases (band 7-8) xuất critical/major TA/TR errors bịa; eval hallucination | Giữ gate wording; chỉ hạ norm range nếu A/B chứng minh FP; KHÔNG bỏ gate một chiều |
| Band collapse (central tendency — mọi bài về 5-6) | Phase 4: band-6/7 distribution shift ≥10%; band 7+ biến mất trên guards | Revise norm wording + NO_CAP row nhấn mạnh hơn; nếu vẫn collapse → revisit anchor essays (đã liệt kê out-of-scope, cần user approval để mở) |
| Rejection rate tăng (norm ép output nhiều lỗi → schema/pipeline khó hơn) | Eval rejection rate >5% | Gate two-way + "report every genuine" giảm pressure; nếu vẫn spike → giảm upper bound norm (20→15) không bỏ structure |
| Over-strict ở boundary (B7 essay tốt bị hái lỗi nhỏ để cap 6) | FP guards band 7-8 fail; OVERGENERALIZATION bị lạm dụng | Boundary rule yêu cầu ALL positive features — nếu model vẫn penalize, siết bằng NO_MATCH row + FP guard fixture thêm case B7 có tendency over-generalise duy nhất → gold TR 7 |
| Prompt token cost tăng | wc chars bước 9; eval cost per call | Sweeps + cap table ~700 từ — chấp nhận; theo dõi trong Phase 4 cost report |
