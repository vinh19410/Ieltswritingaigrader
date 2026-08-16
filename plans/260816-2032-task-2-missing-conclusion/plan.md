---
title: "Task 2 missing conclusion"
description: "Parse-on-read so Task 2 guide/sample never serve cache without Conclusion; no version bump."
status: completed
priority: P1
effort: 3h
issue: 210
branch: develop
tags: [bugfix, backend, api, writing-guide, sample-essay]
blockedBy: []
blocks: []
created: 2026-08-16
---

# Task 2 missing conclusion

## Overview

Screenshot submit (guide "Theo đề bài") = Intro + Body 1 + Body 2, **không** Conclusion. Generate đã khóa 4 đoạn + `kind: conclusion`. Leak = read/prewarm serve cache khi `version === GUIDE_SCHEMA_VERSION` (`writing-guide.service.ts:102-108`). FE `AIGuide` map `sections` as-is; static `Task2Guide` luôn có Conclusion — vậy screenshot là AI cache hit. Sample public: hash-only rồi `toResponse`/`normalize` **throw 503 trước** `generateOnDemand`.

## Scope Challenge (HOLD)

- Existing: 4-part contracts + generate validators đã có.
- Requested (full): live Task 2 luôn có conclusion trên guide + sample.
- Complexity: ~8 files, 0 class mới, 2 phase.
- Selected: HOLD. Không YAGNI cut.

## Design decision

Parse-on-read. Guide: helper cạnh parser (không service mới) gọi `parseGeneratedWritingGuide` (gồm `hasTask2Framework`). `task` ∉ `{task1,task2}` = miss. `JSON.stringify` throw = miss. Hit = serve **byte Mongo gốc**. Sample public: `currentEntry` chỉ `normalizeSampleEssaySections` (đủ 4 id + non-empty) — **không** kéo `validateWritingStructure` lên mọi GET. Invalid = miss + regen. Không bump `GUIDE_SCHEMA_VERSION` (`2026-08-15-v2`) hay `IELTS_WRITING_FRAMEWORK_VERSION` (`2026-08-15-v1`). Kongming GO; red-team 2026-08-16 folded.

## Cross-Plan Dependencies

| Rel | Plan | Note |
|-----|------|------|
| Collision, **không** blockedBy | `260816-2012` | 2012 **không** sửa `writing-guide.service.ts`. Overlap thật: `sample-essay.service.ts` catch (`:41-45`) + `validateWritingStructure` (2012 đổi overview). Plan này land PR riêng trước. Rebase 2012: giữ `isFreshGuide` + wrap legacy; 2012 chỉ thêm figure-lint Task 1 trong `if`. Không đụng 2 const version. |
| Không overlap file | `260816-1957` | Chỉ wrap `writing-guide-panel.tsx`. Plan này không sửa FE. |

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | GET/prewarm guide không serve Task 2 thiếu `kind: conclusion` | P1 |
| 2 | GET sample 3-part current-version → `generateOnDemand`, không 503 trước regen | P1 |
| 3 | Không bump version; không FE; không class mới | P1 |

## Phases

| # | Phase | Status | Effort | Deps |
|---|-------|--------|--------|------|
| 1 | [Guide parse-on-read](./phase-01-start.md) | Pending | 2h | — |
| 2 | [Sample public parse-on-read](./phase-02-sample-public-parse-on-read.md) | Pending | 1h | ship cùng PR; impl độc lập |

**1 PR** cho 2 phase. Prewarm CLI không phải mitigation prod.

## Success Criteria

- [ ] Task 2 guide cache 3-part (thiếu conclusion) + version hiện tại → regen, không serve
- [ ] Prewarm 3-part không `cached`; learning-content không short-circuit version-only
- [ ] Sample 3-part current-version gọi generator, không 503 trước regen; 4-part ngắn (fail word/sentence) **vẫn hit**
- [ ] Parser test explicit missing-conclusion; invert `writing-guide.service.test.ts:74-97`; `task: 'Task 2'` + 3-part → miss
- [ ] `GUIDE_SCHEMA_VERSION` vẫn `2026-08-15-v2`; framework vẫn `2026-08-15-v1`; comment contracts không còn “version = single source of truth”
- [ ] `pnpm --filter @writebuddy/api test` xanh
- [ ] Residual: FE `staleTime` 30 phút; Conclusion dưới fold trên pane 22% **không** sửa ở plan này — verify DOM sau cook

## Out of Scope

FE inject Conclusion / đổi staleTime / rewrite / result / admin / trừ TR thiếu conclusion / conclusion Task 1 / class-service mới / bump version.

## Research

- [Surfaces](../reports/researcher-2026-08-16-task2-missing-conclusion-surfaces.md)
- [IELTS conventions](../reports/researcher-2026-08-16-task2-conclusion-ielts-conventions.md)

## Open questions

None — red-team residual (below-fold / count dirty prod docs) không block cook; path serve rác đã chứng minh bằng test `:74-97`.

## Docs impact

none

## Red Team Review

### Session — 2026-08-16
**Findings:** 17 (8 accepted, 9 rejected)
**Severity breakdown:** 0 Critical kept as design-reversal; 5 High/Medium folded as gate/docs; 9 rejected (auth GET, serve parsed bytes, prompt-injection redesign, repair-message rewrite, persist lock, block-on-Mongo, conclusion-only parser)

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| S1 | Public GET = unauth AI | Critical | Reject | Existing lazy-gen contract; throttle 60/min |
| S2 | Serve Mongo extra keys | Critical | Reject | Kongming: serve bytes gốc; extra ≠ thiếu C |
| S3 | Guide → sample prompt | High | Reject | Pre-existing `buildAnchors` |
| S4/A2 | `task` ≠ enum skip parity | High | Accept | Phase 1: unknown task = miss |
| S5/A5 | Sample GET 2 AI | High | Accept | Risk wording 1–2 calls |
| S6 | stringify throw ≠ miss | High | Accept | Phase 1 helper try/catch |
| S7 | `error.message` → repair | High | Reject | HTTP 503 đã generic |
| S8 | persist race | Medium | Reject | Pre-existing TOCTOU |
| A1 | 3-part v2 không tồn tại | Critical | Reject block | Defense-in-depth; test lock chứng minh path |
| A3 | Screenshot = below-fold | High | Accept residual | Không FE; verify DOM sau cook |
| A4 | Full `validateWritingStructure` trên GET | Critical | Accept | Phase 2: normalize-only |
| A6 | Gen fail không repair cache | High | Accept residual | 503 → static Task2Guide |
| A7 | Collision file sai | High | Accept | Cross-plan: `sample-essay.service.ts` |
| A8 | Script/`\p{Cf}` regen fleet | Medium | Reject | Giữ full write-parser; không hẹp conclusion-only |
| A9 | Cite FE `:443-445` sai | Medium | Accept | `:450-452`; prewarm = CLI hygiene |

Reports: [security](../reports/redteam-2026-08-16-task2-conclusion-security.md), [assumptions](../reports/redteam-2026-08-16-task2-conclusion-assumptions.md)

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-sample-public-parse-on-read.md`
- Decision deltas checked: 4 (unknown-task miss; stringify catch; sample normalize-only; 2012 file overlap)
- Reconciled stale references: FE Conclusion `:450-452`; `toResponse` `:36`; 2012 không sửa `writing-guide.service.ts`; “1 AI call” → 1–2
- Unresolved contradictions: 0

<!-- slug: task-2-missing-conclusion -->
