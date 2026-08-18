---
title: "Task 2 sample templates and cohesion"
description: "Sample Task 2 theo role template giáo viên + cohesive devices; không sửa writing-guide."
status: completed
priority: P1
effort: 10h
issue: 226
branch: develop
tags: [feature, backend, api, sample-essay]
blockedBy:
  - 260818-1204-fix-writing-guide-english-leak
  - 260818-1218-task-1-image-grounded-learning-content
blocks: []
created: 2026-08-18
---

# Task 2 sample templates and cohesion

## Overview

Sample essay Task 2 hiện generic: `type` vào user message nhưng rubric bỏ type; không cohesive devices; không template theo đề. Plan này **chỉ** sửa sample: selector `type`+keyword → role đoạn từ `plans/260818-1230-task-2-sample-templates-and-cohesion/research/Template_WT2_.md` (PDF parse; `raw-data/` gitignored), cohesion theo chức năng (không lint token), cấm stem máy móc, don'ts §8, bump `IELTS_WRITING_FRAMEWORK_VERSION` để cache 4-part cũ miss. Guide VI không đụng. Counter-argument MAY, không MUST.

## Scope Challenge

- Existing: 4 đoạn, neo guide, colloc ≥3, version `2026-08-16-v1`. PDF parse: `research/Template_WT2_.md`.
- Requested (full): mọi sample T2 có cohesive devices; apply template theo đề; MAY counter.
- Complexity: ~6 file, 1 module mới, 3 phase.
- Selected: **HOLD**. Kongming GO sample-only (`--advice`). Không `--yagni`.

## Design locks (kongming 2026-08-18)

| # | Làm | Cấm |
|---|-----|-----|
| 1 | Sample-only | `writing-guide-prompt-builder.ts`; C-trong-cùng-PR |
| 2 | Selector chỉ sample | `buildGenerationRules` (share rewrite + guide) |
| 3 | PDF = **role đoạn**, không bank stem | Dán `Firstly/Secondly/I completely agree…` |
| 4 | CONTENT = 2 cụm ý guide. ROLE = selector. Mismatch → fallback, **không bịa** solution/counter | Nới ANCHORING |
| 5 | Default one-sided. `agree-disagree-balanced` **chỉ** khi EXTENT. `discussion` / BOTH (gated họ opinion) = `discuss-both`, không balanced. Outweigh = §2 + stance, không §7. Không đọc guide ở selector. Invent/concession = lock 4 lúc gen | 50% random; selector đòi "Body 1 đã other-view"; BOTH đè AD/report |
| 6 | Bump `IELTS_WRITING_FRAMEWORK_VERSION` cùng PR prompt. Lazy GET. | Không bump; fleet prewarm; `$unset`; bump `GUIDE_SCHEMA_VERSION` |
| 7 | Prompt ≥3 cohesion function. Không fail-closed lint | Issue code CC / GET parse-on-read |
| 8 | Cook **sau** 1204 P1 + 1218 P2 (cùng `sample-essay-prompt-builder.ts`; 1218 cấm bump) | Cook song song |
| 9 | §6: 1 ý/body chỉ trong sample prompt | Đổi `TASK_2_GENERATION_RULES` |
| 10 | `report` = generic 2-body | Gắn §5–§7 cho `report` |

## Cross-Plan Dependencies

| Rel | Plan | Note |
|-----|------|------|
| blockedBy | `260818-1204-fix-writing-guide-english-leak` | Không bump cùng cửa sổ force c2 (cascade hash → GET sample trả tiền). 0 file overlap sample. |
| blockedBy | `260818-1218-task-1-image-grounded-learning-content` | Cùng `sample-essay-prompt-builder.ts` (hunk T1). Lock 6: 1218 **cấm** bump version. Cook 1218 rồi mới bump — sample T1 trên key mới đã grounded. Hunk T2-only. |
| Follow-up (không scope) | Guide role-aware | Sau 1204. Ticket riêng. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Selector and template roles](./phase-01-start.md) | Completed |
| 2 | [Wire sample prompt and bump version](./phase-02-wire-sample-prompt-and-bump-version.md) | Completed |
| 3 | [Lock tests and smoke runbook](./phase-03-lock-tests-and-smoke-runbook.md) | Completed |

## Success Criteria

- [ ] Mọi `TASK2_ESSAY_TYPES` map 1 template/role; keyword **chỉ** khi type ∈ họ đó; `discuss both` thắng mistag `opinion`; `Give reasons for your answer` không = CAUSE
- [ ] Prompt T2: enum template/role đóng + ≥3 cohesion function + cấm stem + don'ts §8; **không** dán skeleton PDF
- [ ] Guide 2 cụm ý = claim set. Role áp khi khớp. Mismatch → fallback 2-body + CC/don'ts, **không bịa**. Success **không** = mọi bài đều đủ slot PDF
- [ ] Version ≠ `2026-08-16-v1`. GET miss → cố gen. Smoke **không** coi 200 4-section = essay mới (check `generatedAt` / không khớp legacy)
- [ ] 0 đụng guide prompt; 0 lint CC; 0 prewarm fleet; 0 đổi hard limit T1; 0 tách version T1/T2
- [ ] Test API writing-questions + selector xanh; typecheck sạch

## Reports

- [researcher-01 pipeline](../../reports/researcher-01-task2-sample-essay-pipeline.md)
- [researcher-02 templates/CC](../../reports/researcher-02-task2-sample-templates-cohesion.md)
- PDF: [research/Template_WT2_.md](./research/Template_WT2_.md)

## Docs impact

**Minor.** Changelog 1 đoạn: sample T2 type-aware + CC. Không đổi contract public.

## Red Team Review

### Session — 2026-08-18
**Findings:** 26 raw → 15 unique sau cap/dedup (7 Accept, 8 Reject)
**Severity:** 0 Critical còn lại sau reject-expand; 5 High Accept (spec), 2 Medium Accept (wording)

| # | Finding | Sev | Disp | Applied |
|---|---------|-----|------|---------|
| 1 | Prompt keyword → SYSTEM prose | H | Accept narrow | Phase 1–2: SYSTEM chỉ enum đóng |
| 2 | Unauth GET storm / bump T1+T2 | C | Reject blocker | Cùng threat model lazy GET; ghi risk. Cấm prewarm/tách version (kongming) |
| 3 | 200 legacy giả success | H | Accept | Phase 3 smoke `generatedAt`; success wording |
| 4 | Keyword không gate type + `\breason` | H | Accept | Phase 1 regex + type allowlist |
| 5 | Role chết vì guide generic | C | Reject expand guide | Hạ success: role khi khớp; follow-up guide. Kongming GO sample-only |
| 6 | 4 lớp 2-ý vs 1-ý | H | Accept | Phase 2: **replace** rubric sentence; ideasPerBody theo guide |
| 7 | Lock 5 vs selector | H | Accept | Lock 5 = EXTENT only |
| 8 | Cohesion one-sided < 3 | H | Accept | reference+additive+result |
| 9 | Hash "không chứa prompt" sai | M | Accept | Phase 2 citation |
| 10 | Guide opener vs FORBIDDEN | M | Accept | Giữ intro hints trừ stem cấm |
| 11 | Tách SAMPLE_ESSAY_T2_VERSION / GET 503 / fleet prewarm | C/H | Reject | Ngoài scope + đảo kongming |
| 12 | blockedBy 1204 cả P3 | M | Accept note | Cook: 1204 force c2 trước bump nếu cùng cửa sổ T1 |

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01, phase-02, phase-03
- Decision deltas: hash wording; keyword allowlist; enum-only SYSTEM; replace rubric; cohesion 3; smoke generatedAt; success ceiling
- Reconciled stale: lock 5, success criteria, phase-01/02/03
- Unresolved contradictions: 0

Verified giữ: bump version bắt buộc (`sample-source-identity.ts` không hash generation prompt). 1218 lock 6 = 1218 không bump; 1230 được bump sau 1218.

### Session — 2026-08-18 (vibe re-gate)
**Findings:** 26 raw → 15 unique (cap). **7 Accept spec, 8 Reject lock.**
**Severity:** 1 Critical Accept (normalize hyphen); 0 Critical còn mở.

| # | Finding | Sev | Disp | Applied |
|---|---------|-----|------|---------|
| 1 | `normalizeWritingQuestionType` xóa hyphen → `problem-solution`/`two-part` lệch `===` | C | Accept | Phase 1: so `normalize(type) === normalize(enum)` |
| 2 | BOTH không gate / Lock 5 wording cũ | H | Accept reconcile | Lock 5 = EXTENT only; BOTH chỉ họ opinion |
| 3 | Bump orphan admin / 503 T1 / regen-all | H | Reject blocker | Giữ lock 6 bump+lazy. Runbook: cấm regen-all; canary T1 |
| 4 | 1204 chưa rửa guide T2 | H | Reject | 1204 P1 đã merge; force T2 ngoài scope |
| 5 | Repair `word_over_max` vẫn "two body ideas" | H | Accept | Phase 2: fork repair **trong** sample builder |
| 6 | Cite dòng `:59` là T1 inventory | H | Accept | Phase 2 cite user T2 `:63` |
| 7 | "0 import framework" vs bắt `normalizeWritingQuestionType` | H | Accept | Cho import đúng 1 symbol |
| 8 | Template path `raw-data/` gitignored | M | Accept | Canonical = `research/Template_WT2_.md` |
| 9 | SYSTEM mẫu thiếu `additive`; Phase 3 không lock replace rubric | M | Accept | Phase 2–3 |
| 10 | `two-part-generic`/`report-generic` thiếu role đóng | H | Accept | Role `prompt-part-1/2`, `point-1/2` |
| 11 | Verb `cause` cạnh `problem` | H | Accept | Thu hẹp CAUSE regex |
| 12 | Template riêng pos/neg; 3-body causes* | H | Reject expand | Map leftover / ưu tiên bước 5 giữ |
| 13 | Đổi rewrite/guide 2 ý; tách version T1/T2; 503 miss; hạ colloc 6 | H | Reject | Đảo lock 6/7/9 |
| 14 | Test version phantom; evals caller | M | Accept note | Tạo test pin version; evals nhận SYSTEM mới |

### Validation Log — Session 1 — 2026-08-18
**Trigger:** `/ak:vibe --ship --beta --advice` re-run validate+red-team trên plan sẵn có.
**Tier:** Standard (3 phase). Interview skip: lock đã chốt trên issue #226 + kongming GO + session red-team trước. Không đảo quyết định user.

#### Verification Results
- Claims checked: 22
- Verified: 20 | Failed: 1 | Unverified: 1
- Failures: `raw-data/Template_WT2_.md` không trong worktree (`.gitignore:104`); copy tracked = `research/Template_WT2_.md`
- Line drift: T2 hard limits `:31-35` (plan cũ `:30-33`); ANCHORING `:78-80`; user T2 `:63`
- Callers `buildSampleEssayMessages`: `sample-essay-framework.service.ts:254`, `sample-essay-prompt-builder.test.ts`, `grading-evals/call-writing-framework-surface.ts:128`
- `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-16-v1` (`ielts-writing-framework.ts:3`); `GUIDE_SCHEMA_VERSION` độc lập (`writing-question-contracts.ts:62`)
- 1204 P1 = PR #227 merged `ecb686b`. 1218 P2 = PR #229 merged `a5530b7`. T1 `image_url` đã drop (`sample-essay-prompt-builder.ts:65-68` + service `imageUrl` undefined cho T1)

#### Confirmed Decisions (giữ)
- Sample-only; bump `IELTS_WRITING_FRAMEWORK_VERSION`; 0 tách T1/T2; 0 prewarm fleet; 0 lint CC
- SYSTEM enum đóng; keyword gated theo họ type
- Non-goal: sample §6 1 ý ≠ rewrite/guide 2 ý

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01, phase-02, phase-03
- Decision deltas: normalize(enum); BOTH gated; sample-local repair; cite `:63`; research template path; generic roles; CAUSE regex; lock 5 wording
- Reconciled stale: lock 5, overview PDF path, phase 1–3
- Unresolved contradictions: 0

## Open questions

None blocking. `report` không thấy trong data ngoài enum — fallback generic đủ.

<!-- slug: task-2-sample-templates-and-cohesion -->
