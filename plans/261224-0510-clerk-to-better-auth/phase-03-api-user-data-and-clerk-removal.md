---
phase: 3
title: "Dữ liệu người dùng và gỡ Clerk khỏi API"
status: done
depends_on: [2]
---

# Pha 3 — Dữ liệu người dùng và gỡ Clerk khỏi API

## Mục tiêu

Mọi nơi đang hỏi Clerk về email, tên, ảnh, danh sách người dùng chuyển sang đọc `auth_users`. Thêm tải ảnh đại diện. Sau pha này `apps/api-worker` không còn chữ Clerk.

## File Ownership

**Tạo** (trong `apps/api-worker/`)
- `src/services/auth-user-directory.ts` — `getAuthUser`, `getAuthUsersByIds`, `listAuthUsers`, `findAuthUserIdsByQuery`, `resolveUserEmail`
- `src/services/image-upload-validation.ts` — tách `detectMagicImageMime`, `MIME_TO_EXT` và phần kiểm tra file từ `admin-r2-upload.ts:9-54`
- `src/services/avatar-upload.ts`, `src/routes/user/avatar.ts`
- `test/user-avatar.test.ts`, `test/admin-users-directory.test.ts`

**Sửa**
- `src/services/admin-users-service.ts`, `src/services/admin-users-sql.ts` (chú thích), `src/services/admin-r2-upload.ts`
- `src/services/shared-comments-service.ts` (1, 11, 28–54)
- `src/queues/payment-receipt-handler.ts` (`resolveClerkEmailDefault` ở 10–36, `DEFAULT_FROM_EMAIL`), `src/queues/grading-email-service.ts` (12, 17), `src/queues/events-consumer.ts` (17)
- `src/routes/public/local-media.ts`, `src/utils/local-dev.ts` (`importLocalUploadHmacKey` và các `Pick<…CLERK_SECRET_KEY…>`)
- `src/index.ts` (mount avatar), `src/env.ts` (bỏ `CLERK_*`), `src/types.ts` (bỏ mọi kiểu `Clerk*`)
- `apps/api-worker/package.json`, `pnpm-lock.yaml` (gỡ `@clerk/backend`), `.dev.vars.example` (bỏ khối Clerk)
- `test/`: `admin-questions`, `admin-rbac-and-core`, `admin-round2-hardening`, `admin-users-500-ids`, `admin-seed-helpers`, `admin-test-helpers`, `grading-email-queue`, `internal-api-routes`, `local-dev-r2`, `p2-hardening-fixes`, `shared-submissions`, `user-test-helpers`, `r2-presign`, `tracking-stream-ram` — chỉ những chỗ còn dep hoặc biến Clerk

**Xoá:** `src/services/admin-users-clerk.ts`

## Các bước

1. **Thư mục người dùng.** Danh sách theo `created_at DESC, id DESC`, có phân trang và tổng.
   - Tìm kiếm: `instr(lower(email), lower(?)) > 0 OR instr(lower(name), lower(?)) > 0`. **Không dùng `LIKE`**: D1 giới hạn mẫu LIKE 50 byte ([giới hạn D1](https://developers.cloudflare.com/d1/platform/limits/)) trong khi `q` cho phép 200 ký tự. `lower()` của SQLite chỉ xử lý ASCII, nên "Đ" và "đ" được coi là khác nhau; chấp nhận.
   - Tra nhiều ID: `json_each(?)` với một tham số, theo mẫu ở `admin-users-plans-sql.ts:38-40`.
2. **Trang admin.** `sort=createdAt` trả `universe: 'registered'`. Sắp theo điểm vẫn dùng `queryGradedUsersPage`; truy vấn khớp hơn 500 ID vẫn trả 400 `query too broad` như cũ. ID không có trong `auth_users` hiện "Anonymous" như `buildAnonymousUserItem`. Bỏ nhánh 502 "Unable to resolve user from Clerk".
3. **Email.** `resolveUserEmail(userId, env)` đọc `auth_users`; không có → `null` (ack, như Clerk 404). Lỗi D1 phải **ném ra** để queue thử lại. Dep `getClerkUserEmail` → `getUserEmail`.
4. **Địa chỉ gửi.** `noreply@writebuddy.vn` đang nằm cứng ở `payment-receipt-handler.ts` và `grading-email-service.ts`, còn `.dev.vars.example` ghi `writebuddy.io.vn`. Gom về một hằng số dùng chung với email auth, mặc định `noreply@writebuddy.io.vn` (khớp tên miền web), vẫn ghi đè bằng `RESEND_FROM_EMAIL`.
5. **Bình luận công khai.** Tên từ `auth_users.name`, ảnh chỉ nhận `https://`, thiếu thì "Learner". Dep `getClerkUserProfile` → `getUserProfile`.
6. **Ảnh đại diện.** `POST /user/avatar`: kiểm tra chữ ký file PNG/JPEG/WebP, tối đa 10 MB (giữ giới hạn hiện tại ở web), khoá `avatars/<userId>/<uuid>.<ext>`. Thứ tự: ghi R2 → một `db.batch` cập nhật `auth_users.image`, `updated_at` bằng SQL trực tiếp (hook của Better Auth cố ý chặn `image`) và các dòng `share_comments` công khai của chính người đó đang trỏ tới URL cũ (bảng này lưu cứng URL; bình luận ẩn danh giữ trống) → xoá ảnh cũ theo kiểu cố gắng hết mức. Chỉ xoá khi URL cũ nằm dưới `${R2_PUBLIC_URL}/avatars/<chính userId>/`.
   - Local: `/media/*` hiện chỉ cho khoá `writing-questions/` (`local-media.ts:37`). Cho thêm khoá khớp đúng mẫu `avatars/<uuid>/<uuid>.(png|jpg|webp)`.
   - `isReusableWritingQuestionsKey` giữ nguyên; nó còn bảo vệ luồng ảnh đề bài.
7. **HMAC cục bộ.** `importLocalUploadHmacKey` dùng `BETTER_AUTH_SECRET` → `INTERNAL_SERVICE_TOKEN` → hằng số.
8. Gỡ gói, xoá biến và kiểu Clerk còn lại. **Không** xoá `'@clerk/shared'` trong `pnpm-workspace.yaml`: `apps/api` có thể còn cần.

## Tiêu chí nghiệm thu

- [x] `git grep -il clerk -- apps/api-worker ':!apps/api-worker/README.md'` không còn kết quả (README thuộc pha 5).
- [x] Admin: phân trang, tìm theo email và tên, `q` 200 ký tự không lỗi, 500 ID, ID mồ côi.
- [x] Ký tự `%` và `_` trong `q` được hiểu theo nghĩa đen.
- [x] Người không phải admin gọi `/admin/users` → 403; danh sách rỗng → không ai là admin.
- [x] Avatar: file giả MIME → 400; > 10 MB → 413; thiếu R2 → 503; tải lần hai xoá đúng ảnh cũ và không bao giờ xoá ảnh Google hay ảnh của người khác.
- [x] Email: user không tồn tại → ack; D1 lỗi → retry.

## Lệnh kiểm tra

```bash
pnpm --filter @writebuddy/api-worker typecheck
pnpm --filter @writebuddy/api-worker exec vitest run test/user-avatar.test.ts test/admin-users-directory.test.ts test/admin-users-500-ids.test.ts test/grading-email-queue.test.ts
pnpm --filter @writebuddy/api-worker test && pnpm --filter @writebuddy/api-worker build
pnpm --filter @writebuddy/api typecheck && pnpm --filter @writebuddy/api test
```

## Failure modes

| Tình huống | Khả năng × tác động | Phòng/kiểm chứng |
| --- | --- | --- |
| R2 ghi xong, D1 lỗi → ảnh thừa trong R2 | thấp × thấp | Trả 500, thử xoá ảnh vừa ghi; hồ sơ vẫn giữ ảnh cũ |
| Lỗi D1 bị hiểu là "không có email" → mất biên lai | thấp × cao | Test ép D1 lỗi, kỳ vọng `retry()` |
| Tên miền gửi mặc định chưa xác minh ở Resend → email bị từ chối | vừa × cao | Pha 6 gửi thử thật |
| Tên dài hoặc chứa HTML trên trang công khai | thấp × vừa | Giới hạn 100 ký tự ở pha 2; React tự escape |

## Rollback

Revert commit của pha 3. Pha 2 vẫn chạy, nhưng admin/email lại cần `CLERK_SECRET_KEY`.
