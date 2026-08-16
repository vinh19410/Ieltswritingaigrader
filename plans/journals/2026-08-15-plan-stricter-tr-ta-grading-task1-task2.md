---
title: Plan stricter TR/TA grading task1 task2
date: 2026-08-15
summary: "Hard-mode plan (4 phases) chấm gắt hơn TR/TA: taxonomy +6 TA / +8 TR codes, cap-table canonical descriptors, shadow-validation A/B; red team 15 findings applied; issue #197"
---

# Plan stricter TR/TA grading task1 task2

## What happened
- `/ak:plan --github --advice` cho task "[FEAT][ALL] Chủ động chấm gắt hơn, bắt nhiều lỗi hơn (TR, TA) ở task 1 và task 2".
- Research (2 researchers) + scout: TA taxonomy Task 1 chỉ 3 mã; Task 2 TR errors free-text (recall thấp); band cap duy nhất 1 dòng chung; eval có taskResponseMae nhưng gate chỉ overall; UI severity task-agnostic.
- Kongming (--advice) GO ở 2 checkpoint (solution design + red-team adjudication).
- Plan 4 phases: (1) +6 TA codes + severity decision table 3 chiều + descriptor source decision procedure; (2) +8 TR codes (gồm OTHER_TR) + enforcement TR-only + final-attempt degrade; (3) cap-table evidence-keyed + descriptor swap canonical + norm/gate thay "up to 10" (2 chỗ) + sweeps; (4) 12 planted-flaw fixtures band 5-8 + taskResponseMae gate + shadow enforcement check + A/B 5 metrics + landing 1 PR + monitoring 24h + baseline re-stamp.
- Red team 3 reviewers → 23 findings → dedup 15, accept 15 (2 Critical: eval bypass enforcement làm metric rejection vô nghĩa; descriptor 2 biến thể chính thức không contingency). Đã áp toàn bộ + whole-plan consistency sweep sạch.

## Decision
- Strictness = evidence-keyed descriptor caps (best-fit, không trừ điểm từng lỗi); error count không tự hạ band; cap yêu cầu verbatim evidence + phân loại key areas vs areas of detail.
- Task 2 enforcement TR-only structured (errorType bắt buộc chỉ cho taskResponse errors); OTHER_TR escape hatch; final-attempt degrade mirror sanitizer precedent.
- Descriptor canonical: ielts.org PDF (decision procedure ở Phase 1 bước 0, có fallbacks) — bảng researcher "May-2023" chỉ là draft vì 2 biến thể wording đang lưu hành.
- Cross-plan: plan này `blocks` 260723-1201 (writing-framework baseline phải re-stamp sau).
- Không làm: server-side band clamping, GT letter codes, anchor essays, verification pass thứ 2, UI changes.

## Next steps
- Review issue #197 (label `ready to review`) → duyệt plan → `/ak:cook plans/260815-2012-cham-gat-hon-tr-ta-bat-nhieu-loi-hon-task1-task2/plan.md`.
- Operator: chuẩn bị OPENAI key cho A/B Phase 4.
- User có thể phủ quyết từng red-team finding đã áp (bảng disposition trong plan.md).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
