## Branch

`develop`

## Plan

- [plan.md](plans/260816-2032-task-2-missing-conclusion/plan.md)
- [Phase 1 — Guide parse-on-read](plans/260816-2032-task-2-missing-conclusion/phase-01-start.md)
- [Phase 2 — Sample public parse-on-read](plans/260816-2032-task-2-missing-conclusion/phase-02-sample-public-parse-on-read.md)

Brainstorm report: None found

## Summary

Task 2 trên submit (Hướng dẫn viết / bài mẫu) phải có **Introduction + Body 1 + Body 2 + Conclusion**. Screenshot live thiếu Conclusion.

Generate path **đã** khóa 4 phần (`hasTask2Framework`, `SAMPLE_SECTION_IDS.task2`). Leak = **read/prewarm** serve cache khi `version === GUIDE_SCHEMA_VERSION` / hash-only, không re-check cấu trúc. FE `AIGuide` render `sections` as-is — không có `kind: conclusion` thì không có heading Conclusion.

Fix: parse-on-read. Cache lệch = miss + regen. **Không** bump `GUIDE_SCHEMA_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION` (plan Task 1 overview `260816-2012` / issue #209 sở hữu bump `2026-08-16-v1`). PR riêng, land trước #209.

## Design

1. Guide: helper `isCachedWritingGuideCurrent` cạnh parser. `task` ∉ `{task1,task2}` hoặc stringify throw = miss. Bốn cửa GET/prewarm cùng predicate. Hit = byte Mongo gốc.
2. Sample public: `currentEntry` chỉ `normalizeSampleEssaySections` (đủ 4 id + non-empty). Không kéo `validateWritingStructure` lên mọi GET (tránh fleet-regen bài 4 đoạn hơi ngắn).
3. Legacy sample chỉ khi normalize OK; 3-part không 503 trước regen.

## Acceptance criteria

- [ ] GET/prewarm Task 2 cache thiếu `kind: conclusion` + stamp hiện tại → regen, không serve 3 khối
- [ ] `task: 'Task 2'` + 3-part → miss
- [ ] Sample 3-part current-version gọi `generateOnDemand`, không 503 sớm
- [ ] Sample 4-part dưới word floor vẫn hit
- [ ] Invert test `writing-guide.service.test.ts` không còn lock serve generic 1-section
- [ ] Hai hằng version byte-unchanged (`2026-08-15-v2` / `2026-08-15-v1`)
- [ ] `pnpm --filter @writebuddy/api test` các file trong phase xanh

## Out of scope

FE chèn heading Conclusion / đổi staleTime / rewrite / admin / trừ TR vì thiếu conclusion / conclusion Task 1 / bump version.

## Residual

- FE guide `staleTime` 30 phút — hard refresh sau deploy.
- Conclusion dưới fold trên pane 22% **không** thuộc plan này — verify DOM sau cook.
- GET đầu trên cache bẩn = 1–2 AI (guide rồi sample).

## Open questions

None.

## Research / review

- [Surfaces](plans/reports/researcher-2026-08-16-task2-missing-conclusion-surfaces.md)
- [IELTS conventions](plans/reports/researcher-2026-08-16-task2-conclusion-ielts-conventions.md)
- Red-team 2026-08-16: 8 accepted (gate `task`, stringify catch, sample normalize-only, collision note), 9 rejected

## Ready

ready to review — cook: `/ak:cook plans/260816-2032-task-2-missing-conclusion/plan.md --advice`
