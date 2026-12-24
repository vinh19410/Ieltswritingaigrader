---
phase: 15
title: "Deploy Staging lần B, merge develop, tài liệu"
status: pending
depends_on: [14]
external_depends_on: "feat/better-auth pha 6, bước 1–3"
---

# Pha 15 — Deploy Staging lần B và khép lại

## Mục tiêu

Staging chạy UI mới với Better Auth. Hai nhánh vào `develop` đúng thứ tự.

## File Ownership

**Tạo:** `plans/261224-0525-ui-redesign/reports/deploy-staging-b.md`

**Sửa (sau khi auth đã vào `develop`):** `docs/{codebase-summary,project-changelog,deployment-guide}.md`: thêm mục UI mới và cách deploy web Staging. `docs/design-guidelines.md` nếu còn thiếu.

## Điều kiện vào

- Pha 14 đạt, `feat/ui-redesign` chứa commit mới nhất của `feat/better-auth`.
- Chủ dự án đã xong các việc ở auth pha 6 (Workers Paid, Google, Resend).
- Người chạy auth pha 6 đồng ý: **bước 4 của họ là bước 2 dưới đây**.

## Các bước

1. Ghi version web đang chạy. Auth pha 6 làm bước 1–3 (sao lưu D1, biến, migration, deploy API). Từ lúc này web bản A không đăng nhập được, nên làm bước 2 ngay.
2. Script kiểm tra rồi `--deploy`, build từ `feat/ui-redesign`. Script tự xác nhận API đã là Better Auth và commit đang chạy là tổ tiên. Nếu bỏ qua lần A thì thêm `--first-deploy`.
3. Chạy danh sách nghiệm thu của auth pha 6 **trên bản ghép này**, rồi danh sách kiểm sau deploy của [pha 13](phase-13-staging-deploy-guard.md).
4. Chụp lại toàn bộ màn chính và màn xác thực trên Staging, 2 chế độ × 3 bề rộng.
5. **Merge:** PR `feat/better-auth` → `develop`; sau đó PR `feat/ui-redesign` → `develop`. Không mở PR vào `main`.
6. Sau khi merge: `git diff` giữa `develop` và commit đang chạy trên Staging phải rỗng ở `apps/web`.
7. Cập nhật tài liệu.

## Tiêu chí nghiệm thu

- Đăng ký, đăng nhập, đăng xuất, quên mật khẩu, Google (nếu đã có khoá) chạy trên Chrome và Safari với UI mới.
- Nộp bài, xem kết quả, lịch sử, tiến bộ, chia sẻ, Full Test chạy trên Staging.
- Production không đổi tên gói.
- `develop` chứa cả hai việc; `main` không đổi.

## Lệnh kiểm tra

```bash
git merge-base --is-ancestor feat/better-auth feat/ui-redesign && echo "đã chứa auth"
node scripts/deploy-web-staging.mjs
```

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Auth pha 6 deploy web từ nhánh riêng, mất UI mới | `/build-info.json` không có hoặc sai commit | Deploy lại từ nhánh ghép |
| API đã đổi nhưng web B lỗi | Mọi lời gọi 401 | Xem Rollback |
| Merge `develop` → `main` nhầm | PR vào `main` có đổi `apps/web` | Không duyệt; production sẽ hỏng đăng nhập vì API production còn Clerk |
| Người thử còn phiên Clerk cũ | Bị đưa về đăng nhập | Đúng dự kiến; báo trước cho người thử |

## Rollback

| Hỏng ở | Cách quay lại |
| --- | --- |
| Chỉ giao diện | Deploy web từ `feat/better-auth` (vẫn Better Auth, giao diện cũ) với `wrangler.staging.toml`. Script sẽ chặn vì không phải tổ tiên; Chief phải cho phép rõ và người deploy ghi lý do vào báo cáo |
| Auth | Quay **cả API và web** theo mục Rollback của auth pha 6. Web về version bản A đã ghi. Tài khoản tạo mới trên Staging sẽ mất |
| Đã vào `develop` | Revert PR redesign trước, PR auth sau |

**Không** dùng `wrangler rollback` đưa riêng web về bản A khi API đã là Better Auth: mọi người sẽ không đăng nhập được.
