---
title: "Plan: nút Re-generate learning content khi framework version đổi (issue #218)"
date: 2026-08-17
summary: "ak:plan --github --advice: web-only plan cho RegenerateSurfaceButton trên admin edit page, blockedBy #196 Phase 1-2, kongming GO 5/5"
---

# Plan: nút Re-generate learning content khi framework version đổi (issue #218)

## What happened
- `/ak:plan --github --advice` cho request VI: "khi đổi framework version thì hiển thị button re-generate ở admin question detail để tạo lại data theo framework mới".
- Scout (Explore agent) xác minh: 3 version constants (IELTS_WRITING_FRAMEWORK_VERSION / GUIDE_SCHEMA_VERSION / COLLOCATION_PROMPT_VERSION), admin GET surface đã tính `validity: current|stale|legacy`, essay storage là map keyed theo version → bump version = empty 404 (không phải stale banner).
- Phát hiện then chốt: plan `260815-0911` (issue #196, todo) Phase 2 đã thiết kế đúng 3 POST generate endpoint + `?force=`, và đã ghi rõ nút generate trên edit page là "follow-up" chưa có owner — plan mới chính là follow-up đó.
- Kongming checkpoint (--advice): GO 5/5 fork với 2 tinh chỉnh so với đề xuất ban đầu — guide/collocations KHÔNG hiện nút ở empty state (chỉ stale); thêm bước verify contracts từ code thật sau khi #196 merge.

## Decision
- Plan mới `260817-1408-admin-question-detail-regenerate-learning-content-on-framework-version-change`: **web-only**, `blockedBy` #196 Phase 1–2 (đã cập nhật bidirectional `blocks:` trong frontmatter 0911).
- Button semantics: POST generate **không force** (version-change = natural cache-miss; force là QC re-roll scope #196, không expose UI). Essay: stale/legacy/empty; guide/collocations: stale only; archived disabled. UX baseline: spinner + invalidate trên success VÀ error (precedent remove-watermark), không polling.
- Mode auto-detect: fast-equivalent (scope rõ, evidence đã có từ scout + red-team của #196); kongming thay red-team gate.

## Next steps
- Cook #196 Phase 1–2 trước (~1–1.5d) để unblock, rồi `/ak:cook plans/260817-1408-.../plan.md`.
- Issue #218 (label `ready to review`) mang open question: có đẩy nhanh #196 không.
- User chọn kết thúc phiên ở Post-Plan Handoff.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
