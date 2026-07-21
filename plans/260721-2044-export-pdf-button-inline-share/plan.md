---
title: "Export PDF button inline with Share"
description: "Đặt nút Export PDF ngang hàng với Share trên grading result top bar."
status: completed
priority: P2
effort: "15m"
tags: [web, grading, ui, layout]
created: 2026-07-21
---

# Export PDF button inline with Share

## Brainstorm contract

| Field | Value |
|-------|--------|
| **Outcome** | Nút Export PDF nằm cùng hàng ngang với nút Share (không còn block riêng bên dưới). |
| **Constraints** | Chỉ layout owner single-result top bar; Full Test giữ CTA gộp riêng; mobile stack gọn; không đổi visibility/API PDF. |
| **Non-goals** | Redesign Share dialog; đổi thứ tự Full Test header; server PDF; i18n copy mới. |
| **Acceptance** | (1) Khi cả Share + Export hiện: cùng 1 top bar, 2 nút ngang (sm+) hoặc stack (mobile). (2) Chỉ Export (không share): vẫn justify-end 1 hàng. (3) Chỉ Share: top bar như cũ. (4) Full Test export không regress. |

## Scout summary

- **Stack:** Vite/React web (`apps/web`), Tailwind + shadcn Button.
- **Touchpoints:**
  - `apps/web/src/app/components/GradingResults.tsx` — Share top bar rồi Export **riêng `space-y` bên dưới**.
  - `apps/web/src/app/components/grading-results-feedback-sections.tsx` — `ResultShareTopBar` (title + Share).
  - `apps/web/src/app/components/grading-result-export-button.tsx` — CTA Export (nhận `className`).
  - Full Test: export đã inline header với History/Retry — **không đụng**.
- **Pattern:** top bar `flex-col` → `sm:flex-row justify-between`; Share trigger `sm:w-auto`.

## Status

- Phase 01: completed
- Progress: 1/1

## Phases

1. [phase-01-inline-export-with-share.md](./phase-01-inline-export-with-share.md) — extend top bar + wire GradingResults ✅

## Dependencies

None (UI-only).

## Acceptance criteria (plan-level)

- [x] Single result: Export PDF ngang Share trên top bar
- [x] Export-only / Share-only edge cases vẫn đúng
- [x] Full Test layout không đổi
- [x] Typecheck / focused tests pass
