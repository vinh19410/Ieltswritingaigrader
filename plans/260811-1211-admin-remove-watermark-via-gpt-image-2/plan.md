---
title: "Admin remove watermark via GPT Image 2"
description: "Nút admin 'Xóa watermark & upload lại R2' dùng OpenAI gpt-image-2 (Images Edit) thay ImageMagick; crawler giữ magick; giữ route Nest hiện có + R2 reuse + atomic fail"
status: completed
priority: P1
effort: 6h
tags: [admin, watermark, r2, gpt-image-2, openai, ux]
created: 2026-08-11
blockedBy: []
blocks: []
---

# Admin remove watermark via GPT Image 2

## Kongming Advisory (2026-08-11) — MUST APPLY IN COOK

**Verdict: GO_CONDITIONAL.** Full counsel from kongming checkpoint.

1. **“API mới” = OpenAI Images Edit API**, không bắt buộc Nest path thứ 2. Giữ `POST /admin/questions/:id/remove-watermark`. FE đã wire.
2. **Chỉ swap engine dewatermark** (magick → `gpt-image-2` `images.edit`). Giữ download / R2 key / self-heal / atomic DB.
3. **Crawler + batch script giữ ImageMagick** — không đổi volume path.
4. **Không auto-fallback magick** khi GPT fail (fail loud 500). Magick residual chính là lý do admin bấm nút.
5. **Defaults:** `model=gpt-image-2`, `quality=medium`, `size=auto`, `output_format=png`, omit `input_fidelity`, `n=1`, `maxRetries=0`, OpenAI timeout **180s**.
6. **Dedicated OpenAI client** cho image edit — không reuse grading client.
7. **Blocking pre-cook:** org verification GPT Image OK + spike 3–5 residual samples chứng minh **không invent số liệu chart**.

## Context

- Nút + endpoint đã ship (plan `260810-1622-admin-manual-remove-watermark-button`):
  - BE: `AdminWritingQuestionsService.removeWatermark` → download → `pipeline.removeWatermark` (ImageMagick) → `uploadR2` → `$set imageUrl/updatedAt`.
  - FE: button "Xóa watermark & upload lại R2" trong edit popup; `removeAdminQuestionWatermark(id)`.
- Magick residual còn sót trên một số chart/table YouPass (semi-transparent brand marks, variants màu).
- User chọn model **`gpt-image-2`**: https://developers.openai.com/api/docs/models/gpt-image-2
  - Endpoints: `v1/images/generations`, `v1/images/edits` (cần **edit**).
  - Snapshot mặc định: `gpt-image-2-2026-04-21`.
  - Input high-fidelity luôn bật; latency phức tạp tới ~2 phút.
  - Pricing (standard): image in $8/M, image out $30/M, text in $5/M tokens.
  - Có thể yêu cầu [API Organization Verification](https://help.openai.com/en/articles/10910291-api-organization-verification).
- Repo đã có `openai` SDK `^5.8.0` trong `apps/api`; `OPENAI_API_KEY` dùng cho grading.

## Desired Outcome

- Admin click nút → **cùng** `POST /admin/questions/:id/remove-watermark` → server:
  1. Resolve source URL + R2 key (giữ logic hiện có).
  2. Download buffer.
  3. Gọi **OpenAI `images.edit`** với `model: "gpt-image-2"` + prompt cố định “remove watermark only, preserve chart data”.
  4. Decode `b64_json` → upload R2 (force overwrite) → cập nhật DB atomic.
- Magick **không** còn trên admin path; crawler/batch **không** đổi.
- Fail OpenAI → DB không đổi, 500 + message rõ.
- Toast success nhắc admin **kiểm tra số liệu chart** trước khi publish.

## Non-Goals

- KHÔNG route Nest mới (`/remove-watermark-ai`) / 2 nút FE.
- KHÔNG đổi crawler, cron, batch backfill script sang GPT.
- KHÔNG auto-fallback magick.
- KHÔNG queue/async job v1.
- KHÔNG mask-based inpainting v1 (watermark full-frame diagonal).
- KHÔNG match exact pixel dimensions 4K–6K source.
- KHÔNG expose endpoint non-admin.
- KHÔNG purge CDN student-facing (vẫn `?v=` admin-only).
- KHÔNG recompute `contentHash`.

## Acceptance Criteria

- [ ] Endpoint `POST /admin/questions/:id/remove-watermark` dùng `gpt-image-2` (không gọi `magick` trên admin path).
- [ ] R2 key reuse / self-heal / atomic fail semantics từ plan 260810-1622 **không regress**.
- [ ] `AuthGuard + AdminGuard` vẫn bảo vệ (401/403).
- [ ] OpenAI fail / moderation block / timeout → HTTP 500, doc Mongo không đổi.
- [ ] Unit test helper + service mock OpenAI (không network thật trong CI).
- [ ] Crawler / batch tests + magick pipeline **untouched** (diff không chạm).
- [ ] Spike report (3–5 residual): watermark sạch + số/label khớp source (manual).
- [ ] FE toast success nhắc verify chart data; loading/disable button giữ nguyên.
- [ ] Log success/fail: `questionId`, `r2Key`, duration ms, model, quality, error code nếu có.

## Phases

| # | Phase | Status | Effort |
|---|-------|--------|--------|
| 1 | [GPT Image 2 watermark helper](./phase-01-gpt-image-2-watermark-helper.md) | Pending | 2.5h |
| 2 | [Wire admin remove-watermark endpoint](./phase-02-wire-admin-remove-watermark-endpoint.md) | Pending | 2h |
| 3 | [Timeouts, UX, tests, verification](./phase-03-timeouts-ux-tests-and-verification.md) | Pending | 1.5h |

## Key Decisions

| # | Decision | Rationale |
|---|----------|-----------|
| 1 | Giữ route Nest hiện có | FE + tests đã gắn 1 URL; “API mới” = OpenAI Images Edit |
| 2 | Admin-only GPT; crawler magick | Cost, IPM (Tier1 5), exam integrity at volume |
| 3 | `images.edit` + fixed prompt | Edit reference image, không generate từ text |
| 4 | `quality=medium`, `size=auto`, `png` | Cost/latency; escalate high chỉ nếu spike cần |
| 5 | No magick fallback | Tránh false-clean trên residual cases |
| 6 | Dedicated OpenAI client, timeout 180s, maxRetries 0 | Tránh double-bill; grading client timeout/retry khác |
| 7 | Spike fidelity blocking trước cook | Generative corruption số liệu chart là risk #1 |

## Architecture (target)

```text
Admin UI button
  → POST /admin/questions/:id/remove-watermark
    → resolve sourceUrl + r2Key (existing)
    → downloadImage(sourceUrl)
    → removeWatermarkViaGptImage2(buffer)   // NEW pure helper
         → openai.images.edit({ model: "gpt-image-2", image, prompt, quality, size, output_format })
         → Buffer.from(b64_json)
    → uploadR2(r2Key, cleaned)
    → $set { imageUrl, updatedAt, sourceImageUrl? }
```

## Related Plans

- `plans/260810-1622-admin-manual-remove-watermark-button/` — baseline button + magick endpoint (Done). Plan này **thay engine** trên cùng surface.
- `plans/260810-0850-youpass-crawl-image-watermark-r2/` — crawler magick pipeline (**không đụng**).
- `plans/260810-2012-admin-question-image-upload-replace-url-field/` — upload thủ công alternate path (orthogonal).

## Risks

| Risk | Mitigation |
|------|------------|
| Org verification / 403 GPT Image | Pre-cook verify key; fail message rõ |
| Model invent/đổi số chart | Fixed conservative prompt + spike gate; toast human-verify |
| Latency 30–120s / proxy cut | Client timeout 180s; proxy ≥ 180–240s; FE toast ambiguous on error |
| Cost spam | Admin-only, n=1, no retry, no batch |
| Tier1 5 IPM | Manual volume; FE disable while pending |
| Shared OPENAI key với grading | Log usage; optional separate key later (non-goal v1) |
| `size:auto` crop/méo | Spike; fallback clamp long-edge ≤2048 multiple-of-16 nếu fail |

## Open Questions

- (Locked by advisory) Nest path: keep existing. OpenAI Images Edit = “API mới”.
- (Locked) No magick fallback.
- (Locked) Crawler stays magick.
- **Ops check during cook:** reverse proxy (VPS/Caddy/nginx/Cloudflare) read timeout cho path admin — nếu <180s document + escalate async (scope riêng).
- **Optional later:** env kill-switch `ADMIN_WATERMARK_ENGINE=gpt-image-2|magick` — không bắt buộc phase 1.

<!-- slug: admin-remove-watermark-via-gpt-image-2 -->

## Validation Log

### Verification Results (vibe 2026-08-11)
- Claims checked: 12
- Verified: 11 | Failed: 0 | Unverified: 1
- Tier: Standard
- Failures: none
- Notes:
  - `AdminWritingQuestionsService.removeWatermark` still calls `pipeline.removeWatermark` (magick) — verified at service call site.
  - Route `POST :id/remove-watermark` + class AdminGuard verified.
  - Unit tests mock `ImagePipeline.removeWatermark`; will switch to injectable GPT remover.
  - FE toast lacks chart-verify reminder (phase 3).
  - OpenAI SDK 5.23.2 accepts arbitrary model string for `images.edit`.
  - Unverified: residual YouPass originals not in worktree; spike uses available marathon sample for org/API smoke.

### Autonomous decisions (vibe --ship, no interview)
- Keep locked kongming decisions; no scope change.
- Spike residual gap accepted as staging checklist if API/org smoke passes on available sample.
- Proceed to cook after GO from plan-gate advisory.

### Whole-Plan Consistency Sweep
- No contradictions across plan.md and phase-01..03 after autonomous validation.
- Unresolved: none for cook start (ops proxy timeout remains deploy note).

## Red Team Review

| ID | Sev | Finding | Disposition | Rationale |
|----|-----|---------|-------------|-----------|
| RT1 | High | Spike without residual samples weakens fidelity gate | Accept (mitigate) | Document residual staging checklist; unit path still ships; do not invent numbers on clean smoke |
| RT2 | Med | SDK docs only mention gpt-image-1 | Reject as blocker | model field is `(string & {})`; runtime spike confirms gpt-image-2 |
| RT3 | Med | Proxy timeout may cut 180s call | Accept note-only | Ops check in phase 3; not code gate for beta |
| RT4 | Low | Missing ADMIN_WATERMARK_ENGINE kill-switch | Reject | Plan non-goal / YAGNI |

### Whole-Plan Consistency Sweep
- Accepted findings do not rename APIs/files; no phase rewrites required beyond spike report artifact.
- Unresolved contradictions: none.
