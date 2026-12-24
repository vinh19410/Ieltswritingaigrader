---
phase: 9
title: "Tiến bộ, lịch sử, bảng xếp hạng"
status: pending
depends_on: [3]
---

# Pha 09 — Tiến bộ, lịch sử, bảng xếp hạng

Đặc tả: [mục 3.5](design-spec.md#35-tiến-bộ-routes_apptrackingtsx-errortrackingtsx), [mục 4](design-spec.md#4-các-màn-prototype-không-có) dòng "Bảng xếp hạng", "Lịch sử".

## File Ownership

**Sửa**
- `src/routes/_app/{tracking,submissions,submissions.index,leaderboard}.tsx`
- `src/app/components/{ErrorTracking,submission-history-list}.tsx`
- `src/i18n/locales/{vi,en}/{tracking,progress}.json`

**Tạo:** `test/progress-views.test.tsx`

## Các bước

1. Bốn ô số liệu: band, % mục tiêu, lỗi lặp nhiều nhất, tổng số bài. "Bước tiếp theo" ở chỗ của Quick Drill.
2. Biểu đồ dùng `--chart-*`, đường mục tiêu nét đứt có nhãn, 4 đường khác kiểu điểm, bảng số cho trình đọc màn hình. Xoá màu mặc định của recharts.
3. Xu hướng lỗi: mũi tên và chữ. Lỗi tăng là **xấu**, dùng màu danger.
4. 5 bài mới nhất và "Xem tất cả". Giữ biểu đồ từng tiêu chí, 3 tab, nhãn lỗi con.
5. Lịch sử: dòng thẻ, phân trang, `EmptyState`. Component này dùng chung với `admin-user-detail`, kiểm cả hai nơi.
6. Bảng xếp hạng: 3 tab có chữ, bộ lọc, 20 dòng/trang, dòng của mình có chữ "Bạn".

## Tiêu chí nghiệm thu

- Tài khoản 0 bài: một trạng thái trống, không có biểu đồ rỗng. 1 bài: biểu đồ có một điểm, không lỗi.
- Chưa đặt mục tiêu: có "Đặt mục tiêu", không có đường 0.
- Bảng xếp hạng rỗng, lỗi tải, trang cuối đều hiển thị đúng.
- 390px: bảng thành thẻ, trang không cuộn ngang.

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/progress-views.test.tsx test/server-state-query-options.test.ts \
  test/i18n-locale-parity.test.ts
```

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Biến CSS trong SVG của recharts không đổi khi chuyển Sáng/Tối | Đổi chế độ khi đang mở trang | Truyền `var(--chart-1)` trực tiếp, không đọc giá trị bằng JS |
| Hiểu ngược xu hướng tăng/giảm | Test với cả ba giá trị `trend` | Test khoá màu và chữ |

## Rollback

Revert commit; độc lập với pha 04–08 và 10.
