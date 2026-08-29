---
title: "investigate-task2-sample-essay-503"
description: "Điều tra và sửa lỗi 503 'Sample essay generation failed' trên GET /writing-questions/:id/sample-essay — chỉ task2 bị, task1/guide/collocations bình thường; nghi phạm chính là path validate/sample-template task2 essay (d90ba43) cộng hiệu ứng dây chuyền từ template-echo guide gate (db4da57)."
status: in-progress
priority: P1
effort: "~1.5d"
tags: [bugfix, investigation, api, writing-questions, sample-essay, task2]
blockedBy: []
blocks: []
created: 2026-08-28
---

# investigate-task2-sample-essay-503

## Overview

API production trả `503 {"ok":false,"message":"Sample essay generation failed"}` cho `GET /writing-questions/6a16a00148e1713b2ca3780c/sample-essay`. Điều tra trong phiên planning đã reproduce và khoanh vùng: **chỉ sample essay Task 2 bị lỗi** (cả 2 câu hỏi test đều 503), trong khi task1 essay, writing guide và collocations cùng câu hỏi đều 200 → provider AI khoẻ, lỗi nằm trong generation/validate path riêng của task2 essay. Plan này xác nhận root cause bằng bằng chứng cứng (ai_usage_logs + local repro + VPS logs), sửa đúng nguyên nhân, tăng khả năng quan sát lỗi, và xử lý các việc phát hiện kèm theo (Render service bị suspend).

## Bằng chứng đã thu thập trong phiên planning (2026-08-28)

### Ma trận reproduce trên production VPS `https://api.writebuddy.io.vn`

| Endpoint | Kết quả |
|---|---|
| `GET /health` | 200 — `{ok:true, mongo:"connected", uptime:18052}` (~5h từ lần restart 09:19 UTC) |
| `GET /writing-questions/6a16a00148e1713b2ca3780c/sample-essay` (task2, ID user báo) | **503** JSON trên, mất 14.4s |
| `GET /writing-questions/6a16a00148e1713b2ca37804/sample-essay` (task2, từng healthy) | **503** JSON trên, mất 12.2s |
| `GET /writing-questions/6a16a00148e1713b2ca37806/sample-essay` (task1) | 200 — trả sections |
| `GET /writing-questions/6a16a00148e1713b2ca3780c/writing-guide` | 200 |
| `GET /writing-questions/6a16a00148e1713b2ca3780c/collocations` | 200 |
| Render `ielts-writing-ai-grader-api.onrender.com` (mọi route) | 503 HTML "Service Suspended by its owner" — **toàn service bị suspend, tách biệt với lỗi JSON** |

Kết luận từ ma trận: thời gian response 12–14s chứng tỏ API có gọi AI thật rồi mới fail; provider khoé (guide/collocations/task1 đều chạy); lỗi bị khoanh vùng vào **task2 sample-essay generation path**.

### Bản đồ code path (file:line đã verify)

- Controller: `apps/api/src/writing-questions/writing-questions.controller.ts:86-100` — catch-all mọi non-`HttpException` → `503 "Sample essay generation failed"`; log bằng `console.error` **một dòng message, không stack, không cause**. Envelope `{ok:false,...}` đến từ `apps/api/src/global-exception-filter.ts:27-38` — khớp chính xác payload user báo.
- Lazy path: `apps/api/src/writing-questions/sample-essay.service.ts:24-58` — cache theo `IELTS_WRITING_FRAMEWORK_VERSION` (`2026-08-18-v1`) + `sourceHash` = digest(writingGuide) + digest(collocationSuggestions); cache miss → `generateOnDemand`; fallback legacy `question.sampleEssay` **chỉ cho task2** và chỉ khi legacy normalize được (dòng 41-55) — 2 câu hỏi lỗi đều KHÔNG rơi vào fallback → hoặc không có legacy essay, hoặc legacy không normalize được.
- Generation: `apps/api/src/writing-questions/sample-essay-framework.service.ts` — ensure deps guide+collocations (get-or-generate), gọi AI qua OpenAI SDK → DeepSeek `deepseek-v4-flash` (`learning-content-openai-runtime.ts`, env `LEARNING_CONTENT_MODEL` / `LEARNING_CONTENT_BASE_URL` / `LEARNING_CONTENT_API_KEY`); tối đa 2 attempt (initial + 1 repair) tại `apps/api/src/ielts-writing-framework/validated-writing-generation.ts:58-100`.
- Mỗi attempt được ghi vào Mongo `ai_usage_logs` (`sample-essay-framework.service.ts:279-300`) — field `error` (≤300 ký tự) **chứa message lỗi thật** kể cả khi API trả 503 chung chung cho client.
- Commit gần nhất chạm essay path: `d90ba43` (18/08) — task2 template role selector + yêu cầu cohesion + bump version `2026-08-18-v1` (ép toàn bộ cache task2 essay stale → regen lười hàng loạt).
- Commit `db4da57` (27/08, đã vào develop) — template-echo gate cho **writing guide** (file liên quan: `writing-guide-echo-detector.ts`, chỉ dùng trong guide parse path, không phải essay): guide task2 bị echo bị `$unset` và regen khi đọc → digest guide đổi → `sourceHash` essay lệch → **sóng regen essay task2**.

### Giả thuyết nguyên nhân (xếp hạng)

| # | Giả thuyết | Căn cứ | Độ tin |
|---|---|---|---|
| H1 | Validator/prompt task2 essay từ `d90ba43` (cohesion bắt buộc, template role, floor collocation) loại bỏ hệ thống mọi generation mới sau 2 attempt | Cả 2 task2 đều fail đều đặn trong 12-14s; đúng số attempt 2 × ~6s | **cao** |
| H2 | Hiệu ứng dây chuyền echo-gate `db4da57`: guide regen mới → essay anchor validation với guide mới fail, hoặc race CAS persist (`Question source changed during generation`) | Cùng câu hỏi `...80c` với plan echo-guard đang mở | trung bình |
| H3 | Task2 template selector throw với type đề cụ thể (two-part causes/problems/solutions của `...80c`) | `...804` là agree/disagree vẫn fail → selector throw toàn cục yếu hơn | thấp |
| H4 | Provider outage | **loại** — guide/collocations/task1 chạy cùng provider OK | đã loại |

### Cross-Plan Dependencies

| Rel | Plan | Ghi chú |
|---|---|---|
| Liên quan chặt | [`260827-2035-writing-guide-template-echo-guard`](../260827-2035-writing-guide-template-echo-guard/plan.md) (in-progress, phase 3 pending) | Cùng câu hỏi `...80c`. Echo gate của plan này có thể là kích hoạt sóng regen essay (H2). Nếu root cause xác nhận là H2, fix phụ thuộc/cập nhật plan đó (phase 3 backfill + xử lý cache phụ thuộc khi guide bị invalidate). Chưa đặt `blockedBy` cứng vì điều tra (phase 1-2) đi độc lập. |
| Bối cảnh | `260818-1230-task-2-sample-templates-and-cohesion` (completed) | Nguồn của validator/prompt task2 hiện tại (H1). |
| Ops | Render service suspended | Tách biệt với lỗi JSON; xử lý ở phase 4 (quyết định operator: bật lại hay loại bỏ Render deploy). |

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Xác nhận root cause bằng bằng chứng cứng (không đoán): log lỗi thật từ `ai_usage_logs` / VPS stdout / local repro | P1 |
| 2 | Sửa đúng nguyên nhân để mọi câu hỏi task2 sample essay generation thành công và cache lại | P1 |
| 3 | Lỗi generation không còn mù: log stack + cause ở controller, giữ nguyên contract 503 | P1 |
| 4 | Không tái phát: regression test cho path task2, cập nhật deployment-guide failure-mode, đối chiếu với plan echo-guard | P2 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Baseline triage & deployed-version verification](./phase-01-start.md) | Pending |
| 2 | [Phase 2: Confirm root cause with hard evidence](./phase-02-confirm-root-cause-evidence.md) | Pending |
| 3 | [Phase 3: Targeted fix & observability](./phase-03-targeted-fix-and-observability.md) | Pending |
| 4 | [Phase 4: Verify, tests, docs & ops](./phase-04-verify-tests-docs-ops.md) | Pending |

## Success Criteria

- [ ] Root cause được phát biểu đúng 1 câu kèm bằng chứng (log/DB/commit) — không còn "503 chung chung không rõ nguyên nhân".
- [ ] `GET /writing-questions/6a16a00148e1713b2ca3780c/sample-essay` và `...804` trên production trả 200; gọi lần 2 cache-hit <1s.
- [ ] Các câu hỏi task2 khác spot-check không còn 503 (sample ≥5 câu).
- [ ] Controller log đầy đủ stack + cause khi generation fail (kiểm được ở local repro).
- [ ] Regression test cho root cause đã fix; `pnpm --filter @writebuddy/api test` + typecheck xanh.
- [ ] `docs/deployment-guide.md` có row failure-mode mới nếu root cause là lớp lỗi mới.
- [ ] Render suspension được report kèm quyết định của operator (bật lại / loại bỏ deploy path).

## Constraints (locked during investigation)

- Không đổi contract public: body 503/200 và schema `sample-essay-contracts.ts` giữ nguyên trừ khi user duyệt.
- Không bump `IELTS_WRITING_FRAMEWORK_VERSION` chỉ để "làm sạch" cache — regen phải có mục tiêu (theo đúng nguyên tắc của plan echo-guard: tránh đốt token regen hàng loạt cache khoẻ).
- Không sửa `~/.claude/skills`; mọi thay đổi code nằm trong `apps/api` (và `packages/contracts` nếu cần).
- Bảo mật: không commit secret; khi dán log/DB vào report phải redact connection string/API key.

## Open Questions

- Production VPS đang chạy image/commit nào, có chứa `db4da57` chưa? (cần check trên VPS — phase 1)
- Render service bị suspend từ khi nào và chủ ý hay do billing/free-tier? (quyết định của operator — phase 4)

## Execution note (2026-08-28)

Root cause confirmed (see `../reports/sample-essay-503-evidence-20260828.md`): model overshoots the Task 2 word cap (`word_over_max`) and repair lacked measured counts — refined H1, not H2/H3. Fix shipped on branch `fix/task2-sample-essay-503`: generation-mode ceiling 340, enriched issue strings + quantitative repair guidance, controller Logger with stack+cause. Prod verify + Render/ops decisions remain (phase 4, operator-dependent).
