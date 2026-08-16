# Pre-Landing Review — official ship develop → main (v0.0.44)

Date: 2026-08-16  
Role: code-reviewer (Staff, production-readiness)  
Branch: `develop` @ `8e2e6e6` vs `origin/main` @ `8f0b638`  
Mode: two-pass checklist (`base` + `web-app`). Read-only.

## Scope

Product delta sau v0.0.43 (đã trên main): issue #204 / PR #205 — hạ collocation `xl` 1280 → `lg` 1024.

| File | Role |
| --- | --- |
| `apps/web/src/app/components/essay-submission/essay-submission-layout.ts` | new helper |
| `apps/web/src/app/components/EssaySubmission.tsx` | wire 1 `layout` object |
| `apps/web/test/essay-submission-layout.test.ts` | new matrix + source-read |
| `docs/design-guidelines.md` | +1 dòng submit 3 cột từ `lg` |
| `plans/260816-1558-show-ipad-collocation-right-frame/**` | plan |
| `plans/journals/*ipad-collocation*` | journal |
| `plans/reports/*ipad-collocation*` + prewarm `20260816-*` | reports (docs-only) |

LOC product ~150. Không đụng API/contracts/DeviceGuard/Full Test exam pane.

**Diff method:** runtime không có Bash/`git diff`. Reconstruct từ refs + file read + commit log. Graph sau `release(v0.0.43)` `5639cff`: FF origin/develop (PR #205), `docs(prewarm)` `8dcc456`, merge main `8e2e6e6`. feat/204 commit `e455589`. Confidence file-list ~90%.

## Scout (trước Pass 1)

Dependents:
- `EssaySubmission` chỉ mount từ `submit.$questionId.tsx` (official + custom + retry).
- Full Test exam pane `full-test-session.tsx:173-200` = 45/55 prompt+textarea. Không import component `EssaySubmission`. Không collo.
- Retry Task 2 `full-test-results.tsx:85-87` → `/submit?fullTestTask2Retry` → cùng helper. Collo hiện ≥1024. **Intended** (user lock / plan AC).
- DeviceGuard `product-device-guard.tsx:17-20` vẫn 768 / 1280 portrait. Landscape 1180 = supported (`product-device-guard.test.ts:21-25`).
- Panel mount → `GET /writing-questions/:id/collocations` (`writing-questions.controller.ts:70-84`, no AuthGuard). Cùng path `xl` cũ; cohort iPad nở. Query `enabled` tắt `custom`/`fallback-*` (`server-state-query-options.ts:208-209`).
- Render collo = text node (`collocation-suggestions-panel.tsx:163-164`). Không `innerHTML`.
- `useMediaQuery` CSR init đọc `matchMedia` (`use-media-query.ts:3-6`). Không SSR flash.
- Không `autoSaveId` trên ResizablePanel — `defaultSize` mỗi mount.
- FAB `fixed` bottom-right trên `/submit` (`global-feedback-fab.tsx:102`). 22% @1024 ≈ 225px. Red-team reject move. Không reopen.
- `fallback-*`: `isCustomQuestion=false` → 3 cột + generic. Predicate giữ. Out of scope.
- Prewarm reports: không URI/token/key.

Verified non-issues: DeviceGuard nguyên; exam pane nguyên; minSize 15/40/15 nguyên; 22+56+22=100 khóa 1 object (hết class 122).

## Spec compliance

| # | AC | Status | Evidence |
|---|----|--------|----------|
| 1 | Official ≥1024 → 3 cột, `#collocations` mount | PASS | helper `:23-33`; `EssaySubmission.tsx:441-444` |
| 2 | Custom ẩn collo mọi width | PASS | helper `:24`; predicate `:144` |
| 3 | Width <1024 chỉ editor | PASS | helper `:46-52`; width `isLg ? 1024 : 1023` `:294-297` |
| 4 | Full Test exam pane không collo | PASS | `full-test-session.tsx:173-200` |
| 5 | Retry không thêm flag ẩn collo | PASS | submit chỉ `enableSampleMode={fullTestTask2Retry !== true}` `:167` |
| 6 | `isXl` / `min-width: 1280px` khỏi `EssaySubmission.tsx` | PASS | grep 0; test `:58-61` |
| 7 | Helper test Mini/Air/Pro × official/custom | PASS | 10-row + sum 22/56/22 · 22/78 · 100 |
| 8 | Không đổi DeviceGuard / Auth / contracts | PASS | guard 768/1280; không endpoint mới |

Verdict Stage 1: **PASS**. Không extra product.

## Pre-Landing Review

Pre-Landing Review: No issues found.

**CRITICAL** (blocking): none.

Pass 1 checklist:
- Injection/XSS: panel text nodes; `encodeURIComponent` trên fetch id. Không `dangerouslySetInnerHTML` mới.
- Race: không shared write mới. Query cache + in-flight dedupe pre-existing.
- Authz: không route/endpoint mới. Submit vẫn Clerk (`submit.$questionId.tsx:59-65`).
- Layout: 1 `layout` object cho mount + `defaultSize`. Không path 22+78+22=122.
- Secrets: prewarm JSON/MD không URI/key.

**Issues** (non-blocking): none.

Pass 2: magic 1024/22/56/78 nằm named const helper. Test cover threshold + invariant. Source-read không khóa chuỗi `getEssaySubmissionLayout(` — static review `:31,:294-297,:326,:441` đủ cho landing này (suppress “tighter assertion”).

## Residual (không phải finding)

- Production luôn truyền 1024\|1023. Matrix Mini/Air/Pro = cùng branch helper.
- QA Mini Safari / FAB overlap chưa chạy (Clerk hết hạn — journal). Không block AC code.
- Root `package.json` vẫn `0.0.43`. Bump `0.0.44` thuộc bước version của ship, không phải defect feature.
- GET gen-on-miss public + cold-cache iPad: ngoài scope #204; không đòi AuthGuard.

## Plan follow-up

Phase 1/2 plan = Completed. Không recommend cắt scope user đã ship (ratio 22/56/22, predicate custom, retry hiện collo).

Docs impact: minor — 1 dòng guidelines. Prewarm reports docs-only.

## Metrics

- Type: helper thuần, không `any`.
- Test: tester cùng ngày 12/12 layout + 157/157 web; typecheck web exit 0. Session này không re-exec (không Bash).
- Lint: 0 disable/`any` mới trong product files.
- Web test glob `test/*.test.ts` include file mới.

## Unresolved

- QA tay Mini Safari landscape + FAB đáy panel đã làm chưa? Không đổi verdict code.

Status: DONE  
Summary: Official v0.0.44 product delta = iPad collo `lg` 1024. Helper+wiring khớp AC; 0 critical / 0 informational.  
Concerns/Blockers: none.
