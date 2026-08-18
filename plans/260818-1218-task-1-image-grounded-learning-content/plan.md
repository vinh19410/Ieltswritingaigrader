---
title: "Task 1 image-grounded learning content"
description: "Một vision inventory (luna) neo guide/colloc/essay Task 1 vào pixels ảnh; 3 surface vẫn Flash."
status: completed
priority: P1
effort: 12h
issue: 228
issueUrl: https://github.com/vinh19410/Ieltswritingaigrader/issues/228
branch: develop
tags: [bugfix, backend, api, task1, writing-guide]
blockedBy: []
blocks:
  - 260818-1230-task-2-sample-templates-and-cohesion
created: 2026-08-18
---

# Task 1 image-grounded learning content

## Overview

Live `6a156b2648e1713b2ca370c6` (map house/temple/stadium/toilet/palace/sea) bị guide/colloc/essay bịa warehouse/kiln/visitor centre. Root: official DeepSeek flatten `image_url` → URL string (`learning-content-completion-params.ts:33-35`); colloc text-only; cache stamp không encode pixels. Sửa: 1 vision inventory (OPENAI_MODEL_TASK1 + dataUrl) persist trên `writing_questions`; 3 Flash surface đọc inventory TEXT. Task 2 không đụng.

## Scope Challenge HOLD

Không `--yagni`. Kongming GO + researcher-02 default **B**. Deliver đủ 3 surface T1 + fail-closed + hash gate + smoke 3 câu. Không cắt inventory, không hybrid luna.

## Locked decisions

| # | Decision | Do not |
|---|---|---|
| 1 | 1 vision inventory. Model `resolveModelForTask('task1')` + `OPENAI_*` + `dataUrl` từ `resolveQuestionVisualContentIdentity`. Persist `visualInventory` keyed `imageContentHash` + `VISUAL_INVENTORY_SCHEMA_VERSION`. | Import `GradingModule`. Fork-copy identity helper. Key inventory bằng 3 global learning versions. |
| 2 | 3 Flash surface consume `serializeUntrustedWritingData('visual-inventory', …)`. Official DeepSeek text-only (lock #4 Aug 17 giữ). | Gửi `image_url` lên `api.deepseek.com`. Approach A (T1 → luna vision cho 3 surface). |
| 3 | Sau inventory: **drop** `image_url` khỏi T1 guide/essay builders. Flatten còn lại là noise. | Giữ multimodal HTTPS trên T1 learning. |
| 4 | Colloc **vẫn** text-only (Aug 15). Chỉ nhét inventory nouns. | Vision call riêng cho colloc. |
| 5 | T1 generate **FAIL-CLOSED** nếu image bytes invalid/missing. **Đảo** Aug 15 "lenient guide" (`writing-guide.service.ts:306-309,386-394`). | Text-only fallback khi ảnh fail. |
| 6 | T1 cache hit = surface stamp `visualContentHash` **===** persisted inventory `imageContentHash` **và** inventory current. Presence-only (`inventory có` + version cũ) **cấm** — GET colloc-first sẽ lock guide độc. Missing inventory **hoặc** stamp lệch = miss. Stamp miss **đủ** invalidation — **cấm** `$unset` G/C/E trên public GET (red-team session 2: GET thành write phá cache + 503 nếu Flash/`not_vietnamese` fail). Old bytes được giữ như stale. **Không** bump `GUIDE_SCHEMA_VERSION` / `COLLOCATION_PROMPT_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION`. | Global bump (T2 regen). Fetch bytes mỗi public GET. Hit khi chỉ “có inventory”. `$unset` siblings trên public first-write. |
| 7 | `createSampleSourceHash` thêm inventory digest **chỉ khi `task==='task1'`**. T2 hash byte-identical. | Thêm field vào mọi task. |
| 8 | Public GET lazy-pay 1 vision + 3 Flash ở T1 miss đầu. Hook `getOrGenerate*` / admin generate / `prewarm --task task1`. | Endpoint/UI mới. Option C (prewarm-only). |
| 9 | Force **chỉ** live map + 1 chart + 1 process sau deploy. Không fleet `$unset`. | Mega-regen. |
| 10 | Re-fetch bytes chỉ trên generate/force/prewarm/URL đổi. GET so sánh persisted hash+URL. | Re-fetch mọi GET. |

## Cross-Plan Dependencies

| Rel | Plan | Note |
|---|---|---|
| Holds | `260817-2058-learning-content-deepseek-v4-flash` locks #3 #4 #5 #7 | Không reopen. |
| Overlap | `260818-1204-fix-writing-guide-english-leak` (stub) | Cùng `writing-guide.service.ts` + prompt-builder. **Không cook song song** 2 plan trên file đó. Không `blockedBy` (bug khác, stub TBD). |
| Blocks | `260818-1230-task-2-sample-templates-and-cohesion` | 1230 bump `IELTS_WRITING_FRAMEWORK_VERSION` (T2 sample). Cook **1218 trước** — lock 6 giữ: plan này không bump. 1230 hunk T2-only trên `sample-essay-prompt-builder.ts`. |
| Context | `260815-2142-…` colloc text-only | Giữ. |

`blockedBy` / `blocks`: rỗng.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | T1 inventory transcribe label ảnh; fail empty/generic; 1 repair | P1 |
| 2 | Guide/colloc/essay T1 chỉ dùng inventory nouns — 0 warehouse/kiln/visitor centre trên live map | P1 |
| 3 | T2 cache không regen (3 version constants giữ nguyên) | P1 |
| 4 | Public/admin/prewarm call graph không đổi | P1 |

## Phases

| # | Phase | Status | Effort | Deps |
|---|-------|--------|--------|------|
| 1 | [Visual inventory service](./phase-01-start.md) | Completed | 4h | — |
| 2 | [Wire inventory into Task 1 surfaces](./phase-02-wire-inventory-into-task-1-surfaces.md) | Completed | 5h | 1 |
| 3 | [Prewarm inherit and live smoke](./phase-03-prewarm-inherit-and-live-smoke.md) | Completed | 3h | 2 |

1 → 2 → 3 sequential. File ownership: P1 inventory files; P2 3 services + prompts + hash + essay fallback + admin GET/PATCH validity + `computeSurfaceFlags` + colloc `prewarmQuestion`; P3 prewarm service + docs. Không chồng file.

## Success Criteria

- [ ] T1 miss không inventory **hoặc** surface stamp lệch hash → 1 luna vision rồi Flash; hit không fetch bytes
- [ ] GET surface A trước không làm surface B độc thành `current`
- [ ] T1 ảnh invalid/missing → throw, không text-only guide; T1 essay **không** fallback bài độc (`sample-essay.service.ts:43-46`)
- [ ] Live map `6a156b2648e1713b2ca370c6`: inventory transcribe label thật (house/temple/stadium/toilet/palace/sea). 3 surface: 0 warehouse/kiln/visitor centre/car park/river/trench (và VI nhà kho/lò nung/trung tâm khách). Guide được VI; label inventory **bắt buộc** trong ngoặc kép (cổng `not_vietnamese` #227 giữ)
- [ ] T2 `createSampleSourceHash` **omit** key `visualInventoryDigest` (không ghi `'absent'`); 3 version constants không bump
- [ ] Public DTO không leak `visualInventory`; admin T1 validity AND inventory current
- [ ] `pnpm --filter @writebuddy/api` typecheck + tests writing-questions / inventory / sample-source-identity xanh

## Rejected alternatives

| Opt | Why reject |
|---|---|
| **A** Hybrid T1 G+C+E → luna vision | Reverse Aug 17 lock #4 + red-team #16. Chỉ nếu user reopen. |
| **C** Inventory prewarm-only | First public GET vẫn ungrounded. Prod prewarm local-only (`learning-content-prewarm.service.ts:53-58`). |
| **D** Post-gen noun validator | Không có gold nouns nếu không có pixels. |
| **E** Prompt-only "don't invent" | Đã fail live. |
| Gửi `image_url` / dataUrl lên official DeepSeek | API text-only; flatten thành base64 text. |
| Env rollback all-luna | T2 rời Flash. Lock #1/#4. |

## Risks

| Risk | L×I | Mitigation |
|---|---|---|
| Inventory tự bịa → 3 surface inherit | M×H | Closed change enum; transcribe labels; fail empty/generic; 1 repair; smoke map |
| `createSampleSourceHash` thêm field mọi task → T2 regen | L×H | Digest **chỉ** `task==='task1'`; unit test T2 hash ổn định |
| Cook song song 1204 trên `writing-guide.service.ts` | M×H | Sequential; P2 owns file đó |
| Same-URL new-bytes (watermark R2 reuse) | M×M | GET không fetch (lock 10). Force/prewarm re-fetch. Không hook watermark pipeline (residual đã chấp nhận) |
| Public GET miss đầu chậm (luna + 3 Flash) | H×M | In-flight dedupe; persist inventory trước 3 surface |

## Open questions

- Chart + process smoke IDs: operator chọn 1 published T1 chart + 1 process lúc deploy. Không block impl.
- Inventory bịa sau ship: `$unset visualInventory` rồi admin force G→C→E. Không endpoint mới.

## Advice

Kongming **GO** + researcher-02 **B**. Không spawn lại trừ khi user reopen lock #4.

## Rollback

`git revert`. `$unset visualInventory` trên câu đã force. Không fleet unset. Revert freshness → T1 cache cũ lại `current` (ungrounded). 3 version constants không đổi nên T2 không cần rollback cache.

## Docs impact

**Minor.** 1 đoạn `docs/system-architecture.md` cạnh learning-content note (`:320`): inventory T1-only, không public field.

## Red Team Review

### Session — 2026-08-18
**Findings:** 13 unique (8 accepted, 5 rejected)
**Severity breakdown:** 1 Critical accepted, 5 High accepted, 2 Medium accepted
**User:** declined per-finding review; orchestrator applied recommended Accept set.

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Presence-only freshness unlocks poisoned G/C | Critical | Accept | Lock 6, P1 persist, P2 freshness |
| 2 | T1 essay fallback serves độc (`sample-essay.service.ts:43-46`) | High | Accept | P2 |
| 3 | Public GET burns luna fleet | Critical | Reject | Existing public lazy AI; lock 8 giữ. Residual cost. |
| 4 | serializeUntrusted không chặn injection | High | Reject | Pattern hiện có, không unique plan |
| 5 | CAS `hash===start` overwrite inventory mới | High | Accept | P1 CAS |
| 6 | Watermark same-URL không invalidate | High | Reject | Residual lock 10; không hook watermark |
| 7 | Path `sample-source-identity.ts` sai | High | Accept | P2 cites `ielts-writing-framework/` |
| 8 | P2+P3 overlap `collocation.service.ts` | Medium | Accept | P2 owns `prewarmQuestion`; P3 chỉ prewarm service |
| 9 | “lock 13” typo | Medium | Accept | plan.md |
| 10 | Admin validity không AND inventory | High | Accept | P2 admin GET |
| 11 | Denylist generic không bắt warehouse | High | Reject | Smoke gate; warehouse là label cụ thể — vision+smoke |
| 12 | T2 hash test gắn `'absent'` → fleet T2 miss | High | Accept | P2 hash snippet |
| 13 | Force `$unset` guide reuse inventory độc; smoke không `$unset` inventory | Medium | Accept | P3 smoke |

Reports: `reports/redteam-security-adversary.md`, `reports/redteam-failure-mode-analyst.md`, `reports/redteam-assumption-destroyer.md`. Kongming design: GO red-team; cấm cook trước lock 6.

### Session 2 — 2026-08-18 (vibe, post-#227)
**Findings:** 12 unique (9 accepted, 3 rejected/partial)
**Severity breakdown:** 2 Critical accepted, 6 High accepted, 1 Medium accepted
**User:** vibe `--ship --auto`; orchestrator applied recommended Accept set. Không đảo lock 1–5, 7–10. Lock 6 hẹp: stamp = invalidation; cấm `$unset` siblings trên public GET.

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 14 | Public GET `$unset` G/C/E phá cache / 503 | Critical | Accept | Lock 6, P1 persist |
| 15 | Admin PATCH strip `visualContentHash` + hardcode `current` | Critical | Accept | P2 PATCH |
| 16 | Colloc serve-stale + essay `allSettled` neo warehouse | High | Accept | P2 colloc/essay |
| 17 | #227 `not_vietnamese` vs label inventory English | High | Accept | P2 prompt + test |
| 18 | P3 colloc dry-run quên stamp | High | Accept | P3 |
| 19 | `computeSurfaceFlags` / `hasWritingGuide` không có owner | High | Accept | P2 `admin-writing-questions.service.ts` |
| 20 | Stamp từ snapshot `question` (undefined) | High | Accept | P2 persist |
| 21 | P2 Risk “fallback ngoài scope” vs requirement throw | High | Accept | P2 risk + tests |
| 22 | Cite test `:509-604`/`:553-575` đè #227 English | High | Accept | P2 cites |
| 23 | CAS fail / in-flight Map = 503 dù inventory có | High | Accept | P1 re-read |
| 24 | `isCurrent` so raw URL vs canonical | Medium | Accept | P1 normalize |
| 25 | `AiUsageType` phải đổi stats `$group` | Medium | Reject | Type + test assert đủ; dashboard ngoài scope |

Reports: `plans/reports/redteam-vibe-security-adversary.md`, `redteam-vibe-failure-mode-analyst.md`, `redteam-vibe-assumption-destroyer.md`.

### Whole-Plan Consistency Sweep (session 2)
- Files reread: plan.md, phase-01-start.md, phase-02-wire-inventory-into-task-1-surfaces.md, phase-03-prewarm-inherit-and-live-smoke.md
- Decision deltas checked: 9 (no public `$unset` siblings; PATCH preserve stamp; colloc suppress-stale; quote English labels; P3 colloc stamp; own `computeSurfaceFlags`; stamp from inv return; T1 essay throw; #227 test cites)
- Reconciled stale references: lock 6 `$unset` on public GET; P2 risk “ngoài scope”; P2 test line cites; P3 colloc dry-run; live-map success VI vs English
- Unresolved contradictions: 0

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-start.md, phase-02-…, phase-03-…
- Decision deltas checked: 8 (lock 6 stamp, essay fallback, CAS, admin validity, path, ownership, T2 omit key, smoke `$unset` inventory)
- Reconciled stale references: lock 13 → 10; sample-source path; P3 collocation ownership
- Unresolved contradictions: 0

## Validation Log

### Session 1 — 2026-08-18 (vibe reuse, worktree `fix/228-task1-image-grounded`)
**Trigger:** `/ak:vibe --ship --beta --advice` #228; reuse existing plan; re-verify against `develop` after PR #227 (`fix/writing-guide-english-leak`).
**Questions asked:** 0. Material decisions already locked in issue #228 + prior Accept set. Re-interview would reopen locks 1–10. No FAILED claim changes approach.

### Verification Results
- **Tier:** Standard (3 phases; Fact Checker + Contract Verifier)
- **Claims checked:** 22
- **Verified:** 20 | **Failed:** 0 | **Unverified:** 2 (citation line drift only)

#### Verified (sample)
- `validateGuideImage` lenient still at `writing-guide.service.ts:306-309,386-394`
- `isFreshGuide` version+parse only: `writing-guide.service.ts:246-251`
- T1 essay fallback `firstCleanTask1Fallback`: `sample-essay.service.ts:43-46`
- Official flatten `image_url` → URL string: `learning-content-completion-params.ts:33-35`
- `createSampleSourceHash` no inventory key: `sample-source-identity.ts:32-42`
- `resolveQuestionVisualContentIdentity`: `question-visual-content-identity.ts:22`
- `createGradingOpenAiClient` / `resolveModelForTask`: `grading-openai-runtime.ts:26-40`
- `task1VisualTypeSchema`: `packages/contracts/src/writing-question-contracts.ts:140`
- `GUIDE_SCHEMA_VERSION` `2026-08-16-v1`: contracts `:62`
- `COLLOCATION_PROMPT_VERSION` `2026-08-15-v1`: `collocation.service.ts:29`
- `IELTS_WRITING_FRAMEWORK_VERSION` `2026-08-16-v1`: `ielts-writing-framework.ts:3`
- Public projection omits extra fields: `writing-questions.service.ts:49-58,76,83-93`
- Prewarm `assertLocalOnlyRun`: `learning-content-prewarm.service.ts:53-58`
- Prewarm guide short-circuit: `:156-165`; dry-run inventory `:201-224`
- Admin validity version-only: `admin-question-learning-content.service.ts:92,107`
- Colloc `WritingQuestionDoc` lacks `imageUrl` / `visualInventory`: `collocation.service.ts:31-47`
- T1 `image_url` still in builders: `writing-guide-prompt-builder.ts:47`, `sample-essay-prompt-builder.ts:62`
- Essay throw `'Missing or invalid Task 1 visual'`: `sample-essay-framework.service.ts:216`
- `AiUsageType` has no `task1_visual_inventory`: `ai-usage-log.types.ts:3-10`
- Docs learning-content note: `docs/system-architecture.md:320`

#### Line-drift only (not design failures)
- `runValidatedWritingGeneration` is `:51` not plan `:58`
- Lenient guide tests start `writing-guide.service.test.ts:577` not `:509-604`

#### New baseline after #227 (constraint, not contradiction)
- `validateGeneratedWritingGuide` now runs `checkGuideTeacherLanguage` after parse (`writing-guide-model-output.ts:76+`). P2 must keep this generate-path gate. 1204 already merged into this worktree base — parallel-cook risk on `writing-guide.service.ts` is gone.

#### Confirmed Decisions
- Approach B + locks 1–10 unchanged
- Fail-closed T1 + stamp gate + T2 hash omit key unchanged
- No new endpoint / no version bump unchanged

#### Action Items
- [x] Carry #227 language-check preserve into P2 cook notes (do not drop `validateGeneratedWritingGuide`)
- [ ] Red-team delta session on post-#227 surface

#### Impact on Phases
- Phase 1: none
- Phase 2: preserve language-check on generate; rebase already includes 1204
- Phase 3: none

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-start.md, phase-02-wire-inventory-into-task-1-surfaces.md, phase-03-prewarm-inherit-and-live-smoke.md
- Decision deltas checked: 2 (#227 language-check preserve; 1204 merged so parallel-cook risk closed)
- Reconciled stale references: 0 (overlap note still historically true; execution risk gone)
- Unresolved contradictions: 0

<!-- slug: task-1-image-grounded-learning-content -->
