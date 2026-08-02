# Plan — Nâng target số lỗi/bài lên ~10 (soft target, chống bịa) + surface paragraphFeedback

- Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/115
- Branch: `feat/issue-115-error-target-10`
- Mode: beta (target `develop`)
- Route: feature
- Nguồn: `plans/reports/advise-260802-1653-raise-error-count-target-10.md` (đã reframing + red-team)
- Status: completed

## Outcome
Feedback chấm bài dày hơn (cảm nhận giá trị tăng) mà KHÔNG hy sinh độ tin cậy: nâng soft target liệt kê lỗi 4→~10/bài (Task 1 & 2 dùng chung prompt), và hiển thị `paragraphFeedback` (backend đã sinh sẵn) ra web results.

## Constraints
- Không bịa lỗi; giữ dedup (mỗi span 1 lần) + diversity cap (cấm 3+ cùng sub-type) tại `ERROR_QUALITY_RULES`.
- `instructorGuidance` + `ieltsSuggestion` giữ bắt buộc (đã có ở prompt + đã render web).
- Đồng nhất Task 1 & Task 2 (1 builder).

## Non-goals
- Không đổi model (giữ gpt-4o-mini).
- Không thêm `.min(10)` cứng vào schema errors (`grading-contracts.ts`).
- Không đụng logic band scoring.

## Files touched
- `apps/api/src/grading/grading-prompt-builder.ts` — 2 chỗ "at least 4" (dòng ~302, ~420) → soft target ~10 + câu chống bịa.
- `apps/api/src/grading/grading.service.spec.ts` — cập nhật assertion (TDD) từ "at least 4" → target ~10.
- `apps/web/src/app/components/GradingResults.tsx` — import + render `GradingParagraphFeedbackSection` (component đã tồn tại nhưng chưa wire = delivery gap).

## TDD steps
1. Sửa test `grading.service.spec.ts:198-199`: assert prompt chứa target ~10 + mệnh đề "return every genuine issue and STOP" / "never invent, pad" (RED).
2. Sửa 2 dòng prompt trong `grading-prompt-builder.ts` (GREEN).
3. Wire paragraph feedback section vào `GradingResults.tsx` (typecheck GREEN).
4. `pnpm --filter @writebuddy/api test` + typecheck (api + web) pass.

## Acceptance criteria
- [ ] Prompt (Task 1 & 2) yêu cầu target ~10 lỗi đa dạng + câu chống bịa; không còn "at least 4".
- [ ] Giữ nguyên `ERROR_QUALITY_RULES` (dedup + diversity cap).
- [ ] KHÔNG có `.min(10)` mới trong `grading-contracts.ts`.
- [ ] `paragraphFeedback` render trên web results (component wired).
- [ ] `pnpm --filter @writebuddy/api test` + typecheck pass.

## Red-team (từ report, đã xử lý)
- gpt-4o-mini có đạt ~10 lỗi band 5-6 ổn định? → soft target + spot-check thủ công; không hard-min nên bài giỏi không bị ép bịa.
- Token/độ trễ tăng nhẹ do prompt dài thêm vài chữ → chấp nhận.
- UI dài hơn khi có paragraphFeedback → section tự ẩn khi rỗng (`if (!feedback || length===0) return null`).

## Unresolved questions
- Bộ bài mẫu chuẩn (band thấp + cao) để regression thủ công chưa có sẵn trong repo → verify bằng test prompt-shape + typecheck; spot-check runtime để lần chạy thực tế sau.
