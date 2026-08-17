---
title: "Admin question dedicated edit page and editable generated learning content"
description: "Sửa câu hỏi trên /admin/questions/$questionId (không popup). Xem + PATCH writing guide, collocations, bài mẫu đã generate. 0 AI."
status: in-progress
priority: P2
effort: ~2.5d
branch: develop
issue: 216
tags: [feature, admin, frontend, backend, api]
blockedBy: []
blocks: [260815-0911-admin-generate-review-ai-surfaces-before-publish]
created: 2026-08-17
---

# Admin question dedicated edit page + editable generated learning content

## Overview

Admin **Sửa** rời Dialog → trang `/admin/questions/$questionId`. Create **giữ Dialog**. Trang load `GET /admin/questions/:id` (metadata only). 3 tab xem + sửa cache đã generate: writing guide, collocations, sample essay. 3 GET + 3 PATCH verb-route. **0 AI / 0 generate button.** Empty cache = empty state (không 404 cả trang).

Evidence: [scout-admin-web](./reports/scout-admin-web.md), [scout-admin-api](./reports/scout-admin-api.md), [researcher-01](./reports/researcher-01-admin-question-edit-ux.md), [researcher-02](./reports/researcher-02-learning-content-edit.md). Kongming GO 2026-08-17 — decisions dưới **cấm đảo**.

## Scope Challenge

HOLD SCOPE. Không `--yagni`. Ship đủ: dedicated edit route, GET `:id`, 3 GET + 3 PATCH, T1/T2 scaffold editors (không generic GET), lock section count/order, 3 Save + essay re-anchor, stay-on-metadata-save, create→`$id`, empty/stale/legacy banners, published spend warning (surface **và** metadata), archived GET/PATCH, generate persist CAS `sourceHash`.

**Cắt (non-goals, không phải trim request):** generate/force-regen; create page `/new`; nest surfaces vào `PATCH :id`; public lazy-gen GET; coi `sampleAnswer` là bài mẫu AI; hard-block publish; URL-persist list filters.

## Locked decisions (kongming GO 2026-08-17)

| # | Decision | Do not |
|---|----------|--------|
| 1 | Create = Dialog. Edit = `/admin/questions/$questionId` | Seed page từ list-row state |
| 2 | GET `:id` metadata only + 3 GET surface + 3 PATCH. 0 AI | 1 union PATCH; public GET |
| 3 | Extract public renderers props-only + structured editors. T1 4 + T2 5. Lock count/order. 3 Save + re-anchor | Generic GET editor; 1 global Save |
| 4 | PATCH guide/collo: leave essay stale + warn. PATCH essay restamps `sourceHash`. No-op **không** restamp `generatedAt` | Silent restamp essay hash; no-op đổi digest |
| 5 | Save metadata: **stay**. Create: navigate `$id` | Navigate-away sau Lưu |
| 6 | Empty cache = empty state, not page 404. No generate | "Bấm Tạo" / 260815 generate UI |
| 7 | GET stale-parseable = 200 + `validity`. 404 = absent/unparseable only | 260815 404-on-stale |
| 8 | Surfaces không nest vào `PATCH :id`. `sampleAnswer` ≠ AI essay | Dùng public lazy-gen |
| 9 | **Không** block toàn bộ 260815. Supersede **Phase 3 review dialog only**. 260815 giữ badges + publish warning. Generate lên page này *sau* | Viết lại dialog review; chặn Phase 1–2 260815 |
| 10 | Archived: GET/PATCH OK. Public vẫn 404 | Disable PATCH archived |
| 11 | Split `admin-question-learning-content.service.ts` nếu admin service phình | Re-provide `CollocationService` |

## Cross-Plan Dependencies

| Rel | Plan | What |
|-----|------|------|
| **blocks** (Phase 3 dialog **only**) | [`260815-0911-…`](../260815-0911-admin-generate-review-ai-surfaces-before-publish/plan.md) | 260815 Phase 1–2 (allowUnpublished + POST generate) **unblocked**. Phase 3 **drop review dialog**. This plan **owns** 3 GET surfaces (200+`validity`). 260815 Phase 2 **không** tạo GET 404-on-stale trùng. Badges + publish warning stay 260815. |

`blocks` frontmatter = Phase 3 dialog rewrite, **not** entire 260815.

## Phases

| # | Phase | Owner files | Effort | Deps | Status |
|---|-------|-------------|--------|------|--------|
| 1 | [API 0-AI: contracts, GET :id, 3 GET + 3 PATCH](./phase-01-start.md) | contracts + admin API + new learning-content service | 0.75d | — | Pending |
| 2 | [Dedicated edit page + form extract](./phase-02-dedicated-edit-page-and-form-extract.md) | web routes + form + list/pencil | 0.5d | 1 | Pending |
| 3 | [Surface view + structured editors](./phase-03-surface-view-and-structured-editors.md) | web tabs/editors (no generate) | 1.0d | 2 | Pending |
| 4 | [Amend 260815 + verify](./phase-04-amend-260815-and-verify.md) | 260815 plan files + `docs/system-architecture.md` | 0.25d | 1–3 | Pending |

1 → 2 → 3 → 4 sequential. **Không** 2 phase sửa cùng 1 file.

## Success Criteria

- [ ] Pencil → `/admin/questions/$id`; refresh/deep-link load `GET :id` (draft/published/archived)
- [ ] Create vẫn Dialog; success → navigate `$id`; Save metadata **không** rời trang
- [ ] 3 surface GET: 0 model calls; stale-parseable 200+`validity`; absent/unparseable 404 → empty tab (page không 404)
- [ ] 3 PATCH: parser validate; no-op không đổi `generatedAt`; guide/collo không restamp essay hash; essay PATCH restamp hash; published → spend warning
- [ ] T1 4 + T2 5 editors; section count/order locked; 3 Save + re-anchor stale essay; **0** generate button
- [ ] Save metadata published (prompt/task/type/image) → spend toast + invalidate surfaces
- [ ] Public generate persist CAS: không đè essay admin vừa restamp hash
- [ ] `sampleAnswer` vẫn field metadata; bài mẫu AI = `sampleEssayFrameworks` only
- [ ] `pnpm --filter @writebuddy/contracts test`; `pnpm --filter @writebuddy/api test` (full); `pnpm --filter @writebuddy/web typecheck` (build contracts trước nếu web đọc `dist`)

## Non-goals

Generate / force / "Tạo tất cả". `/admin/questions/new`. Public GET reuse. Nest surfaces vào `PATCH :id`. Hard-block publish. List filter URL. `sourceImageUrl` trên GET. Dirty `beforeunload` (optional confirm Back only).

## Docs impact

**Minor**, Phase 4 only: `docs/system-architecture.md:214-215` — route `/admin/questions/$questionId` + GET `:id` + 6 surface verb-routes. Không changelog nội bộ.

## Red Team Review

### Session — 2026-08-17
**Findings:** 15 sau dedup (3 reviewer). **Accepted: 14, Rejected: 1 bundle**
**Severity breakdown:** 2 Critical, 8 High, 5 Medium (pre-dedup raw 27)

User: apply accepted.

| # | Finding | Sev | Disp | Applied To |
|---|---------|-----|------|------------|
| 1 | Public `generateOnDemand` `updateOne` không CAS `sourceHash` → AI đè essay QC | Crit | Accept (CAS only) | Phase 1 |
| 2 | 260815 phase-02 vẫn 3 GET 404-on-stale; Phase 4 amend muộn | Crit | Accept | 260815 phase-02 **ngay**; Phase 4 note done |
| 3 | Save metadata prompt/task/image stale essay, 0 cascade/invalidate | High | Accept | Phase 1 `update()` + Phase 2 |
| 4 | Re-anchor chết: `!dirty` + floor 250 trên cache 210–249 | High | Accept | Phase 1 skip floor; Phase 3 nút Gắn lại hash |
| 5 | `parseGeneratedWritingGuide` không throw — step "map throw" nuốt 400 | High | Accept | Phase 1 |
| 6 | No-op `JSON.stringify` vs strip `body.collocations` restamp `generatedAt` | High | Accept | Phase 1 |
| 7 | Generic GET 200 không tồn tại (parser T1/T2) | Med | Accept | Phase 3 cắt generic success |
| 8 | status/watermark/archive chỉ invalidate list | Med | Accept | Phase 2 |
| 9 | Reuse `currentEntry` = 404-on-stale | High | Accept | Phase 1 helper riêng |
| 10 | `getById` thiếu null-check → 500 | Med | Accept | Phase 1 |
| 11 | Spread Mongo essay lộ `sourceHash` | Med | Accept | Phase 1 mapper |
| 12 | Create→`$id` 3 tab empty (0 cache, 0 generate) | High | Accept (docs) | Phase 3 copy; không thêm generate |
| 13 | Clone public fetch → không `ApiHttpError` | Med | Accept | Phase 3 |
| 14 | 260815 `hasWritingGuide` version-only | High | Accept | 260815 phase-01 **ngay** |
| 15 | Public spend 0-auth / log `system` / skipLazyGen / cấm PATCH published | High | **Reject** | Lock: warn, không disable lazy-gen, không 409 published |

**Rejected rationale:** user + kongming lock #4/#6 — banner, không skip-lazy-gen / unpublish / humanEdited flag. Attribution public GET = 260815 F12, ngoài scope.

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01..04, 260815 plan.md + phase-01 + phase-02
- Decision deltas: 12 accepted
- Reconciled: GET 404-on-stale (260815 phase-02), hasWritingGuide parse, 8-kinds→T1/T2, parser `{ok}`, no-op parsed==parsed, re-anchor, CAS persist, metadata cascade, empty copy 196, ApiHttpError clone
- Unresolved contradictions: 0

## Open questions

None blocking. Word floor PATCH content = official 150/250; re-anchor skip floor. List filter reset = accept. Rejected skipLazyGen / 409 published — keep lock warn.
