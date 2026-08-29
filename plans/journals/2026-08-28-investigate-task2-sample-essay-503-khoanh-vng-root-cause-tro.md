---
title: Investigate task2 sample-essay 503 - khoanh vùng root cause trong planning
date: 2026-08-28
summary: "Reproduce 503 sample-essay trên prod VPS: chỉ task2 fail (12-14s), task1/guide/collocations 200; Render bị suspend toàn service; plan 4 phase tại plans/260828-2123"
---

# Investigate task2 sample-essay 503 - khoanh vùng root cause trong planning

## What happened
User báo GET /writing-questions/6a16a00148e1713b2ca3780c/sample-essay trả 503 {"ok":false,"message":"Sample essay generation failed"}. Trong phiên /ak:plan đã:
- Reproduce trên prod VPS https://api.writebuddy.io.vn: cả 2 câu hỏi task2 (…80c, …804) đều 503 sau 12-14s (có gọi AI thật rồi fail), trong khi task1 essay (…806), writing-guide và collocations của cùng câu hỏi đều 200 → provider DeepSeek khỏe, lỗi bị khoanh vùng vào task2 sample-essay generation/validate path.
- Phát hiện quan trọng: Render deploy (ielts-writing-ai-grader-api.onrender.com) bị SUSPEND toàn service ("Service Suspended by its owner", 503 HTML mọi route) — tách biệt với lỗi JSON; prod thật là VPS (docs/deployment-guide.md:210).
- Code path: writing-questions.controller.ts:86-100 catch-all → 503, chỉ console.error một dòng (không stack/cause); lỗi thật nằm trong Mongo ai_usage_logs.error (≤300 ký tự, sample-essay-framework.service.ts:279-300). Envelope {ok:false} đến từ global-exception-filter.ts.
- Giả thuyết xếp hạng: H1 (cao) validator/prompt task2 từ d90ba43 (template role selector + cohesion) loại hệ thống output mới sau 2 attempt; H2 (tb) dây chuyền từ db4da57 guide template-echo gate (guide regen → digest đổi → essay sourceHash stale → sóng regen, có thể kèm CAS race); H3 (thấp) template selector throw theo type đề; H4 provider outage — LOẠI.

## Decision
- Tạo plan plans/260828-2123-investigate-task2-sample-essay-503 (4 phase): baseline triage + xác nhận deployed version trên VPS → root cause bằng bằng chứng cứng (ai_usage_logs + local repro trên dev DB + prewarm sweep) → fix theo bảng quyết định H1/H2/H3 + nâng cấp controller logging (Logger + stack + cause, giữ nguyên contract 503) → verify prod/tests/docs/ops.
- Không đặt blockedBy cứng với plan 260827-2035-writing-guide-template-echo-guard (cùng câu hỏi …80c) vì điều tra đi độc lập; nếu H2 xác nhận sẽ đối chiếu phase 3 của plan đó.
- Constraints: không đổi contract public, không bump framework version chỉ để làm sạch cache, local repro chỉ trên dev DB.

## Next steps
- Phase 1-2 của plan: xác nhận commit đang chạy trên VPS, query ai_usage_logs cho 2 questionId, local repro ép regen trên dev.
- Chạy /ak:cook với plan này khi được duyệt.
- Operator quyết định số phận Render deploy (re-enable hay loại bỏ render.yaml + docs tham chiếu).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
