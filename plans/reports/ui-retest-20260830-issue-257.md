# UI Retest issue #257 — banner "Chưa khớp được chú thích inline trong bài"

- **Ngày:** 2026-08-30
- **Scope:** verify beta fix #257 (PR #260, commit `f85f5f9` trên `develop`) theo 2 kịch bản đã hứa trong issue: 1 bài sạch + 1 bài có lỗi thật
- **Môi trường:** local dev = `develop@f85f5f9` (không có beta URL riêng; fix chưa lên prod `main@87d91c7` v0.0.58)
  - Web: http://localhost:9000 (Vite dev, `.env.local`)
  - API: http://localhost:9001 (Nest dev, `.env` → Atlas dev cluster `cluster0.dgl4ceu.mongodb.net`)
  - Auth: tài khoản QA `wbdqavonej0kh@emalupe.com` (Clerk dev cùng instance đã dùng post-test 2026-08-29)
  - Đề: `/submit/6a156b2648e1713b2ca370c2` — Task 1 pie chart "Australian New Car Sales Trends" (đúng đề repro gốc)
- **Browser:** agent-browser (session `retest257-c06a9e7bb8c4`), screenshot trong `plans/reports/assets-retest257/`

## Kết quả tổng quan

| Kiểm tra | Kết quả |
|---|---|
| A — Bài sạch band cao → khối "Bài viết có chú thích" | ✅ PASS — message trung tính "Chưa có chú thích nào cho bài viết này." (không còn banner cảnh báo) |
| B — Bài có lỗi thật → khối "Bài viết có chú thích" | ✅ PASS — badge "14 trường hợp" + 10 highlight node inline trong DOM, không banner, không message trung tính |
| i18n key mới `grading.noErrorAnnotations` (vi + en) | ✅ tồn tại cả 2 locale (`common.json:199`) |
| Key cũ `grading.noMatchedAnnotations` | ✅ giữ nguyên (guard legacy `items > 0 && matchedCount === 0`) |
| Console browser | ⚠️ chỉ warning có sẵn (Clerk dev keys, React forwardRef) — không lỗi mới từ fix |

## Kịch bản A — bài sạch (repro gốc của bug)

Bài 4 đoạn ~150 từ, số liệu thật của hình (Sedans 74%→62%→51%, SUVs 7%→17%→17%, Others 19%→21%→32%, tổng 42,900/71,000/85,000; overview không số) — cùng cấu trúc repro post-test 2026-08-29.

- Kết quả chấm: **band 8.0**, API trả `errors: []` → `items.length === 0`.
- Trước fix (v0.0.58 prod): banner "Chưa khớp được chú thích inline trong bài." ❌
- Sau fix (`f85f5f9`): **"Chưa có chú thích nào cho bài viết này."** ✅ = key `grading.noErrorAnnotations`
- Screenshot: `assets-retest257/scenario-a-clean-essay-results.png`

## Kịch bản B — bài có lỗi thật (regression)

Bài cùng đề, cài ~14 lỗi ngữ pháp cố ý (S-V agreement "compares/was/account", tense "have fallen/decline/risen/remain/increases", "growed", "it's"→its, "can be see"...).

- Kết quả chấm: **band 6.0**, API trả 14 annotation.
- Khối "Bài viết có chú thích": badge đếm **"14 trường hợp"**, DOM có **10 highlight node** (quote khớp mới được highlight — 4 quote còn lại paraphrase/overlap không match, hành vi matching không đổi theo thiết kế fix).
- Không hiện banner cảnh báo (vì matchedCount > 0), không hiện message trung tính (vì items > 0). ✅
- Screenshot: `assets-retest257/scenario-b-errors-results.png`

## Ghi chú

- Logic verify: nhánh hiển thị được gate bởi `model.items.length` tại `apps/web/src/app/components/grading-results-feedback-sections.tsx:107-119` — message trung tính chỉ render khi `items.length === 0`; banner cảnh báo chỉ render khi `items.length > 0 && matchedCount === 0`.
- MatchComponent test suite của PR #260 đã cover 4/4 case (đã chạy khi merge); lần này là verify qua UI thật với AI grading thật.
- Fix chưa promote lên prod — trên prod v0.0.58 bug vẫn còn cho đến release kế tiếp.

## Chưa test / câu hỏi mở

- Edge legacy `items > 0 && matchedCount === 0` (banner giữ nguyên) chưa tái được qua UI thật — cần AI trả toàn quote paraphrase; đã cover bởi component test trong PR #260.
- Telemetry `unmatchedCount` phía server (câu hỏi mở gốc của #257) vẫn chưa có — cần issue riêng nếu muốn số liệu tần suất.
- Bản demo A chỉ đạt band 8.0 (không 9.0 như repro gốc) — `errors: []` vẫn xác nhận qua nhánh hiển thị; không ảnh hưởng kết luận.
