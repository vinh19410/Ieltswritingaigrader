---
title: "Official Ship: develop → main (v0.0.41)"
date: 2026-08-15
summary: "Ship v0.0.41 — 26 commits, 6 workstream (Task 2 logic essay-anchoring, Task 1 academic vocabulary, writing guide redesign, teacher scaffold + prewarm, lazy sample essay, script scrub + band cap). Merge conflict 3 file resolve bằng comm-subset check, 1015/1015 tests, 0 critical / 8 informational."
---

# Official Ship: develop → main (v0.0.41)

**Date**: 2026-08-15 09:00
**Severity**: Medium
**Component**: Grading (Task 1/Task 2 logic analysis, improved essay), Writing guide, Sample essay lazy-gen, Sanitizer
**Status**: Resolved — PR develop → main, linked issues #185, #191

---

## What Happened

Official ship WriteBuddy **v0.0.41** develop → main, PR target `main`, 26 commits, 83 files (+5933/-602). Product landed:

1. **Task 2 logic analysis essay-anchored** (develop PR #192, issue #189) — phân tích logic neo vào bài viết của learner: field mới `essayQuote`/`whatChanged`/`whyClearer`, so sánh chuỗi before/after, scrub quote degenerate (one-letter) lẫn paraphrased (không trích nguyên văn bài). Nằm ở grading module apps/api + contracts.
2. **Task 1 improved-essay academic report vocabulary** — hướng dẫn từ vựng report/selective, comparison language.
3. **Writing guide redesign** (#191, PR #193) — bỏ collocation nhúng trong body, bold main ideas, academic register hints.
4. **Writing-guide Task 2 teacher scaffold** — versioned cache + batch prewarm với pLimit concurrency.
5. **Lazy sample essay generation** — neo vào guide + collocations (`sample-essay-framework` service), optimistic-lock persist, source hash làm identity.
6. **Scrub script non-Vietnamese khỏi AI grading output** (sanitizer) + **cap subCriteria band 9.0** — hai cái này đã lên main một phần qua release 0.0.38/0.0.39 trước đó.

**Tests**: 1015/1015 pass (api 766 / web 144 / contracts 105), deploy-workflow validation pass.
**Review**: 0 critical, 8 informational.

---

## The Brutal Truth

Squash-release flow khiến MỖI lần ship develop→main đều conflict. Merge `origin/main` (release-squash `051367c4`, v0.0.39) vào develop (v0.0.40) conflict 3 file: `package.json`, `apps/api/package.json`, `grading-response-validation.test.ts`. Hai file package.json là conflict version cơ học (0.0.40 vs 0.0.39 → lấy 0.0.40). File test mới là chỗ nguy hiểm thật: hand-pick hunks trong test file 500+ dòng là chỗ regression trốn lặng lẽ — sai một hunk là mất coverage mà không ai biết.

May là không hand-merge mù: chạy comm check chứng minh thay đổi của main trên file test là **strict subset** của develop → lấy nguyên develop. 30 giây verification đổi lấy certainty. Không có check đó, đây là lần ship đầu tiên tôi tự tay làm rớt coverage.

Cú sốc thứ hai: `apps/web/package.json` vẫn đang 0.0.39 trong khi root/api đã 0.0.40 — version sync debt từ release trước không ai để ý. Lần này bump đồng bộ cả ba lên 0.0.41.

Và 8 informational findings không biến mất chỉ vì "không chặn ship" — TOCTOU, ESM-only dep, prompt-injection surface, unbounded concurrency đều là nợ thật.

---

## Technical Details

- **Version**: root + api `0.0.40` → `0.0.41`; web `0.0.39` → `0.0.41` (sync lag).
- **Merge commit** `85d5e2c7`: parents `35511e79` (develop) + `051367c4` (origin/main release-squash). Resolution lấy develop nguyên vẹn cho cả 3 file conflicted — verified bằng diff merge-vs-develop rỗng trên các file đó, hợp lệ vì version develop cao hơn và test changes của main là subset.
- **Review findings đáng nhớ** (informational, chưa fix):
  - **TOCTOU optimistic-lock**: filter thiếu anchor digests → check-then-act window giữa lúc đọc và persist lazy sample essay.
  - **`p-limit@^7.3.0` ESM-only**: yêu cầu Node >= 22.12 — deploy image phải khớp engine.
  - **Guide data do model sinh chèn vào prompt không fence** — prompt-injection surface từ chính output LLM.
  - **Public lazy-gen path không có process-wide concurrency cap** — self-DoS khả thi khi traffic đột biến.

---

## What We Tried

1. **Comm-subset check trước khi resolve test conflict** — chứng minh blob quan hệ main ⊂ develop thay vì đọc hunks tay. Thay thế cho hand-merge (bị loại vì rủi ro mất coverage thầm lặng).
2. **Took develop wholesale cho cả 3 conflicted file** sau khi verify — không blend hunks, dễ re-verify.
3. **Patch bump 0.0.40 → 0.0.41 thay vì minor** — solo project pre-1.0, nhất quán với precedent v0.0.36 (patch cho multi-feature release).

---

## Root Cause Analysis

- **Conflict là hệ quả cấu trúc của squash-release flow**: main nhận squash commit nên git mất shared history — những file cả hai bên chạm đều thành textual conflict dù nội dung có thể subset. Giá của lịch sử main sạch = thủ công resolve mỗi ship. Không phải bug, là trade-off đã chọn — nhưng mỗi conflicted file giờ bắt buộc phải có verification step.
- **Web version lag**: quy trình bump trước đây chỉ cover root + api, không check apps/web — debt tồn tại qua ít nhất 2 release trước khi bị bắt.

---

## Lessons Learned

- Conflicted **test file**: luôn comm-check quan hệ blob (subset/superset/disjoint) trước khi chọn side. Đọc hunks tay trong test file lớn là cách chắc nhất để mất coverage mà không hay.
- **ESM-only dependency** (p-limit v7): check Node engine ngay lúc add dep trong cook, không đợi lúc review ship.
- Squash-release flow: chấp nhận conflict định kỳ, nhưng "trông giống version của develop" không phải evidence — diff-hoặc-comm-check hoặc không merge.
- **Informational findings phải có nơi sống** (issue/backlog riêng) ngay trong ship session, không thì evaporate sau 2 release.

---

## Next Steps

- [ ] Merge PR → main, deploy, monitor: `essayQuote` anchoring compliance, lazy sample essay hit rate + 503 recurrence (xem `plans/reports/debug-260814-1032-sample-essay-503.md`).
- [ ] Backlog từ review: thêm anchor digests vào optimistic-lock filter, process-wide concurrency cap public lazy-gen, fence guide data trong prompt, xác nhận Node engine >= 22.12 trong deploy image.
- [ ] Mở rộng version bump checklist cover `apps/web/package.json` cho mọi release sau.
- [ ] Chạy batch prewarm writing-guide cache sau deploy để tránh cold-start regenerate.

---

*Authority: chronological work record only — not product/ADR authority.*

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
