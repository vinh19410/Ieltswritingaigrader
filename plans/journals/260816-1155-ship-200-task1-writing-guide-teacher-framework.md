---
title: Ship 200 task1 writing guide teacher framework
date: 2026-08-16
summary: "Ship beta issue #200 (branch feat/200-task1-writing-guide-teacher-framework, 6 commits): framework Task 1 4 dạng đề — 3 guide kinds t1-* + task1VisualType + GUIDE_SCHEMA_VERSION v2, collocation visualType-first serve-stale, 3 renderer views + <mark> highlight; doctrine intro DUNG 1 CAU sync 5 cho; 1134/1134 tests, typecheck 5/5, review 7/7 acceptance 0 critical; prewarm CLI chua chay (owner-approved) — guide sweep phai truoc sample-essay sweep."
---

# Ship 200 task1 writing guide teacher framework

## What happened

- Issue #200 ship beta (develop) qua vibe pipeline, branch `feat/200-task1-writing-guide-teacher-framework`, 6 commits:
  1. `feat(contracts)`: 3 task1 guide kinds (`t1-introduction`/`t1-overview`/`t1-body`) + `task1VisualType` enum + `GUIDE_SCHEMA_VERSION` → `2026-08-15-v2`.
  2. `feat(guide)`: task1 teacher scaffold prompt (per-type matrix 4 dạng đề, single-time-point guard, one-sentence paraphrase doctrine, rubric inject, word caps) + parity gate (4 kinds đúng thứ tự, titles trim+lowercase) + lenient multimodal image input.
  3. `feat(collocation)`: `COLLOCATION_PROMPT_VERSION` read gate + serve-stale + in-flight dedupe + visualType-first type-aware prompt (map/process/chart-fallback) + untrusted wrapping cả 2 nhánh; sample essay anchor `t1-*` kinds + `Promise.allSettled` error isolation (collocation fail không hủy essay); one-sentence intro doctrine sync rubric+validator+prompt+repair-prompt (+5th spot: rewrite hard limits); `IELTS_WRITING_FRAMEWORK_VERSION` → `2026-08-15-v1`.
  4. `feat(web)`: 3 renderer views + VN visualType badge (giữ generic fallback) + sample essay readOnly `<mark>` collocation highlight tooltip + filter cụm ≥2 từ + collocation/guide query invalidation sau fresh essay fetch.
  5. `fix(sample-essay)`: drop unparseable collocation anchors thay vì cast (code-review I-2).
- Validation: 880 API + 145 web + 109 contracts = 1134/1134 pass; typecheck 5/5 (cache-bypassed, tester độc lập verify); build pass; independent tester PASS; code-reviewer 7/7 acceptance criteria, 0 critical.

## Decision

- Deploy choreography: `GUIDE_SCHEMA_VERSION` bump 2 lần (v1 phase1, v2 phase2 cùng PR) — self-heal chống generic-at-new-version baking. Prewarm CLI cố ý KHÔNG chạy đến khi cả 3 API phase land (owner-approved). Guide sweep phải chạy TRƯỚC sample-essay sweep để collocation regen đọc guide visualType mới — race song song chấp nhận theo advisory GO 2026-08-15: chart-fallback mang cả static+trend registers nên fallback 2-way safe.
- Doctrine Task 1 intro = ĐÚNG 1 CÂU: sync 4 layer đã plan + 1 layer phát hiện lúc implement (grading-rewrite HARD STRUCTURE LIMITS — để 2 câu thì rewrite repair loop tự mâu thuẫn, đúng failure mode plan cảnh báo cho repair prompt). task2-prompt byte-identity snapshot regenerate đúng 1 line đó (4 variants, JSON field-diff verified).
- TDD surprise: convert grading-rewrite task1 fixture sang intro 1 câu break ÂM THẦM verbatim collocation count — "paid attention" (inflected) không match "pay attention to"; fixture phải giữ phrases verbatim trong đúng câu duy nhất đó.
- `describeWritingStructureRepairs` task param REQUIRED (no default) — compiler bắt future missed callers thay vì runtime.
- Review findings: I-2 (unparseable anchors crash trên garbage cache + failed regen — từng đánh bại error isolation) FIXED + tested. I-1 (parallel race stamp collocation version với fallback guidance) KHÔNG code-fix: plan-locked advisory-approved parallel design + mitigate bằng prewarm-order operator. kongming 3 checkpoint: GO, GO, CONCUR+GO.

## Next steps

- Operator, sau khi 3 API phase land: chạy prewarm — guide sweep TRƯỚC, sample-essay sweep SAU (CLI chưa chạy, owner-approved defer).
- Post-merge monitor collocation regen kết quả theo visualType mới.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
