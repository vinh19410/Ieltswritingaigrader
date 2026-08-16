## Branch

`develop`

## Plan summary

Sau khi submit official hiện 3 cột từ `lg` 1024, pane hướng dẫn ~22% (~180–263px trên iPad Mini/Air/Pro 11). `LabeledHint` giữ label `w-32 shrink-0` cạnh hint dài → text bị `overflow-hidden` cắt.

Fix: container query trên pane hướng dẫn. Stack label/hint khi pane < 272px. Desktop default 22% ≥1280 vẫn hàng ngang. Kéo hẹp pane → stack; kéo rộng → row. Không đổi ratio 22/56/22, layout helper, DeviceGuard, hay collocation panel.

Mode: FAST. Scope: HOLD. Kongming: GO approach B.

## Plan

- [plan.md](plans/260816-1957-wrap-ipad-writing-guide-labels/plan.md)
- [Phase 1 — container-query wrap](plans/260816-1957-wrap-ipad-writing-guide-labels/phase-01-start.md)
- [Phase 2 — tests + iPad QA](plans/260816-1957-wrap-ipad-writing-guide-labels/phase-02-tests-docs-and-ipad-qa.md)
- [Analysis](plans/260816-1957-wrap-ipad-writing-guide-labels/reports/analysis-ipad-writing-guide-wrap.md)

Brainstorm report: None found

Open questions: None

## Acceptance criteria

- [ ] Width 1024 / 1180 / 1194 official 3-col: mỗi `LabeledHint` + `IdeaChain` + "Hướng dẫn viết bài" + "Theo đề bài" hiện đủ, không clip
- [ ] Width 1280 / 1366 default 22%: vẫn hàng ngang
- [ ] Desktop kéo guide về `minSize` 15%: stack; kéo rộng: row
- [ ] Custom iPad (vẫn 22%): stack
- [ ] Task 2 "Câu 1 — Paraphrase đề" và Task 1 "Paraphrase đề" / "Định hướng" không clip
- [ ] `getEssaySubmissionLayout` / 22/56/22 / `minSize` không đổi
- [ ] Cook cả 2 phase trong một run / một PR

## Ready to review

Plan awaiting human review before cook.
