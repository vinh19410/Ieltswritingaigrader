---
title: "Chấm gắt hơn TR/TA — bắt nhiều lỗi hơn Task 1 & Task 2"
description: "Tăng strictness AI grader: mở rộng TA taxonomy Task 1 (+6 codes), thêm TR taxonomy + enforcement Task 2 (+8 codes gồm OTHER_TR), cap-table theo nguồn canonical descriptors (verify Phase 1 bước 0), norm/gate bắt lỗi, eval fixtures + A/B verification"
status: completed
priority: P1
effort: 18h
tags: [grading, prompt, taxonomy, task1, task2, tr, ta, eval]
created: 2026-08-15
blockedBy: []
blocks: [260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework]
---

# Chấm gắt hơn TR/TA — bắt nhiều lỗi hơn Task 1 & Task 2

## Overview

AI grader hiện bỏ sót nhiều lỗi TA (Task 1) / TR (Task 2): TA taxonomy chỉ có 3 codes (không có code cho mechanical recount, no data support, weak overview, format, irrelevant detail → model không biết tìm); Task 2 taskResponse errors là free-text (nguyên nhân recall thấp). Band cap duy nhất là 1 dòng chung "band 6 or below when key requirements missing" — không evidence-keyed, không phân biệt key areas vs areas of detail. Descriptor text trong prompt có thể lệch biến thể mới nhất (tồn tại ≥2 biến thể wording chính thức — verify ở Phase 1 bước 0).

Giải pháp (locked với advisory supervisor): mở rộng taxonomy 2 task + structured enforcement Task 2 (TR-only) + cap-table evidence-keyed theo nguồn canonical descriptors + band-tiered error norm với two-way gate + eval verification qua planted-flaw fixtures và live A/B.

## Scope Challenge (HOLD — giữ full scope)

- User yêu cầu mode HARD, chấm gắt hơn + bắt nhiều lỗi hơn ở cả 2 task → đủ 4 phases, không cut.
- Out of scope (không làm, ghi nhận rõ): server-side deterministic band clamping; GT letter tone/purpose codes; few-shot anchor essays (revisit nếu A/B cho thấy collapse); second verification model pass; UI changes; rewrite prompt behavior changes; CC/LR/GRA descriptor text changes.
- Anti-goal: strict ≠ harsh — bắt nhiều lỗi nhưng không fabricate, không band collapse.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Task 1 bắt được 6 lớp lỗi TA mới (taxonomy-driven, prompt tự render) | P1 |
| 2 | Task 2 TR errors structured: 8 codes (7 lớp TR + OTHER_TR escape hatch) + server enforcement (errorType bắt buộc cho taskResponse) + final-attempt degrade | P1 |
| 3 | Band TA/TR bị cap theo bằng chứng descriptor (nguồn canonical verify bước 0 Phase 1), chống leniency ở ranh giới 6/7, không collapse | P1 |
| 4 | Chứng minh bằng eval: planted-flaw detection ≥90%, A/B metrics đạt (kể cả would-be rejection qua shadow validation), không regress other criteria | P1 |

## Phases

| # | Phase | Status | Effort | Depends on |
|---|-------|--------|--------|------------|
| 1 | [Task 1 TA taxonomy expansion](./phase-01-start.md) | Pending | 2h | — |
| 2 | [Task 2 TR taxonomy and enforcement](./phase-02-task-2-tr-taxonomy-and-enforcement.md) | Pending | 4h | 1 |
| 3 | [Strictness calibration and May 2023 descriptors](./phase-03-strictness-calibration-and-may-2023-descriptors.md) | Pending | 4h | 1, 2 |
| 4 | [Eval fixtures, gates and A/B verification](./phase-04-eval-fixtures-gates-and-ab-verification.md) | Pending | 8h | 1, 2, 3 |

## Acceptance Criteria

- [ ] Unit tests: taxonomy tests (Task 1 23 codes / Task 2 TR 8 codes) green; prompt-builder tests (per-task taxonomy block render, task isolation, KHÔNG còn "optional for Task 2" errorType); normalization per-task derivation; validation task2 enforcement accept/reject + final-attempt degrade; contracts build pass.
- [ ] Prompt snapshot: `grading-prompt-builder.test.ts` assertions cập nhật theo wording mới; `grading.service.spec.ts` "up to 10" assertion cập nhật (cả 2 chỗ trong prompt builder: L393 + L491); `grading-rewrite-prompt-builder.task2-prompt-snapshot.json` KHÔNG đổi (rewrite prompt không tiêu thụ errors[]) — chỉ regen nếu test fail với nguyên nhân đã trace.
- [ ] Backward-compat: legacy stored grading results (Task 2 errors không có errorType/severity) vẫn parse (schema giữ optional — `grammarErrorExampleSchema`) và render (UI soft-parse undefined → badge-less, verified `essay-annotation-view.tsx`).
- [ ] A/B success metrics (operator-run, cần OPENAI key, trên corpus gộp before/after dùng chung 1 file):
  - [ ] TA/TR per-criterion MAE ≤ 0.3 hoặc improved so với before
  - [ ] Planted-flaw detection ≥ 90% precision-weighted (recall trên taxonomy-vocab tags + FP-guard essays band 7-8 không bị gán critical/major TA/TR error bịa)
  - [ ] Other-criteria MAE (CC/LR/GRA) trong ±0.1
  - [ ] Would-be rejection rate (shadow enforcement trên eval output) ≤ 5%, không spike so với before; final-attempt degrade rate < 1%
  - [ ] Band-6/7 distribution shift < 10% trên fixture corpus (anti-collapse); nonStopFinishRate không tăng
- [ ] Writing-framework regression gate thêm `taskResponseMae` (lower-is-better); fixtures mới gate-eligible (expectations + provenance triple CHỈ ở mirror `writing-framework-cases.json`; baseline file + ab-corpus giữ run-input shape); baseline re-stamp sau khi prompt mới land (đúng thứ tự A/B pass → re-stamp → mirror corpus → gate).
- [ ] Landing safety: Phase 1-3 land như một PR sau A/B pass; post-deploy 24h ai_usage_log monitoring với abort threshold + revert procedure.
- [ ] Cross-plan: plan `260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework` được thông báo phải re-stamp writing-framework baseline sau khi plan này land (xem frontmatter `blocks`).

## Risks

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Band collapse / central tendency (score bị nén, band 7 biến mất) | Medium | High | Linking rule "error count alone never lowers a band"; A/B metric distribution shift <10%; FP guards band 7-8 |
| Sycophancy padding (model bịa lỗi để đạt norm 8-20) | Medium | High | Two-way gate + verbatim-excerpt evidence; FP-guard fixtures; quote-alignment đã có server-side |
| Rejection rate spike do task2 enforcement mới | Medium | Medium | Retry loop đã tồn tại; A/B theo dõi rejection; fix prompt clarity trước, không weaken enforcement |
| Descriptor swap gây drift toàn criteria | Low | High | CC/LR/GRA descriptor blocks UNTOUCHED (verify bằng git diff); other-criteria MAE gate ±0.1 |
| Prompt length / token budget tăng | Medium | Low | Taxonomy render sẵn có; sweeps giữ 5 mục; đo prompt length before/after |
| Soft file overlap với plan pending 260727-0848 (taxonomy + enforcement files) | Medium | Medium | Phases sequential trong plan này; landing plan kia phải rebase trên taxonomy mới |
| Invalidates baseline regression của 260723-1201 | Certain | Medium | `blocks` frontmatter + prose note; re-stamp procedure trong Phase 4 |

## Red Team Review

### Session — 2026-08-15
**Reviewers:** 3 (Security Adversary / Failure Mode Analyst / Assumption Destroyer) — raw findings 23, dedup → 15, tất cả qua evidence filter (file:line), adjudication Accept 15 / Reject 0. Advisory supervisor (kongming) xác nhận go trên toàn bộ adjudication.
**Severity breakdown:** 2 Critical, 7 High, 6 Medium.
**Lưu ý quy trình:** phiên chạy tự chủ nên các finding được áp dụng trực tiếp (kèm bảng disposition này để user phủ quyết sau); mọi edit đều reversible trong plan files.

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Eval harness bypass enforcement (zod-only, call-grading-model.ts:137) → metric rejection vô nghĩa | Critical | Accept | Phase 4 (shadow enforcement check 3a) |
| 2 | Prompt tự mâu thuẫn sau Phase 2: template L465-466 "optional for Task 2" + rule L492 + routing L388-392 + test assert L135-139 ngoài Modify list | High | Accept | Phase 2 (Requirements, Related Files, step 3, tests) |
| 3 | Không salvage path final-attempt: reject → 2 attempts giống hệt → 500 + double cost | High | Accept | Phase 2 (final-attempt degrade mirror sanitizer, step 6 + tests) |
| 4 | Deploy window: Phase 2 land trước A/B, không cơ chế phát hiện (deploy-api.yml auto-deploy) | High | Accept | Phase 4 (landing strategy 1 PR + monitoring 24h + revert) |
| 5 | Gate filter theo expectations + provenance triple — fixture shape kế hoạch bị loại khỏi gate hoặc loader fail | High | Accept | Phase 4 (gate-eligible shape + test đếm 17 cases) |
| 6 | caseSetHash coupling: thiếu mirror writing-framework-cases.json → gate đỏ vĩnh viễn | High | Accept | Phase 4 (mirror invariant + candidate rerun) |
| 7 | Descriptor 2 biến thể chính thức; plan gate 1 URL không contingency; 1 anchor không verbatim | High | Accept | Phase 1 (bước 0 decision procedure + fallback sources + verbatim invariant) |
| 8 | Task 2 TR taxonomy thiếu escape hatch (Task 1 có OTHER) | High | Accept | Phase 2 (OTHER_TR low, membership check) |
| 9 | Cap-table/severity tự mâu thuẫn: conclusions-unclear cap 5 vs B6 descriptor; WEAK_OVERVIEW major vs rule; QUESTION_TYPE_MISMATCH vs FORMAT_INAPPROPRIATE cùng anchor | High | Accept | Phase 1 (severity decision table 3 chiều) + Phase 3 (tách cap rows) |
| 10 | "up to 10" xuất hiện 2 nơi (L393+L491) + grading.service.spec.ts:201 ngoài scope | Medium | Accept | Phase 3 (Modify list + step 5) |
| 11 | A/B mechanics: --input bắt buộc, loader 1 file, --allow-unsafe-output, Modify item no-op (fields đã tồn tại) | Medium | Accept | Phase 4 (corpus gộp + command đầy đủ + bỏ no-op) |
| 12 | Band span 4-8 vs 5-8 không nhất quán; corpus thực tế 5-8 | Medium | Accept | Phase 4 (unify 5-8, optional 1 case band 4) |
| 13 | Detection metric trộn kebab-case legacy tags; "precision-weighted" chưa định nghĩa | Medium | Accept | Phase 4 (vocab restriction + explicit exclusion + định nghĩa) |
| 14 | Boundary 6/7 "ALL positive features" mâu thuẫn B7 tolerates (over-generalise, lack focus) | Medium | Accept | Phase 3 (reword với B7-tolerated exceptions) |
| 15 | Eval token cap 8000 vs production 12000 (truncation risk); rollback Phase 3 tái tạo mixed-version anchors | Medium | Accept | Phase 4 (risk table + pre-decide nâng cap cùng re-stamp) + Phase 3 (rollback thống nhất) |

### Whole-Plan Consistency Sweep
Sweep sau khi áp findings (re-read plan.md + 4 phase files): đã đồng bộ "8 codes" (7 TR + OTHER_TR) trên plan.md Goals/AC + phase-02 toàn bộ; đồng bộ ngôn ngữ "nguồn canonical" thay "May-2023 authoritative" (giữ tên phase file làm slug); đồng bộ rejection metric → would-be rejection (shadow validation); đồng bộ band span 5-8; thêm "expectations + provenance" vào fixture shape; xóa 2 artifact ngôn ngữ (deliberation lộn xộn phase-02, typos). Không còn mâu thuẫn chưa giải quyết.

### Session 2 — Execution-readiness re-run, 2026-08-15 (pipeline vibe `/ak:vibe --ship --beta --advice`)
**Reviewer:** 1 adversarial reviewer (gate re-run, không re-adjudicate session 1) — drift check + contradiction sweep + execution blockers. Drift: PASS toàn bộ (HEAD 7f4c4df0 khớp base, mọi file:line plan tham chiếu khớp code). Findings mới 4 (controller tự verify lại bằng read trực tiếp trước khi accept):

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 16 | Gate-eligible shape (expectations) đặt vào baseline run-input file → runner throw (run-grading-eval.ts:55-70 đòi judge flags) + re-stamp vỡ (stamp-writing-framework-baseline.ts:262-269 spawn thiếu flags). Repo intent hiện có: 5 case cũ baseline không expectations, mirror CÓ | Critical | Accept | Phase 4 (Requirements + Architecture + Related Files + steps 1, 4 + Success Criteria: shape tách đôi — run-input ở baseline/ab-corpus, expectations+provenance chỉ ở mirror) |
| 17 | A/B compare dùng 2 cờ `--runs` nhưng parser single-value last-wins (score-grading-eval.ts:13-14, 63-68); report writer filename cố định; `--report-dir plans/...` resolve sai cwd apps/api | Medium | Accept | Phase 4 step 6 (score 2 lần, 2 subdir report, đường dẫn absolute) |
| 18 | grading.service.spec.ts L202/L203/L205 cũng assert old wording sẽ bị thay nhưng ngoài Modify list; grep pattern không bắt được | Low | Accept | Phase 3 (Modify list mở rộng) |
| 19 | Invariant "byte-identical" 2 fixture file sai ngay tại base (mirror có 5 wrapper fields); bản chất 6 core fields được hash (eval-artifact-identity.ts:27-42) | Low | Accept | Phase 4 (Related Files: invariant = 6 hashed core fields) |

Báo cáo đầy đủ: [reports/red-team-rerun-execution-readiness.md](./reports/red-team-rerun-execution-readiness.md). Gate PASS sau khi áp 4/4.

## Related Docs

- Evidence: [reports/scout-ta-tr-surfaces.md](./reports/scout-ta-tr-surfaces.md) — bề mặt code chính xác (file:line)
- Evidence: [reports/researcher-ielts-ta-tr-examiner-standards.md](./reports/researcher-ielts-ta-tr-examiner-standards.md) — band-cap table theo May-2023 descriptors
- Evidence: [reports/researcher-llm-grader-strictness-techniques.md](./reports/researcher-llm-grader-strictness-techniques.md) — norm+gate, checklist, risks
- Official descriptors canonical (primary, kèm fallbacks — quy trình chốt ở Phase 1 bước 0): https://ielts.org/cdn/Guides/ielts-writing-band-descriptors.pdf
- Cross-plan soft overlap: `260727-0848-issue-95-task1-error-severity-taxonomy` (taxonomy + enforcement files); `260721-1146-issue-42` (G1/G2/G4 có dấu hiệu đã implement trong code — status likely stale, không phụ thuộc)

<!-- slug: cham-gat-hon-tr-ta-bat-nhieu-loi-hon-task1-task2 -->
