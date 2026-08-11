---
title: "Port PR162 image-upload from main to develop"
description: "develop vẫn còn Image URL trong popup Sửa câu hỏi vì lag main PR #162; cherry-pick upload + reconcile GPT Image 2 remove-watermark"
status: completed
priority: P1
effort: 2h
tags: [admin, port, develop-lag, r2, upload, gpt-image-2]
created: 2026-08-11
blockedBy: []
blocks: []
---

# Port PR162 image-upload from main to develop

## Kongming Advisory (2026-08-11) — MUST APPLY IN COOK

Verdict: **GO** — port, không greenfield.

1. **NO-GO cook** `plans/260810-2012-admin-question-image-upload-replace-url-field/` (đã **cancelled**). Feature ship production trên `main` qua PR #162 / issue #161.
2. **Strategy mặc định: cherry-pick** `a5d0cc14` rồi `832ffa9a` lên branch từ `develop`. Không merge whole `main` (kéo Task2 rewrite #143 ngoài scope). Không reimplement tay.
3. **Conflict cookbook (2 file code):**
   - `admin-writing-questions.service.ts`: **giữ** develop GPT path (`removeWatermarkFn` + `remove-watermark-via-gpt-image-2`); **thêm** `uploadImage()` + key helpers từ main. `removeWatermark` = download pipeline → GPT clean → `uploadR2`. `uploadImage` = `uploadR2` only.
   - `use-admin-question-mutations.ts`: **giữ** toast/timeout GPT; **thêm** `uploadImageMutation`.
4. **Không bỏ `832ffa9a`:** sau manual upload, disable remove-watermark + Save gửi `sourceImageUrl: null` — trên develop GPT đắt/chậm, revert hazard nghiêm trọng hơn main.
5. Failure mode #1: resolve conflict lấy full service từ main → **xóa GPT #164**. Assert import + tests GPT còn xanh.

## Problem diagnosis (verified 2026-08-11)

| Branch | Image URL input | `uploadImage` | Remove-watermark engine |
|--------|-----------------|---------------|-------------------------|
| `origin/main` (prod deploy) | **Đã bỏ** — Copy + upload + `didManualUpload` | `@Post('upload-image')` | pipeline magick (`pipeline.removeWatermark`) |
| `develop` (user đang đứng) | **Còn** label `Image URL` | **Không** | GPT Image 2 (`removeWatermarkFn`) |

- Merge `3a46e63d` **không** là ancestor của `develop`.
- Deploy API chỉ từ `main` (`.github/workflows/deploy-api.yml`) → **prod đã đúng UX**; user thấy Image URL vì dev trên **develop**.
- Plan greenfield cũ status **cancelled** — pointer sang plan này.

## Desired Outcome

- Trên `develop`: popup `Thêm/Sửa câu hỏi` **không** còn `<Input>` text `Image URL`.
- Có Copy Image URL + `Tải ảnh khác lên` (upload R2) như main.
- Endpoint `POST /admin/questions/upload-image` có trên develop API.
- Remove-watermark **vẫn GPT Image 2** (không regress #164).
- Sau manual upload + Save: PATCH có `sourceImageUrl: null`; pre-save window disable remove-watermark.

## Constraints

- Target base branch: **`develop`** (PR into develop, không main — main đã có upload).
- Source of truth: commits `a5d0cc14` + `832ffa9a` trên `origin/main` / branch `feat/161-admin-question-image-upload`.
- Không greenfield rewrite tests/hardening; lấy nguyên diff đã ship.
- Không port GPT Image 2 ngược lên main trong plan này (backlog riêng).
- Không port Task2 rewrite #143.

## Non-Goals

- Reimplement upload từ plan 260810-2012.
- Merge toàn bộ main → develop.
- Orphan R2 cleanup / drag-drop / multi-image.
- Đổi dewatermark engine (giữ GPT trên develop).

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Cherry-pick PR #162 feature + fix lên develop | P1 |
| 2 | Reconcile `service.ts` + mutations với GPT #164 | P1 |
| 3 | Tests upload + remove-watermark GPT xanh; smoke UI | P1 |

## Phases

| # | Phase | Status | Depends |
|---|-------|--------|---------|
| 1 | [Branch + cherry-pick feat `a5d0cc14`](./phase-01-start.md) | Completed | — |
| 2 | [Cherry-pick fix `832ffa9a` + reconcile GPT](./phase-02-cherry-pick-pr162-and-reconcile-gpt-watermark.md) | Completed | 1 |
| 3 | [Tests and smoke verification](./phase-03-tests-and-smoke-verification.md) | Completed | 2 |

## Related commits / issues

- Shipped main: PR https://github.com/vinh19410/Ieltswritingaigrader/pull/162 — issue #161 CLOSED
- Develop GPT path: PR #164 / commit `28638829`
- Cancelled greenfield plan: `plans/260810-2012-admin-question-image-upload-replace-url-field/`

## Files to touch (from PR #162)

| Path | Action |
|------|--------|
| `apps/api/src/admin/admin-writing-questions.controller.ts` | Port `@Post('upload-image')` |
| `apps/api/src/admin/admin-writing-questions.service.ts` | **Hand-merge**: keep GPT + add `uploadImage` |
| `apps/api/src/admin/admin-writing-questions.upload-image.test.ts` | Add (missing on develop) |
| `packages/contracts/src/admin-writing-questions-contracts.ts` | Port `sourceImageUrl: z.null().optional()` + upload response type |
| `apps/web/src/app/api-client.ts` | Port `uploadAdminQuestionImage` |
| `apps/web/src/app/hooks/use-admin-question-mutations.ts` | **Hand-merge**: keep GPT toast + add upload mutation |
| `apps/web/src/app/components/admin-question-form-dialog.tsx` | Port no-URL + copy/upload + `didManualUpload` |
| `apps/web/src/app/components/admin-question-form-fields.tsx` | Port preview actions (copy/upload) |
| `apps/web/src/app/components/admin-question-image-upload.test.ts` | Add |
| `apps/web/src/app/components/admin-questions-list.tsx` | Port any wiring if present in commit |

## Acceptance Criteria

- [x] Popup create+edit trên develop: **không** còn input label `Image URL`.
- [x] Có button Copy (`aria-label="Copy Image URL"`) + `Tải ảnh khác lên`.
- [x] `POST /admin/questions/upload-image` tồn tại, admin-auth.
- [x] Manual upload edit → Save body chứa `sourceImageUrl: null`.
- [x] Pre-save: remove-watermark disabled khi `didManualUpload` (832ffa9a).
- [x] Remove-watermark vẫn GPT (log/model `gpt-image-2` hoặc inject `removeWatermarkFn`; tests GPT + remove-watermark xanh).
- [x] Upload tests từ main chạy xanh trên develop.
- [x] Không regress GPT file set từ `28638829`.

## Open Questions

None — diagnosis verified against git/main/develop/deploy workflow.

## Success Criteria

- [ ] develop là **superset**: upload (main) + GPT watermark (develop).
- [ ] User mở popup Sửa câu hỏi trên develop local: không thấy Image URL text field.
- [ ] Plan 260810-2012 stays cancelled; no greenfield cook.

<!-- slug: port-pr162-image-upload-from-main-to-develop -->

## Validation Log

### Verification Results (vibe agent, 2026-08-11)
- Claims checked: 12
- Verified: 12 | Failed: 0 | Unverified: 0
- Tier: Standard
- Evidence:
  - `admin-question-form-dialog.tsx:262` still has `label="Image URL"` on develop
  - `admin-writing-questions.service.ts` has `removeWatermarkFn` + GPT import; **no** `uploadImage`
  - No `upload-image` route on develop controller
  - Commits `a5d0cc14` + `832ffa9a` exist; **not** ancestors of develop (`merge-base --is-ancestor` exit 1)
  - GPT file set present: `remove-watermark-via-gpt-image-2.ts` + tests
- Decisions (from issue #165 + plan; no open questions):
  - Cherry-pick only (no greenfield, no whole-main merge)
  - PR base = `develop`
  - Hand-merge service/mutations: keep GPT, add upload
- Recommendation: proceed to cook

### Whole-Plan Consistency Sweep
- plan.md + 3 phases consistent on commits, conflict cookbook, AC
- Cancelled greenfield plan referenced correctly
- Unresolved contradictions: none

## Red Team Review

| ID | Severity | Finding | Disposition | Rationale |
|----|----------|---------|-------------|-----------|
| RT1 | High | Conflict resolve takes main service wholesale → deletes GPT #164 | Accept (already mitigated) | Phase 1 steps 4-5 + assert import/tests; Kongming failure mode #1 |
| RT2 | High | Skip `832ffa9a` → pre-save GPT overwrite after manual upload | Accept (already mitigated) | Phase 2 mandatory + FE/API tests |
| RT3 | Medium | Cherry-pick also carries old plan markdown under 260810-2012 | Reject | Noise only; status cancelled; no runtime effect |
| RT4 | Medium | Contracts `sourceImageUrl: null` only clear-write — wrong if develop already allows URL write | Reject | Match main ship pattern; verified by 832ffa9a intent |
| RT5 | Low | Develop PR CI may not mirror main checks | Accept (document) | Phase 3: attach local test output; watch required checks |

### Whole-Plan Consistency Sweep
- Accepted mitigations already in phase steps/AC
- Unresolved contradictions: none
- Ready for implementation: yes
