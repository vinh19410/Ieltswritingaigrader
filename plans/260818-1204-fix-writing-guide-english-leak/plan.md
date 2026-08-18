---
title: "Fix writing-guide English leak"
description: "Chặn teacher-hint writing-guide tiếng Anh: harden prompt + check tiếng Việt trên generate-path, force-regen đúng 1 câu c2, localize chrome student."
status: in-progress
priority: P1
effort: 6h
issue: 225
branch: develop
tags: [bugfix, backend, frontend, writing-guide]
blockedBy: []
blocks:
  - 260818-1230-task-2-sample-templates-and-cohesion
created: 2026-08-18
---

# Fix writing-guide English leak

## Overview

Prod cache `6a156b2648e1713b2ca370c2` (Task 1 pie, Australian New Car Sales) serve 100% English. Cùng ngày c0/c1/c3/c6 = tiếng Việt — leak không systemic. Prompt bilingual (user line + few-shot EN); parser chỉ chặn foreign script, Latin EN pass. Lock A: harden prompt + language check **chỉ** generate/PATCH; **cấm** parse-on-read; force c2 sau API live; chrome student hẹp, không blocker API.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Gen mới không persist teacher-hint English (`not_vietnamese` + 1 repair) | P1 |
| 2 | Cache EN stamp current vẫn serve — không 503 loop | P1 |
| 3 | Force-regen đúng `6a156b2648e1713b2ca370c2` sau harden live | P1 |
| 4 | Chrome student hẹp (Introduction/Overview/…) tiếng Việt | P2 |

## Root cause

Verified:

- Prompt Task 1: 1 dòng OUTPUT LANGUAGE VI (`writing-guide-task1-system-prompt.ts:16`); user `'Write the full Task 1 teacher scaffold as JSON only.'` (`writing-guide-prompt-builder.ts:40-41`); example `"<=25 words Vietnamese"`.
- Parser: JSON → missing_sections → `non_vi_script` → zod → framework (`writing-guide-model-output.ts:23-68`). Script-check Latin allow (`writing-guide-script-check.ts:15-16`) → English pass.
- Freshness = stamp `GUIDE_SCHEMA_VERSION='2026-08-16-v1'` **và** `isCachedWritingGuideCurrent` = re-parse (`writing-guide.service.ts:246-251`, `writing-guide-model-output.ts:80-86`).
- Miss → gen (`writing-guide.service.ts:108-118`). Cache-hit `:108-115` **serve Mongo bytes** — không 503. Fail = throw từ `validated-writing-generation.ts:95-99` **trước** persist `:366`; controller map mọi throw → 503 (`writing-questions.controller.ts:62-66`). Không serve-stale. Repair 1 lần (`validated-writing-generation.ts:58`).
- Colloc cùng Flash, prompt VI-first (`collocation.service.ts:298`) = Flash viết được VI. Leak = few-shot EN thắng 1 dòng OUTPUT LANGUAGE.

## Design lock (kongming GO — không đảo)

**Lock A — không parse-on-read:**

1. Prompt harden: user line + few-shot hint tiếng Việt. Schema keys EN. Task 2 `paraphrasing.chains` EN. Title `Body 1`/`Body 2` EN.
2. `checkGuideTeacherLanguage` **chỉ** generate `validate` + admin PATCH. Wrapper `validateGeneratedWritingGuide`. **CẤM** nhét vào `parseGeneratedWritingGuide` / `isCachedWritingGuideCurrent`.
3. Issue `not_vietnamese` + 1 repair. Heuristic researcher-01 **+ siết quote-SKIP (red-team):** NFC, strip quote, dấu Việt → PASS; remainder `<8` **chỉ SKIP khi original cũng ngắn**; original ≥8 Latin 0 dấu + remainder rỗng/ngắn → **FAIL** (cả field quoted-EN). VN function-word có dấu; else FAIL.
4. Không bump `GUIDE_SCHEMA_VERSION`. Không prewarm fleet. DeepSeek lock #5 giữ (`plans/260817-2058-learning-content-deepseek-v4-flash/plan.md:46`).
5. Sau API live **và canary draft unpublished persist VI**: snapshot 1-doc c2; admin force đúng `6a156b2648e1713b2ca370c2`. Force fail → abort, **không** public GET recovery. Optional dump dry-run 0 AI không blocker merge.
6. UI chrome student hẹp cùng plan, không blocker API.

**Regress bắt buộc:** cache EN + stamp current → `isCachedWritingGuideCurrent === true` (không 503).

## Non-goals

- Bump version / fleet prewarm / `$unset` hàng loạt
- franc / cld3 / LLM-as-judge
- Serve-stale guide (collocation có; guide chưa)
- i18n framework / `submission.json`
- Đổi schema `Body 1`/`Body 2` / `paraphrasing.chains`
- Admin editor labels (`admin-writing-guide-editor.tsx`)
- Grading / rewrite / colloc / essay (trừ cascade hash 1 câu c2)
- Sửa host DeepSeek official vs gateway

## Data flow

```text
READ public GET
  stamp current + parse OK → serve Mongo bytes (EN được)
  miss → GENERATE

GENERATE / admin force
  model JSON → parse (structure+script)
            → checkGuideTeacherLanguage
            → fail: issue not_vietnamese, 1 repair
            → vẫn fail: throw, KHÔNG updateOne (force đã $unset trước)
            → ok: persist stamp hiện tại

ADMIN GET  → parse only (EN cache = 200, không 404)
ADMIN PATCH → wrapper trên body incoming (EN = 400)
```

## Phases

| # | Phase | Status | Effort | Deps |
|---|-------|--------|--------|------|
| 1 | [Prompt harden + language check generate-path](./phase-01-start.md) | Pending | 4h | — |
| 2 | [Localize student writing-guide chrome](./phase-02-localize-student-writing-guide-chrome.md) | Pending | 1h | — (không blocker API) |
| 3 | [Force-regen c2 và verify](./phase-03-force-regen-c2-and-verify.md) | Pending | 1h | Phase 1 **deployed** |

File ownership: P1 = API; P2 = web chrome; P3 = ops. Không overlap file.

## Success criteria

- [ ] Fixture c2-shape EN → fail; c0 mixed VI → pass; **quoted-EN-only dài → fail** (không SKIP)
- [ ] Cache EN + `GUIDE_SCHEMA_VERSION` → `isCachedWritingGuideCurrent === true`; public GET không 503
- [ ] Generate EN (initial+repair) → `ValidatedWritingGenerationError` issues `['not_vietnamese']`, không `updateOne` persist
- [ ] Admin PATCH EN → 400 `{ issues:['not_vietnamese'] }`; admin GET EN cache → 200
- [ ] `GUIDE_SCHEMA_VERSION` vẫn `'2026-08-16-v1'`
- [ ] Sau deploy + canary + snapshot + force: curl public GET c2 — mọi field CHECK qua checker + không còn stem `Paraphrase the`/`Write a`/`Group the`/`Compare the`; neighbor `generatedAt` đọc bằng admin GET / mongo, không public GET
- [ ] Student chrome: Giới thiệu / Tổng quan / Diễn đạt lại / Ý-Giải thích-Ví dụ-Hiệu quả; `Body 1`/`Body 2` giữ EN

## Risks

| Risk | L×I | Mitigation |
|------|-----|------------|
| Language nhét freshness → GET c2 503 loop | L thấp (cấm) / I cao | Test regress EN cache-hit. Review cấm đụng `parse`/`isCachedWritingGuideCurrent` |
| Heuristic FP → 503 chỉ miss/force | L thấp / I trung | Field matrix + quote-strip + dấu PASS. Không gắn read-path |
| Force `$unset` rồi gen fail | L trung / I cao | Snapshot 1-doc trước. Canary draft trước. Fail → abort; không public GET recovery; retry chỉ khi cache absent |
| Essay cascade c2 (`sample-source-identity.ts:39`) | L chắc / I thấp | 1 câu. Không prewarm essay |
| FE `staleTime` 30 phút (`server-state-query-options.ts:44`) | L chắc / I thấp | Hard refresh sau force |
| Prewarm dry-run vẫn đếm EN là `cached` | L chắc / I thấp | Đúng lock A. Sửa c2 = force, không prewarm |

## Docs impact

minor — chrome student đổi copy (không contract/version/setup). Admin PATCH thêm issue `not_vietnamese` trên body invalid.

## Reports

- [researcher-01 heuristic](../reports/researcher-01-vietnamese-guide-language-detector.md)
- [researcher-02 options](../reports/researcher-02-guide-english-fix-options.md)

## Open questions

1. % fleet EN ngoài c2 — optional dump dry-run (phase 3), không block merge.
2. Repair Flash success rate trên c2 — đo lúc canary + force, không block code.
3. Chrome phase 2 trễ hơn API — chấp nhận; không gate deploy phase 1.

## Red Team Review

### Session — 2026-08-18

**Findings:** 15 unique (9 accepted, 6 rejected) sau dedup 3 reviewer.
**Severity breakdown:** 0 Critical còn lại (2 Critical reject/downgrade), 7 High accept, 2 Medium accept.
**Reports:** [security](./reports/redteam-security-adversary.md) · [failure](./reports/redteam-failure-mode-analyst.md) · [assumption](./reports/redteam-assumption-destroyer.md)

| # | Finding | Sev | Disposition | Applied To |
|---|---------|-----|-------------|------------|
| 1 | Quote-strip + `<8` SKIP = persist quoted-EN | High | **Accept** (downgrade từ Critical) | Phase 1 heuristic + test |
| 2 | Phase 3 verify chỉ "có dấu" | High | **Accept** | Phase 3 curl + 6 field + stem list |
| 3 | Force `$unset` + fail = lỗ cache | High | **Accept** ops (không đổi API `$unset`) | Phase 3 snapshot + canary + abort |
| 4 | Submit prefetch tự `$unset` essay | High | **Accept** | Phase 3: cấm mở submit trước curl VI |
| 5 | CLI refuse sai command | Med | **Accept** | Phase 3: cấm `prewarm-writing-guide --apply` |
| 6 | Citation `:108-125` = cache-hit | Med | **Accept** | plan.md root cause |
| 7 | Thiếu caller inventory `:209` + essay `:198` | High | **Accept** | Phase 1 call-site table |
| 8 | Few-shot idea `"<=20 words"` không VI | High | **Accept** | Phase 1 prompt |
| 9 | Repair default nội suy `code` | Med | **Accept** | Phase 1 allowlist |
| 10 | Phase 2 success / `w-16` | Med | **Accept** | Phase 2 |
| 11 | Neighbor public GET = generate | High | **Accept** | Phase 3 admin GET |
| 12 | PATCH body shape `{message,issues}` | Med | **Accept** | Phase 1 test |
| 13 | Parse-on-read / khóa public gen / đổi force API | Crit | **Reject** | Lock A + existing product. Ops đủ |
| 14 | Dịch hết HARD LIMITS/PER-TYPE | High | **Reject** | Lock A; canary đo thay vì dịch hết |
| 15 | 1 dấu + EN phải FAIL; Task 2 title language-check | High | **Reject** | Phá c0/c1 mixed; title = contract Body 1/2 |

**Reject rationale (sticky):**
- Parse-on-read / public GET không gen: kongming GO lock A; guide không serve-stale; verified `writing-guide.service.ts:108-118`. Public lazy-gen là product sẵn — không đổi trong bugfix này.
- Dịch hết HARD LIMITS: cùng class "prompt drift"; canary draft là tín hiệu mới.
- 1-dấu FAIL: FP trên mixed VI+EN đã verified (c0/c1).

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-localize-student-writing-guide-chrome.md`, `phase-03-force-regen-c2-and-verify.md`
- Decision deltas: quote-SKIP siết; canary+snapshot+abort; admin GET neighbor; essay auto-unset documented; CLI refuse sửa; citation 503; few-shot idea VI; repair allowlist; docs impact minor
- Reconciled stale references: "5 field" → 6; "CLI đã refuse" → chỉ `prewarm-learning-content`; "không `$unset` essay" → auto-unset khi prefetch; "GET public neighbor" → admin/mongo; rollback "public GET lazy-gen" → snapshot restore
- Unresolved contradictions: 0

## Validation Log

### Session — 2026-08-18 vibe reuse (`--ship --beta --advice`)

Reuse existing plan. Skip `/ak:plan --tdd`. Skip re-interview: issue #225 already locks Design Lock A and says cook phase 1–2. Skip re-red-team: same-day session already applied 9 accepted / 6 rejected; reopening would reverse sticky verified decisions.

### Verification Results

- **Tier:** Standard (3 phases; Fact Checker + Contract Verifier)
- **Claims checked:** 12
- **Verified:** 12 | **Failed:** 0 | **Unverified:** 0

| Claim | Result |
|---|---|
| `GUIDE_SCHEMA_VERSION === '2026-08-16-v1'` | VERIFIED `packages/contracts/src/writing-question-contracts.ts:62` |
| Generate validate uses `parseGeneratedWritingGuide` | VERIFIED `writing-guide.service.ts:333` — wrapper not present yet |
| Freshness = stamp + re-parse | VERIFIED `writing-guide.service.ts:249-250` + `writing-guide-model-output.ts:80-83` |
| Cache-hit serves Mongo bytes | VERIFIED `writing-guide.service.ts:108-115` |
| Admin GET parse-only | VERIFIED `admin-question-learning-content.service.ts:82` |
| Admin PATCH incoming parse (needs wrapper) | VERIFIED `:143` |
| Admin PATCH stored no-op keeps parse | VERIFIED `:154` |
| Prewarm inventory uses freshness | VERIFIED `learning-content-prewarm.service.ts:161-162` and `:208-209` |
| User line still English | VERIFIED `writing-guide-prompt-builder.ts:40-41` |
| Few-shot Task 1 `"<=25 words Vietnamese"` | VERIFIED `writing-guide-task1-system-prompt.ts:23-27` |
| Few-shot Task 2 idea chain `"<=20 words"` bare | VERIFIED `writing-guide-prompt-builder.ts:77` |
| Repair default interpolates unknown `code` | VERIFIED `writing-guide-prompt-builder.ts:129` |
| Student chrome still EN titles | VERIFIED `writing-guide-section-views.tsx:65,99-103,132,147` + Task 1 `:20,:34` |

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-localize-student-writing-guide-chrome.md`, `phase-03-force-regen-c2-and-verify.md`
- Decision deltas checked: 0 (reuse Lock A; no new validation decisions)
- Reconciled stale references: 0
- Unresolved contradictions: 0
- Recommendation: proceed implementation phases 1–2. Phase 3 remains ops after deploy.
