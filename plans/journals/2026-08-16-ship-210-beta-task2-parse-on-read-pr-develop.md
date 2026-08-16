---
title: "Ship 210 beta task2 parse on read pr develop"
date: 2026-08-16
summary: "Ship beta issue #210 Task 2 thiếu Conclusion — parse-on-read guide/sample: helper isCachedWritingGuideCurrent re-parse cache 4+2 cửa (hit serve nguyên Mongo bytes, chips giữ nguyên), sample currentEntry normalize-only + legacy rethrow, fail-fast unsupported task trước AI call; merge collision #211/#209 land trước đúng hướng dẫn cross-plan; 940/940 API (16 test mới), typecheck 5/5, lint+build 8/8, root 0.0.46→0.0.47."
---

# Ship 210 beta task2 parse on read pr develop

## What happened

- Issue #210: Task 2 guide panel sống thiếu heading Conclusion (cache 3-part); sample 3-part current-hash 503 trước regen.
- Root cause: read/prewarm gates tin version stamp / sourceHash một mình — 4 cửa guide version-only + sample `currentEntry` hash-only; `toResponse` normalize TRƯỚC try/catch generate.
- Fix:
  1. Helper `isCachedWritingGuideCurrent` (`writing-guide-model-output.ts`) re-parse cache trên read — stringify→parse, không mutate cache; private `isFreshGuide` cho 4 cửa guide + 2 cửa learning-content sweep; hit serve nguyên Mongo bytes (collocation chips giữ nguyên).
  2. Sample `currentEntry` normalize-only (không `validateWritingStructure` — bài 4-part ngắn vẫn hit); legacy task2 chỉ serve khi `toResponse` OK, else rethrow lỗi generate.
- Code-review Important #1: doc task ngoài enum ('Task 2' casing) → gate reject nhưng generation parity skip non-enum → vòng lặp paid regen mỗi GET. Fix: fail-fast "unsupported task" trước mọi AI call trong `generateAndPersistGuideUncached`.

## Decision

- Collision bất ngờ: PR #211 (fix #209) land TRƯỚC dù plan định land sau. #209 bump `GUIDE_SCHEMA_VERSION` + `IELTS_WRITING_FRAMEWORK_VERSION` → `2026-08-16-v1` (ownership đúng plan) + thêm task1 fallback branch (firstCleanTask1Fallback + figure-lint) vào đúng catch block phase 2 sửa. Resolve merge: giữ nguyên task1 branch của #209 + task2 legacy wrap của plan này — đúng hướng dẫn cross-plan đã ghi trước.
- Sau bump của #209, cache cũ tự version-stale; parse-on-read là guarantee cho same-stamp dirty cache về sau (defense-in-depth + khóa lỗ hổng cấu trúc vĩnh viễn).
- Verify: 940/940 API tests (16 test mới: dirty-3-part regen, generic-1-section regen, casing miss + fail-fast, chips survive hit, prewarm failed/wouldGenerate, sample 3-part regen, short-4-part hit, legacy 3-part rethrow); typecheck 5/5; lint+build 8/8. Version root 0.0.46 → 0.0.47. Ship mode beta (PR → develop).

## Next steps

- Residual đã biết: GET đầu trên cache bẩn = 1–2 AI calls (guide regen đổi generatedAt → essay sourceHash đổi); FE staleTime 30 phút cần hard refresh.
- Post-deploy: verify DOM Conclusion dưới fold pane 22%.

## Câu hỏi chưa giải quyết

- Conclusion dưới fold pane 22% — cần confirm DOM render sau deploy (chưa verify được pre-merge).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
