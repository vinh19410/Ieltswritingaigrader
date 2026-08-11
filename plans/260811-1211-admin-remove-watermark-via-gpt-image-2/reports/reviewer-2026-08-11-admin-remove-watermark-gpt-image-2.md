# Code Review: Admin remove-watermark via GPT Image 2

**Branch:** `feat/163-admin-remove-watermark-gpt-image-2`  
**Worktree:** `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-163-admin-remove-watermark-gpt-image-2`  
**Date:** 2026-08-11  
**Reviewer:** code-reviewer (staff)  
**Verdict:** **REQUEST_CHANGES**

## Scope

- Files (pending, unstaged + untracked):
  - NEW `apps/api/src/admin/remove-watermark-via-gpt-image-2.ts` (140 LOC)
  - NEW `apps/api/src/admin/remove-watermark-via-gpt-image-2.test.ts` (109 LOC)
  - MOD `apps/api/src/admin/admin-writing-questions.service.ts`
  - MOD `apps/api/src/admin/admin-writing-questions.remove-watermark.test.ts`
  - MOD `apps/api/src/admin/admin.module.ts` (comment only)
  - MOD `apps/web/src/app/hooks/use-admin-question-mutations.ts`
- LOC delta (git numstat staged-style on modified): ~4.3k inserted across tests/service/FE (majority test)
- Focus: recent pending implementation vs plan `plans/260811-1211-admin-remove-watermark-via-gpt-image-2/`
- Scout findings: crawler/scripts untouched; Nest route + guards unchanged; residual spike deferred_staging; typecheck fails on production factory wiring

## Overall Assessment

Engine swap đúng hướng: pure helper + injectable `RemoveWatermarkFn`, giữ download/R2/self-heal/atomic, crawler magick không đụng, FE toast human-verify, unit tests 29/29 pass. **Block ship vì `pnpm --filter @writebuddy/api typecheck` fail** (TS2322). Unit tests (tsx) không bắt lỗi này.

## Acceptance criteria

| # | Criterion | Result | Evidence |
|---|-----------|--------|----------|
| 1 | Admin path uses gpt-image-2, not magick | **PASS** | `admin-writing-questions.service.ts:316` gọi `this.removeWatermarkFn`; helper `GPT_IMAGE_2_MODEL='gpt-image-2'` (`remove-watermark-via-gpt-image-2.ts:6,111`); test assert magick not called (`remove-watermark.test.ts:276-290`) |
| 2 | R2 reuse / self-heal / atomic fail preserved | **PASS** | Tests R2 key reuse, YouPass self-heal, manual key, fail paths no `updateOne` (`remove-watermark.test.ts:112-311`); service logic `271-342` unchanged structure |
| 3 | OpenAI fail → 500, Mongo unchanged | **PASS** | catch → `InternalServerErrorException` before `updateOne` (`service.ts:318-335`); test GPT fail (`remove-watermark.test.ts:257-274`) |
| 4 | Unit tests mock OpenAI (no network) | **PASS** | Helper injects `GptImage2EditClient`; service third-arg mock; focused suite 29 pass, 0 fail |
| 5 | Crawler magick untouched | **PASS** | `git diff` name-only: only admin + FE hooks; no `writing-question-crawler/` |
| 6 | FE toast reminds verify chart data | **PASS** | `use-admin-question-mutations.ts:78-80` |
| 7 | Logs include model + duration | **PASS** (partial vs plan) | ok/fail log `model=${GPT_IMAGE_2_MODEL}` + `ms=` (`service.ts:320-337`). Plan cũng muốn `quality` + error code — missing (nit) |
| (e) | No new type/lint issues | **FAIL** | `pnpm --filter @writebuddy/api typecheck` → TS2322 |
| Auth | AuthGuard + AdminGuard | **PASS** | class-level `@UseGuards` (`controller.ts:42`); guard-wiring test still lists `removeWatermark` |

## Critical Issues (must fix)

### C1. Typecheck fail: `OpenAI` ⊄ `GptImage2EditClient`

- **Where:** `remove-watermark-via-gpt-image-2.ts:138` (`createDefaultRemoveWatermarkViaGptImage2`)
- **Error:**
  ```
  TS2322: Type 'OpenAI' is not assignable to type 'GptImage2EditClient'.
  ... output_format: Type 'string' is not assignable to type '"png" | "jpeg" | "webp" | null | undefined'
  ```
- **Cause:** Mock client type nới `output_format`/`quality`/`size` thành `string`; function-param contravariance → real SDK client không assign được vào narrow mock interface.
- **Impact:** `pnpm --filter @writebuddy/api typecheck` exit 1; `nest build` cũng fail khi compile TS. Runtime tsx tests **không** bắt.
- **Fix (pick one, prefer a):**
  1. Thu hẹp `GptImage2EditClient` body fields về literal unions SDK (`output_format?: 'png' \| 'jpeg' \| 'webp' \| null`, tương tự quality/size).
  2. Hoặc `client as GptImage2EditClient` tại factory (kém sạch hơn).
  3. Hoặc deps nhận `OpenAI | GptImage2EditClient` / generic.
- **Verify:** `pnpm --filter @writebuddy/api typecheck` green + re-run focused tests.

## High Priority (should fix before ship)

### H1. Residual fidelity gate vẫn `deferred_staging`

- **Where:** `plans/.../reports/spike-gpt-image-2-fidelity.md` — spike chỉ sample **đã clean**; residual chart numbers chưa verify.
- **Impact:** Risk chính của feature (model invent số chart) chưa có evidence production-like. Toast human-check mitigates nhưng không thay residual sample.
- **Disposition:** Plan RT1 accept + toast — **không block code merge nếu product accept**, nhưng **staging checklist bắt buộc trước trust admin button trên residual YouPass**. Document rõ trong PR.

### H2. Untracked binary artifacts cạnh source

- **Where:** worktree root `marathon-table-no-watermark.png`, `tmp-watermark-removal/` (gồm spike output ~994KB).
- **Impact:** Dễ lọt commit/PR noise; không thuộc runtime app.
- **Fix:** Đảm bảo `.gitignore` / không `git add` các path này; giữ spike output trong plans/tmp nếu cần.

## Medium Priority

### M1. Log thiếu `quality` (và error code) so với plan AC

- Plan: log `model, quality, duration, error code nếu có`.
- Code: chỉ `model` + `ms` (+ message text).
- User AC chỉ yêu cầu model + duration → **không block** theo user AC; align plan nếu muốn.

### M2. Không assert MIME/toFile wiring trong unit test

- Helper detect JPEG/WebP magic (`remove-watermark-via-gpt-image-2.ts:69-84`) không có test; happy path chỉ PNG.
- Risk thấp (default PNG đúng YouPass/R2); optional coverage.

## Low / Nit

- N1. `api-client.ts:817-820` comment vẫn generic “watermark-removal” (không bắt buộc đổi).
- N2. `@Optional() removeWatermarkFn` không custom DI token — Nest optional + type-erased function OK khi không provider; pattern hơi mỏng nhưng khớp KISS + test inject positional.
- N3. `AdminWritingQuestionsService` ~444 LOC (pre-existing bloat); change này không cần modularize ngay.
- N4. Concurrent double-click admin → double OpenAI bill: pre-existing; FE disable-while-pending mitigates.

## Edge Cases (scout)

| Edge | Assessment |
|------|------------|
| Missing `OPENAI_API_KEY` at call | Lazy client throws → 500, DB unchanged ✅ (`createGptImage2OpenAiClient` 56-58) |
| Empty image buffer | Throw before API ✅ |
| No b64_json / moderation throw | Rethrow → 500 ✅ |
| Magick residual path | Admin không fallback magick ✅ |
| Proxy timeout <180s | Ops note in spike report; FE error toast ambiguous ✅ pre-existing |
| FE AbortSignal short timeout | `removeAdminQuestionWatermark` no signal ✅ |
| contentHash stability | Tests assert not recomputed ✅ |

## Positive (risk calibration only)

- Injectable pure helper + dedicated client (timeout 180s, maxRetries 0) tách grading client — đúng kongming lock.
- Atomic order download → GPT → uploadR2 → `$set` giữ nguyên.
- Tests cập nhật mock GPT + explicit “magick not called”.

## Recommended Actions

1. **Fix C1** type assignability; green `pnpm --filter @writebuddy/api typecheck`.
2. Re-run focused tests:
   ```bash
   pnpm --filter @writebuddy/api exec node --import tsx --test \
     src/admin/remove-watermark-via-gpt-image-2.test.ts \
     src/admin/admin-writing-questions.remove-watermark.test.ts \
     src/admin/admin-writing-questions.controller.guard-wiring.test.ts
   ```
3. PR body: residual staging checklist (H1); do not commit tmp/spike PNGs (H2).
4. Optional: log `quality=medium`; JPEG/WebP unit cases.

## Metrics

- Focused tests: **29 pass / 0 fail**
- Typecheck: **FAIL** (1 error TS2322)
- Crawler diff: **none**
- Public HTTP contract: **unchanged** (`POST :id/remove-watermark`)

## Plan task status (recommendation only — no plan mutation)

- Phase 1 helper + tests: complete modulo C1 typecheck
- Phase 2 wire service: complete
- Phase 3 FE toast + tests: complete; residual manual verify deferred
- Plan AC residual spike: deferred_staging (accepted RT1)

## Unresolved Questions

- Product có ship admin button lên residual YouPass **trước** staging residual fidelity check không? (H1)
- Proxy/LB prod read timeout path admin đã ≥180–240s chưa? (ops, non-code)

---

**Overall: REQUEST_CHANGES**

Status: DONE_WITH_CONCERNS  
Summary: Implementation đúng engine-swap + AC hành vi; block vì typecheck TS2322 factory OpenAI→GptImage2EditClient.  
Concerns/Blockers: C1 typecheck must fix; H1 residual fidelity ops; H2 untracked binaries.
