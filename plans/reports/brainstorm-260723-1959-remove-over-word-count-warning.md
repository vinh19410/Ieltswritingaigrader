# Brainstorm — Chỉ cảnh báo khi bài viết thiếu số từ

- Date: 2026-07-23 19:59 (Asia/Ho_Chi_Minh)
- Branch: develop
- Mode: brainstorm report only, không sửa code
- Decision owner: user

## Outcome

Kết quả chấm chỉ hiển thị cảnh báo số từ khi bài viết dưới mức tối thiểu IELTS:

- Task 1: dưới 150 từ.
- Task 2: dưới 250 từ.
- Không cảnh báo khi bài viết dài hơn bất kỳ ngưỡng khuyến nghị nào.

## Constraints

- Giữ hiển thị số từ thực tế.
- Không đổi cách tính band hoặc nội dung feedback chấm bài.
- Không thêm giới hạn tối đa ngăn user submit.
- Kết quả cũ có `wordCountWarning.status = 'over'` cũng không được hiện warning trên UI/PDF.
- Tránh breaking change khi đọc grading record cũ.

## Non-goals

- Không sửa grading prompt hoặc band descriptors.
- Không migrate/xóa dữ liệu `wordCountWarning` cũ trong MongoDB.
- Không thay đổi validation tối thiểu khác của form submit.
- Không thay đổi word count của improved essay/rewrite.

## Current Evidence

- API đang dùng ngưỡng Task 1 `{ min: 150, max: 220 }`, Task 2
  `{ min: 250, max: 340 }`, và tạo warning `over` khi vượt `max`:
  `apps/api/src/grading/word-count-warning.ts:9-39`.
- Warning được gắn vào grading response rồi lưu vào `grading_results`:
  `apps/api/src/grading/grading.service.ts:180-210`.
- Public contract chấp nhận cả `under` và `over`:
  `packages/contracts/src/grading-contracts.ts:155-163`.
- UI chọn title/body/style riêng cho `over`:
  `apps/web/src/app/components/grading-word-count-warning-banner.tsx:12-37`.
- PDF lấy trực tiếp `messageVi` của mọi warning:
  `apps/web/src/app/components/grading-result-pdf-export-model.ts:136-145`.
- Unit tests hiện yêu cầu Task 1 ở 221 từ và Task 2 ở 341 từ phải trả warning
  `over`: `apps/api/src/grading/word-count-warning.test.ts:20-46`.

## Approaches Considered

### A. Chỉ ngừng tạo warning `over` ở API

- Ưu: thay đổi nhỏ nhất cho kết quả mới.
- Nhược: grading record cũ vẫn có thể hiện warning trên UI và PDF.
- Kết luận: chưa đáp ứng đầy đủ outcome.

### B. Chỉ ẩn warning `over` ở frontend

- Ưu: user không thấy banner trên web.
- Nhược: API tiếp tục tạo/lưu dữ liệu không còn giá trị; PDF hoặc consumer khác vẫn có
  thể hiện warning.
- Kết luận: xử lý triệu chứng, không xử lý nguồn phát sinh.

### C. Ngừng tạo mới + chặn hiển thị legacy `over` — Recommended

- API chỉ tạo warning khi `wordCount < min`.
- UI và PDF chỉ render/export warning có `status = 'under'`.
- Contract vẫn tạm chấp nhận `over` để đọc record lịch sử an toàn.
- Không cần migration DB.
- Kết luận: nhỏ, tương thích ngược, đáp ứng cả kết quả mới và cũ.

## Recommended Direction

Chọn phương án C.

Giữ `wordCountWarning` là optional metadata. Với grading mới, object chỉ tồn tại khi
thiếu số từ. Dữ liệu legacy `over` có thể tiếp tục parse nhưng bị bỏ qua tại các output
user-facing. Có thể xóa i18n text dành cho `over` sau khi component không còn tham chiếu.

## Likely Touchpoints

- `apps/api/src/grading/word-count-warning.ts`
- `apps/api/src/grading/word-count-warning.test.ts`
- `apps/web/src/app/components/grading-word-count-warning-banner.tsx`
- `apps/web/src/app/components/grading-result-pdf-export-model.ts`
- `apps/web/src/app/components/grading-result-pdf-export-model.test.ts`
- `apps/web/src/i18n/locales/vi/common.json`
- `apps/web/src/i18n/locales/en/common.json`

`packages/contracts/src/grading-contracts.ts` nên giữ nguyên union legacy trong thay đổi này,
trừ khi một plan sau quyết định migration và contract cleanup riêng.

## Acceptance Criteria

- Task 1, 149 từ: có warning `under`, min = 150.
- Task 1, từ 150 trở lên, gồm 221+: không có warning user-facing.
- Task 2, 249 từ: có warning `under`, min = 250.
- Task 2, từ 250 trở lên, gồm 341+: không có warning user-facing.
- Record cũ có `status = 'over'`: không hiện banner và không xuất warning trong PDF.
- Record cũ có `status = 'under'`: vẫn hiện đúng nội dung Việt/Anh và PDF.
- Word count vẫn hiển thị bình thường.
- Contract/history parsing không bị breaking change.

## Risks

- Chỉ sửa API sẽ bỏ sót record cũ; cần test legacy presentation path.
- Thu hẹp enum contract ngay có thể làm record cũ parse fail; không khuyến nghị trong scope này.
- Nếu có consumer ngoài web dựa vào `over`, API mới sẽ không còn phát sinh field đó. Đây là
  thay đổi hành vi có chủ đích, nhưng không đổi response schema.

## Handoff

Nếu triển khai sau report này: dùng implementation plan nhỏ, cập nhật focused API/web tests,
sau đó chạy typecheck và test của contracts/API/web có liên quan.

## Unresolved Questions

None.
