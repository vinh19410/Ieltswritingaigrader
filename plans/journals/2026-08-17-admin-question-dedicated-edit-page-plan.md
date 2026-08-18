---
title: Admin question dedicated edit page plan
date: 2026-08-17
summary: "Plan 260817-1012: Sửa → /admin/questions/$id + xem/sửa 3 cache đã generate. Red-team 14 accept. Issue #216."
---

# Admin question dedicated edit page plan

## What happened
`/ak:plan --github --advice` cho admin Sửa câu hỏi: redirect trang riêng, xem + sửa writing guide / collocations / bài mẫu đã generate.

Scout + 2 researcher + kongming GO. Plan 4 phase. Red-team 3 reviewer (15 finding). User apply accepted.

## Decision
- Create giữ Dialog. Edit = `/admin/questions/$questionId`.
- GET `:id` metadata + 3 GET + 3 PATCH. 0 AI. Stale-parseable = 200+`validity`.
- 260815 (#196) Phase 3 dialog superseded. Phase 2 = 3 POST only (amended).
- Accept CAS generate persist; reject skipLazyGen / 409 published.

## Next steps
`/ak:cook plans/260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content/plan.md --advice`

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
