---
title: "Plan: tạo lại learning content = regenerate cả 3 tab"
date: 2026-08-17
summary: "ak:plan --github --advice: 1 nút section G→C→E + force; issue #220 ready to review; kongming GO A+P2"
---

# Plan: tạo lại learning content = regenerate cả 3 tab

## What happened
- `/ak:plan --github --advice` cho request: phần "Nội dung học (cache)" khi tạo lại theo framework hiện tại thì regenerate cả 3 tab để data liên kết/đồng bộ (như yêu cầu #200).
- Scout + 2 researcher: 3 POST độc lập đã ship (#196/#218); essay 409 nếu G/C chưa current; `generateOnDemand` không force deps; throttle per-handler; repo không có proxy timeout.
- Kongming GO: A (client sequential 3 POST) + P2 (luôn force) + 1 nút section bỏ in-tab + hiện khi 3×current + stop/resume từ fail. CẤM mega-endpoint và essay-only.

## Decision
- Plan `plans/260817-1846-admin-linked-3-tab-regenerate-learning-content/` — web-only, 3 phase, issue #220 `ready to review`.
- Override 260815 chỉ cho action linked: UI được gửi `?force=true`. Giữ 1 surface/HTTP.
- Mode sau research = skip formal red-team (kongming: đủ trừ khi nở API/job).

## Next steps
- `/ak:cook plans/260817-1846-admin-linked-3-tab-regenerate-learning-content/plan.md`
- Truyền `--advice` nếu cook/ship để kongming review PR.

> Historical work record — not durable authority.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
