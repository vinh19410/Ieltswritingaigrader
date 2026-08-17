---
title: "Admin question detail: nút Re-generate learning content khi framework version đổi"
description: "MERGED 2026-08-17 vào plans/260815-0911-admin-generate-review-ai-surfaces-before-publish (Phase 4–5); issue #218 đóng duplicate của #196. Nội dung dưới đây giữ nguyên làm hồ sơ — KHÔNG cook plan này."
status: cancelled
priority: P2
effort: "1d"
branch: develop
issue: 218
tags: [admin, frontend, writing-questions, ai-framework, learning-content]
blockedBy: [260815-0911-admin-generate-review-ai-surfaces-before-publish]
blocks: []
created: 2026-08-17
---

# Admin question detail: nút Re-generate learning content khi framework version đổi

## Overview

Owner request (VI verbatim): "khi đổi framework version thì sẽ hiển thị button re-generate ở màn hình admin question detail để tạo lại data với theo framework mới".

Hiện trạng (verified by scout 2026-08-17): edit page `/admin/questions/$questionId` đã có 3 tab learning content (guide / collocations / essay) với `validity: current|stale|legacy` do API tính sẵn (`apps/api/src/admin/admin-question-learning-content.service.ts:92,107,120,128`). Khi framework version đổi:

- **Guide / collocations**: cache cũ còn, stamp `version` ≠ constant hiện tại → tab hiện **stale banner**. Copy hiện chỉ đạo "Chỉnh sửa rồi Lưu để restamp" (thủ công, không tốn AI) — không có đường AI regenerate.
- **Essay**: map `sampleEssayFrameworks` keyed theo version — bump version → entry mới **vắng** → GET 404 → tab hiện **EMPTY state**, copy hiện ghi "Plan này không có nút Tạo... generate lại ở plan 196" (`admin-question-learning-surface-shared.tsx:43-46`).

Giải pháp (kongming GO 5/5 fork, checkpoint 2026-08-17): nút **"Tạo lại theo framework hiện tại"** per-surface trên 3 tab, gọi 3 POST generate endpoint do plan `260815-0911` (issue #196) Phase 2 cung cấp. Plan này **web-only** — không đụng API.

## Cross-Plan Relationships

| Plan | Quan hệ |
|------|---------|
| `260815-0911-admin-generate-review-ai-surfaces-before-publish` (todo, issue #196) | **blockedBy.** Chỉ phụ thuộc **Phase 1–2** của nó (service layer allowUnpublished/force/dedupe + 3 POST `/admin/questions/:id/generate-writing-guide\|generate-collocations\|generate-sample-essay`). Phase 3 của nó (list badges + publish warning) không ràng buộc plan này. Nó đã ghi "Nút generate per-surface = follow-up gắn lên edit page" — plan này chính là follow-up đó. Đã cập nhật bidirectional `blocks:` trong frontmatter plan đó. |
| `260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework` (in-progress) | Context, không block: plan đó bump framework version constants (nguồn trigger của nút này). Nút đọc `validity` động — không phụ thuộc giá trị version cụ thể. |
| `260817-1012-admin-question-dedicated-edit-page-...` (completed) | Nền đã ship: edit page + 3 tab + GET surface + `validity` semantics. |

**Điều kiện khởi động:** 0911 Phase 1–2 phải merge trước khi cook plan này (web gọi endpoint chưa tồn tại → 404).

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Essay tab: version bump → empty state có nút Re-generate → POST generate → entry tạo ở version hiện tại, `validity: current` | P1 |
| 2 | Guide/collocations tab: stale (version stamp cũ) → nút Re-generate cạnh stale banner → POST → `validity: current` | P1 |
| 3 | Confirm dialog trước spend (cảnh báo token AI + cascade: regen guide/collocations làm essay stale) | P1 |
| 4 | Essay legacy → nút Re-generate = đường migration legacy → framework entry | P2 |
| 5 | Archived question: nút disabled | P2 |

## Non-Goals

- **Không** làm API work (endpoints, service, throttle, contracts mới) — thuộc 0911 Phase 1–2.
- **Không** expose `force=true` (QC same-version re-roll) trên UI này — scope 0911 Goal 4. Nút chỉ dùng get-or-generate idempotent; version-change là cache-miss tự nhiên.
- **Không** thêm nút generate cho empty **guide/collocations** (chưa từng generate ≠ version change — workflow pre-publish của 0911). Empty copy 2 tab đó giữ nguyên chỉ đạo plan 196.
- **Không** thêm polling / job queue / disable tab-switching — spinner + invalidate-on-error đủ cho admin flow (kongming: baseline đủ).
- **Không** thêm nút "Regenerate tất cả" aggregate — per-surface giữ đơn giản; thứ tự tuần tự (nếu cần) admin tự bấm.

## Key Design Decisions (kongming-reviewed 2026-08-17)

| Fork | Quyết định | Lý do / Alternatives bị loại |
|------|-----------|------------------------------|
| Dependency | blockedBy 0911 (Phase 1–2), KHÔNG duplicate endpoint, KHÔNG merge vào 0911 Phase 3 | Standalone = conflict + waste với 0911 Phase 2; merge = scope creep vào plan đã định nghĩa "follow-up tách riêng". Đau immediately → giải pháp là cook 0911 Phase 1–2 trước (~1–1.5d), không phải bypass. |
| Button visibility | Guide/collocations: `validity === 'stale'`. Essay: `stale OR legacy OR empty` | Strict version-change-only sẽ giấu nút đúng chỗ essay bump rơi vào (empty 404). Essay empty = hậu quả trực tiếp của version bump (hoặc chưa generate lần nào — cùng một hành động POST). Guide/collocations empty = never-generated, không phải version change → out. |
| Regenerate semantics | POST **không** `force` | get-or-generate freshness gate tái sinh khi version mismatch (`writing-guide.service.ts:245`); essay cache-miss ở key version mới — không đường nào trả stale-content cũ. Force chỉ dành QC re-roll (0911 finding 5 rủi ro dedupe nuốt force). |
| Long-request UX | Sync POST + button spinner + disable khi pending + invalidateQueries trên **cả success lẫn error** | Generation 15–60s (essay ~90s lạnh), proxy ~100s. Server có thể hoàn thành sau timeout client → stale cache phải không được giấu write đã land (precedent remove-watermark `use-admin-question-mutations.ts:139-144`). Polling = nice-to-have, phase sau. |
| Essay stale có 2 remedy | Giữ "Gắn lại hash" (free, text không đổi) + thêm Re-generate (paid, confirm) | Re-anchor là remedy đúng cho hash drift không đổi nội dung; regenerate cho version đổi / muốn bài mới. 2 nút phân biệt rõ copy. |
| Archiving | Disable nút khi question `archived` | 0911 finding 15: archived read-only. Edit page đã có `status` prop truyền xuống tab. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Web data layer: verify contracts + api-client + mutation hooks](./phase-01-web-data-layer.md) | pending |
| 2 | [Tab UI: RegenerateSurfaceButton + confirm dialog + placement + copy](./phase-02-web-api-client-and-mutation-hooks.md) | pending |
| 3 | [Tests + docs + final verification](./phase-03-tab-ui-regenerate-buttons-tests-docs.md) | pending |

Ghi chú filenames: phase-02/phase-03 giữ tên stub do `ak plan add-phase` sinh (mục tiêu tự tài liệu hóa phần tiêu đề + nội dung).

## Success Criteria

- [ ] Essay framework bump (entry version mới vắng): essay tab empty state hiện nút "Tạo lại theo framework hiện tại" → POST → nội dung mới, `validity: current`, entry ghi đúng `sampleEssayFrameworks[<version hiện tại>]`
- [ ] Guide/collocations version bump: stale banner + nút Re-generate → POST → `validity: current` (stamp version mới)
- [ ] Regen guide/collocations xong → essay tab flip stale (cascade) → essay tab hiện nút Re-generate (invalidate đúng `["admin","question-surface",id,"sample-essay"]`)
- [ ] Essay legacy: nút Re-generate tạo framework entry (migration), banner legacy biến mất sau invalidate
- [ ] Confirm dialog hiện trước mọi POST (spend + cascade warning); double-click bị chặn bởi pending state
- [ ] Archived: nút render disabled
- [ ] Mutation error → invalidate vẫn chạy + toast lỗi (server có thể đã land)
- [ ] `pnpm run typecheck` + `pnpm test` (web affected) green; không test nào bị weakening

## Risks / Rollback

- **0911 chưa cook** (đang todo): plan này không thể chạy trước endpoint. Signal: POST 404 khi smoke. Response: cook 0911 Phase 1–2 trước (unblocked, ~1–1.5d).
- **Response contract drift** giữa 0911 Phase 2 spec và implementation thật: Phase 1 bước đầu tiên là verify contract từ code thật sau khi 0911 merge (endpoint path, response shape `surface + validity`). Nếu thiếu types POST response trong `@writebuddy/contracts` → thêm minimal types (việc duy nhất đụng packages/contracts, contingency).
- **Proxy timeout essay ~90s lạnh**: mutation error nhưng server đã land → invalidate-on-error + retry an toàn (idempotent, cache-hit trả nhanh không spend lần 2).
- **User rời tab giữa chừng generation**: mutation vẫn chạy nền, invalidation cập nhật cache khi xong — chấp nhận cho MVP; không thêm polling.
- Rollback: revert PR — không schema change, không API change, cache shape không đổi.

## Advisory Log

### Kongming checkpoint — 2026-08-17 (solution design, trước khi viết plan)
- GO 5/5: blockedBy 0911 / essay empty-state include + guide/collocations stale-only / no-force / spinner+invalidate-on-error đủ / web-only với contingency verify contracts.
- Tinh chỉnh áp dụng: (1) guide/collocations KHÔNG hiện nút ở empty state (khác đề xuất ban đầu của planner — thu hẹp đúng scope version-change); (2) thêm bước verify 0911 Phase 2 contracts vào đầu Phase 1; (3) document "force re-roll QC-only via API, không expose UI".

## Reports

- Scout report: inline trong phases (citations `file:line`).
- Kongming advisory: xem Advisory Log — agent session 2026-08-17.
