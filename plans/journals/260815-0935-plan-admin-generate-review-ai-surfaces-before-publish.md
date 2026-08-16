# Journal — Plan: Admin Generate + Review AI Surfaces Before Publish

**Date:** 2026-08-15 | **Branch:** develop | **Type:** plan (ak-plan --github --advice, kongming-supervised)

## Bối cảnh

User (VI): "tại admin quản trị question sẽ có thêm button generate và review phần hướng dẫn viết, collocation và bài mẫu trước khi public đề bài." Ngày 14/08 vừa ship lazy generation cho 3 AI surface — user công khai đầu tiên chịu wait 15-60s + trigger paid generation, không có human QC trước publish.

## Phát hiện chính (scout)

- Root cause: **mọi đường generate/read của 3 service hard-filter `status:'published'`** — draft không thể generate surface. Đây là quyết định thiết kế cốt lõi, không phải chỉ "thêm nút".
- Đủ building blocks: verb-route precedent `remove-watermark`, get-or-generate + in-flight dedupe (guide/essay, thiếu collocations), versioned cache (guide `GUIDE_SCHEMA_VERSION`, essay `IELTS_WRITING_FRAMEWORK_VERSION` + sourceHash bao digest guide/collocations), AuthGuard+AdminGuard (Clerk `ADMIN_USER_IDS`).
- Public panels self-fetch public endpoints (404 với draft) → không tái dùng được cho admin review dialog.

## Quyết định (kongming GO 5/5 fork)

1. Option `{ allowUnpublished }` thread qua service hiện có — không flip status tạm, không nhân bản service.
2. Sync POST per surface; FE "Tạo tất cả" tuần tự — mỗi HTTP call single-surface bounded (~100s proxy limit).
3. Admin GET cached-read (không bao giờ spend) + dialog 3 tab read-only riêng.
4. Publish gate **soft** (badges + confirm warning, non-blocking) — không phá bulk publish/legacy.
5. Force-regenerate có confirm (spend + cascade warning).

## Red team (3 reviewers độc lập — giá trị cao nhất của phiên)

23 raw → 15 deduped, accept-all (user vắng mặt, adjudication theo evidence đa-reviewer hội tụ):
- **Critical**: `CollocationService` thiếu trong `WritingQuestionsModule.exports` — re-provide theo precedent admin.module sẽ tạo instance 2 → dedupe Map bị chia cắt → double-spend. 3 reviewer cùng tìm ra.
- **High đáng nhớ**: essay re-read filter `:135` (sau deps — bỏ sót = spend 2 AI calls rồi throw); force bị in-flight dedupe nuốt (trả nội dung pre-force); essay write-guard không bao digest guide/collocation; flags phải theo public predicate (guide version / collocation parseable / essay pinned-version hash) chứ không phải presence.
- **Bài học cá nhân**: tôi viện dẫn "timeout precedent remove-watermark" — grep chứng minh **không tồn tại timeout config nào**. Fabricated mechanism từ pattern-matching tên plan cũ. Scout citations phải được verify trước khi trở thành mitigation trong plan.

## Kết quả

Plan 4 phase, consistency sweep 0 contradictions, `ak plan validate` OK, issue [#196](https://github.com/vinh19410/Ieltswritingaigrader/issues/196) (`ready to review`). kongming final gate: GO — "plan implementable by junior dev, follow checklist filter sites + wiring test".

## Unresolved

1. User chưa duyệt trực tiếp 15 red-team findings + 2 auto-answer (soft warning, force có) — override được trước khi cook.
2. Throttle 2/60s trên generate routes: kongming note có thể nới 3-4/60s nếu admin thật cần warm nhanh sau import loạt (theo observ data, không phải blocker).
