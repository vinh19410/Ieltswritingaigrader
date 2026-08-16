---
title: "Task 1 overview qualitative no figures"
description: "Overview Task 1 2-3 cau qualitative, cam so lieu cu the; figure nam o body; grading tach data-in-body."
status: completed
priority: P1
effort: 8h
issue: 209
issueUrl: https://github.com/vinh19410/Ieltswritingaigrader/issues/209
branch: develop
tags: [bugfix, backend, api, frontend, ielts-grading, prompt]
blockedBy: []
blocks: [260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework]
created: 2026-08-16
---

# Task 1 overview qualitative no figures

## Overview

Screenshot bai mau (concerts / festivals / opera) de so trong o Overview (`around 54%`, `just over 20%`). Owner: overview khong neu so lieu cu the; chi chon loc max / min / trend / similarities / differences; dam bao main/important features; 2-3 cau.

## Design decision

Overview Task 1 (sample/guide/rewrite) khoa 2–3 cau qualitative — chon loc max/min/trend/similarities/differences theo visualType, cam so lieu cu the; moi figure nam o body; validator `2<=n<=3` cong lint hep %/quantity; grading tach (a) overview khong doi so khoi (c) data-in-body; khong tru TA khi hoc vien de so trong overview; dao lock “dung 2 cau” cua 260723#3 / 260815 vi request 2026-08-16 va HOLD.

## Scope Challenge (HOLD)

- Existing: 4 lop lock dung 2 cau; 4 visualType; khong cam so; sweep (a) “overview … supported by data”; GET sample lazy regen theo `IELTS_WRITING_FRAMEWORK_VERSION`.
- Requested (full): no figures + feature selection + 2-3 cau + dong bo sample/guide/rewrite/teaching.
- Complexity: ~12 file, 0 class moi, 3 phase. Khong them abstraction.
- Selected: HOLD. Khong cat 2-3 cau thanh “dung 2”.

## Validated decisions

| Decision | Source |
|---|---|
| 2–3 cau generated + validator; cau 3 chi them 1 main feature qualitative | Owner 2026-08-16; supersede 260723#3 / 260815 “overview giu 2 cau”; kongming GO |
| Cam numeral cu the trong overview; body van phai cite figure | Owner + IDP + Simon/Liz; `plans/reports/researcher-2026-08-16-task1-overview-ielts-conventions.md` |
| Lint hep: `%` / `percent`+digit / `per cent`+digit / million / currency+digit / hedge+digit / `\b\d+\s+stages?\b`; allowlist nam 19xx/20xx + age-band; cam hard `\d` | Red-team F1 lint vs `5 stages`; residual `one half` documented khong ban |
| Process: count-words (`six stages`) OK; digit (`5 stages`) cam | Guide `:42` hien bat “number of stages” |
| Grading sweep (a)/(c) IN — cung deploy voi rubric moi | `grading-prompt-builder.ts:181`; khong tru TA vi so trong overview (260723#7) |
| Rewrite cache de stale; khong force-invalidate | `grading-rewrite-cache.ts` khong doc version |
| Task 2 rewrite byte-identical: tach HARD LIMITS + preserve-data sau `isTask1` truoc khi doi wording Task 1 | `grading-rewrite-prompt-builder.test.ts` 4 snapshot |
| Bump `IELTS_WRITING_FRAMEWORK_VERSION` + `GUIDE_SCHEMA_VERSION` → `2026-08-16-v1`. Khong bump collocation | Public GET lazy regen |

## Cross-Plan Dependencies

| Relationship | Plan | Status |
|---|---|---|
| Blocks | `260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework` (decision 3 “Overall dung 2 cau”; phase 4 eval re-stamp neu can) | in-progress |
| Supersedes (completed) | `260815-2142` overview giu 2 cau; matrix 4 loai giu, them no-figures + similarities/differences | completed |
| Landmine | `260814-1338` Task 2 snapshot — phase 2 tach `isTask1` truoc khi sua HARD LIMITS | completed |

## Phases

| # | Phase | Status | Effort | Dependencies |
|---|-------|--------|--------|--------------|
| 1 | [Canonical rubric, validator, sample](./phase-01-start.md) | Pending | 3h | — |
| 2 | [Guide, grading, rewrite coaching](./phase-02-guide-grading-rewrite-coaching.md) | Pending | 4h | 1 |
| 3 | [Frontend teaching copy](./phase-03-frontend-teaching-copy.md) | Pending | 1h | 1+2 |

**1 PR duy nhat cho phase 1+2.** Khong merge/deploy phase 1 le. Bump ca 2 version sau khi ca rubric + guide + grading + rewrite da land. Thu tu trong PR: guide prompt → GUIDE bump → sample/rewrite prompts → framework bump (sourceHash hash writingGuideDigest — guide moi truoc, sample mot lan).

Prewarm CLI chi chay local/dev (`NODE_ENV=production` throw). Khong coi prewarm la mitigation prod. First live GET tra phi 1-2 provider call. Operator: prewarm **dev DB** truoc demo.

## Research

- [IELTS official vs teaching](../reports/researcher-2026-08-16-task1-overview-ielts-conventions.md)
- [Generation surfaces](../reports/researcher-2026-08-16-task1-overview-generation-surfaces.md)

## Success Criteria

- [ ] Sample concert/festival Overview **sau gen version moi** (khong phai legacy fallback): 2-3 cau, khong `%` / `just over 20`; body van co so
- [ ] Overview 1 cau fail; 2 hoac 3 cau qualitative pass; `around 54%` va `5 stages` fail lint; `six stages` / `1990` / `15-24` pass
- [ ] Grader prompt: khong raise `INCOMPLETE_OVERVIEW` / `WEAK_OVERVIEW` chi vi overview thieu numeral khi body du so
- [ ] Rewrite moi (`enforceFramework`): overview generalize so hoc vien; body giu so; 1 repair xu ly ca sentence-count + figures
- [ ] Rewrite cu: stale — chap nhan
- [ ] Task 2 rewrite prose khong doi nghia; snapshot chi mat dong Task 1 shared
- [ ] GET fail gen Task 1: khong serve overview con figure-token (legacy **va** framework version cu); dirty → 503. Task 2 giu legacy
- [ ] `pnpm --filter @writebuddy/api test` + web focused + typecheck xanh

## Out of Scope

- Tru TA khi hoc vien de so trong overview
- Force regen improved-essay lich su / doc `rewriteFrameworkVersion` de invalidate
- Hard digit-ban / cam “one half” / fullwidth
- Auth hoac rate-limit rieng GET public (giu ThrottlerGuard 60/60s hien tai)
- GUIDE version tach Task 1 vs Task 2
- Collocation version bump
- Admin generate 260815-0911
- Live eval re-stamp 260723 phase 4 (chi note)
- Prod prewarm job

## Open questions

None — kongming GO; 2-3 cau + lint hep + grading IN da khoa.

## Red Team Review

### Session — 2026-08-16

**Findings:** 12 accepted after dedup (from 28 raw: Security 9 + Assumption 9 + Failure 10). User: apply accepted.
**Severity breakdown (accepted):** 3 Critical, 6 High, 3 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Shared rubric: cam merge phase 1 le; 1 PR + thu tu bump | Critical | Accept | plan.md Phases; phase-01 Related Files |
| 2 | Fail path = legacy 54%, khong 503 | Critical | Accept | phase-01 sample.service + Success |
| 3 | Lint vs `5 stages` man thuan | Critical | Accept | plan decisions; phase-01 lint #5 |
| 4 | sourceHash cascade 2 lan gen | High | Accept | plan.md 1 PR order |
| 5 | 3 registry + extract test + eval regex | High | Accept | phase-02 |
| 6 | `overall_sentence_count` van EXPAND | High | Accept | phase-02 bo khoi expand |
| 7 | Rewrite moi 500 / preserve-visual | High | Accept | phase-02 exception + enforceFramework test |
| 8 | INCOMPLETE_OVERVIEW neo Band 6 figures | High | Accept | phase-02 coach override; khong doi descriptorAnchor |
| 9 | Visual khong serialize | High | Accept | phase-01 Security + image-is-data rule |
| 10 | Issues/log khong excerpt so | Medium | Accept | phase-01 |
| 11 | Phase 3 route + body checkbox gia | Medium | Accept | phase-03 `/submit/$questionId` |
| 12 | Prewarm khong chay prod | Medium | Accept | plan.md operator note |

**Rejected (threat model / HOLD):** auth GET public; cam “one half”; force-invalidate rewrite; GUIDE version tach Task 1; prod prewarm job; overlay adversarial program.

Reports: `reports/redteam-security-adversary.md`, `reports/redteam-assumption-destroyer.md`, `reports/redteam-failure-mode-analyst.md`

### Whole-Plan Consistency Sweep

- Files reread: plan.md, phase-01-start.md, phase-02-guide-grading-rewrite-coaching.md, phase-03-frontend-teaching-copy.md
- Decision deltas checked: 8 (2-3 cau giu; lint +stages; 1 PR; legacy fallback; 3 registry; no expand; INCOMPLETE_OVERVIEW; prewarm dev-only)
- Reconciled stale references: phase-03 dep 1→1+2; xoa “503” success; xoa “Security: Khong”; xoa body-placeholder checkbox; xoa “hint key”
- Unresolved contradictions: 0

<!-- slug: task-1-overview-qualitative-no-figures -->

