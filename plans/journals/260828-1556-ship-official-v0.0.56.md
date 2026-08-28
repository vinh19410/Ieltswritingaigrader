---
title: Ship develop → main — v0.0.56
date: 2026-08-28
summary: "Promote develop → main v0.0.56: writing-guide Task 2 template-echo guard (issue #248, PR #249) — trung hòa example values trong prompt, shared constants TASK2_TEMPLATE_EXAMPLE_VALUES / TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS, detector template_echo trong parseGeneratedWritingGuide để cache echo cũ tự vô hiệu mà không bump GUIDE_SCHEMA_VERSION (giữ ~744 cache healthy). Kèm NODE_ENV guard cho prewarm:writing-guide + baseline prevalence report. Validation: 1506/1506 fresh-run, typecheck 5/5, review 0 critical / 7 informational. Plan còn 2/3 phases — phase 3 operational cố ý để mở."
---

# Ship: develop → main — v0.0.56

**Date**: 2026-08-28 15:56
**Severity**: Medium
**Component**: apps/api writing-guide Task 2 prompt builder + shared parse path; apps/api prewarm:writing-guide CLI; guide cache read/regen lifecycle
**Status**: Resolved (ship chính thức, đóng issue #248; phase 3 của plan cố ý để mở)

---

## What Ships

Window 6 commits kể từ main, ship v0.0.56 chính thức (develop → main), đóng issue #248:

- **Template-echo guard cho writing-guide Task 2** (PR #249 merge vào develop) kèm plan/journal docs của guard.
- Một merge `origin/main` vào develop trước khi promote — đồng bộ history, không phải tính năng.

## The Brutal Truth: Root Cause

Task 2 writing-guide system prompt nhúng một JSON example với placeholder values "giống thật" (lifelike). Với prompt hard/open, model echo template gần như nguyên văn. Phần cay đắng nhất: không có gì crash — structural validators pass nó, hệ thống cache nó, rồi serve nó cho user như một guide chính thống. Một lỗi prompt engineering nằm im trong pipeline, được bọc trong validation và cache cho tới khi có ai đó để ý nội dung sai. Đây không phải bug một dòng — đây là lỗi thiết kế example trong prompt kết hợp với validator chỉ kiểm tra cấu trúc chứ không kiểm tra tính "được sinh riêng".

## Fix (option A+B — plan `plans/260827-2035-writing-guide-template-echo-guard/`)

- Trung hòa example values trong prompt: thay giá trị lifelike bằng position descriptors.
- Tách shared constants module: `TASK2_TEMPLATE_EXAMPLE_VALUES` (cho render) vs `TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS` (cho phát hiện echo từ cache cũ) — hai tập khác nhau vì hai mục đích khác nhau.
- Thêm `template_echo` detector vào shared parse path `parseGeneratedWritingGuide` — cache echo cũ tự vô hiệu lúc đọc và lazy-regen. **Cố tình KHÔNG bump `GUIDE_SCHEMA_VERSION`**: giữ nguyên ~744 cache healthy, tránh mass-regen đốt token. Ngưỡng được tune trên fixture thật của repo để tránh false-positive regen loop: full 3-anchor chain OR ≥2 hint fields OR (≥1 chain + ≥1 hint).
- Phase 3 step 1 cũng đã land: guard `NODE_ENV=production` cho CLI `prewarm:writing-guide` (mirror prewarm guard của learning-content), kèm commit baseline prevalence dry-run `plans/reports/prevalence-echo-baseline-20260827-220126.json`.

## Validation

- `pnpm test` fresh run: **1506/1506** pass (api 1124, web 254, contracts 128).
- Typecheck: 5/5 tasks, 0 lỗi (ép chạy lại tới khi sạch).
- Pre-landing review: **0 critical / 7 informational** — tất cả là trade-off được chấp nhận và ghi lại trong plan: FP risk của detector (kèm cam kết monitor `template_echo` 24–48h), style interpolation của prompt-builder, duplicated literal asserts, NODE_ENV cross-test mutation. Không cái nào bị bỏ ngầm.

## Decisions (khóa lại, đừng đảo ngược silently)

- Gate đặt trong shared parse path thay vì bump cache version — đây là quyết định dựa trên chi phí token; chỉ revisit khi dữ liệu prevalence nói khác, và lần revisit đó thuộc về user, không phải audit.
- Contracts change chỉ là comment — không đổi public shape nào.
- Plan giữ in-progress 2/3 phases: phase 3 (post-deploy dry-run delta, backfill, two-question verification, monitor 24–48h) là việc vận hành, cố ý để mở sau ship.

## Risks / Open Questions

- Detector false-positive trên guide hợp lệ "bệnh lý" → đốt 2 AI calls mỗi lần đọc; giảm nhẹ bằng ngưỡng đã tune + monitor 24–48h.
- Regen guide làm stale cache essay anh em (~2x token cascade) — đã chấp nhận trong cost model.
- Prewarm guard check `NODE_ENV` chứ không check DB target — chỉ advisory, khớp semantics hiện có.

AgentWiki publish skipped — file local là nguồn truth.

---
Status: DONE_WITH_CONCERNS
Summary: Ship v0.0.56 chính thức (develop → main) đóng issue #248 — template-echo guard chạy trong shared parse path, giữ nguyên GUIDE_SCHEMA_VERSION để bảo toàn ~744 cache, mọi ngưỡng FP đang chờ dữ liệu monitor 24–48h để phán quyết.
Concerns/Blockers: Phase 3 còn mở (dry-run delta, backfill, two-question verification, monitor 24–48h); cam kết theo dõi template_echo là điều kiện để đóng plan này.
