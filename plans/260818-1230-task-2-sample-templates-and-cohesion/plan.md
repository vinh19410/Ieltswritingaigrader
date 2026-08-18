---
title: "Task 2 sample templates and cohesion"
description: "Sample Task 2 theo role template giáo viên + cohesive devices; không sửa writing-guide."
status: pending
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

Sample essay Task 2 hiện generic: `type` vào user message nhưng rubric bỏ type; không cohesive devices; không template theo đề. Plan này **chỉ** sửa sample: selector `type`+keyword → role đoạn từ `raw-data/Template_WT2_.md`, cohesion theo chức năng (không lint token), cấm stem máy móc, don'ts §8, bump `IELTS_WRITING_FRAMEWORK_VERSION` để cache 4-part cũ miss. Guide VI không đụng. Counter-argument MAY, không MUST.

## Scope Challenge

- Existing: 4 đoạn, neo guide, colloc ≥3, version `2026-08-16-v1`. PDF parse: `raw-data/Template_WT2_.md`.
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
| 5 | Default one-sided. Balanced **selector:** `discussion` / `discuss both` / `to what extent`. Outweigh = §2 + stance, không §7. Không đọc guide ở selector. Invent/concession = lock 4 lúc gen | 50% random; selector đòi "Body 1 đã other-view" |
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
| 1 | [Selector and template roles](./phase-01-start.md) | Pending |
| 2 | [Wire sample prompt and bump version](./phase-02-wire-sample-prompt-and-bump-version.md) | Pending |
| 3 | [Lock tests and smoke runbook](./phase-03-lock-tests-and-smoke-runbook.md) | Pending |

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
- PDF: `raw-data/Template_WT2_.md`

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

## Open questions

None blocking. `report` không thấy trong data ngoài enum — fallback generic đủ.

<!-- slug: task-2-sample-templates-and-cohesion -->
