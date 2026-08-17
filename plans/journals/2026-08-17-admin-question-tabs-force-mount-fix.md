# Fix — Admin question detail: 3 tab learning content hiển thị chồng dọc

**Ngày**: 2026-08-17
**Severity**: Low (UI bug trên trang admin mới ship, chưa qua demo)
**Component**: `apps/web/src/app/components/ui/tabs.tsx` + `admin-question-learning-surfaces.tsx`
**Trạng thái**: Resolved (working tree, chưa commit)

## Symptom

`/admin/questions/$questionId`: 3 tab (Hướng dẫn viết / Collocations / Bài mẫu) không switch — cả 3 pane render chồng dọc từ trên xuống.

## Root cause

Commit `6c02be13` thêm `forceMount` lên cả 3 `TabsContent` (để editor drafts sống sót khi chuyển tab) với comment tin rằng Radix sẽ ẩn pane inactive qua `hidden` attr. Giả định sai: `@radix-ui/react-tabs@1.1.3` tính `hidden = !(forceMount || isSelected)` trên content div — với `forceMount`, `hidden` **không bao giờ** được set. Verified trực tiếp source dist (unpkg + reviewer đọc node_modules, dòng 156–172). Không có gì ẩn pane inactive → chồng dọc. Đáng chú ý: journal issue #216 buổi sáng đã ghi chính xác giả định sai này ("Radix hidden attr mặc định unmount-state") — quyết định được ghi lại nhưng không được verify.

## Fix

Radix **luôn** set `data-state="active"|"inactive"` trên content (kể cả forceMount). Thêm `data-[state=inactive]:hidden` vào base className của shared `TabsContent` trong `ui/tabs.tsx` — canonical shadcn fix:

- Giữ nguyên `forceMount` → intent giữ drafts (6c02be13) nguyên vẹn.
- Fix tại shared primitive → phòng luôn mọi usage forceMount tương lai (defense-in-depth).
- 5 consumer khác của `ui/tabs` không dùng forceMount → pane inactive unmounted hoàn toàn, class không bao giờ match → zero effect. CSS specificity (0-2-0) thắng cả consumer tương lai truyền `flex`/`block` vào content.
- A11y: `display:none` loại pane khỏi a11y tree và tab order — tương đương behavior mặc định.

## Verification

- Regression test mới `test/admin-question-learning-surfaces-tabs.test.tsx` (renderToStaticMarkup + QueryClientProvider): 3 tabpanel mounted, pane inactive mang class ẩn, đúng 1 pane active. **Đã chứng minh bắt bug**: stash fix → 1/3 test fail; pop → pass.
- Full web suite 189/189 pass, `tsc --noEmit` sạch.
- Code-reviewer xác nhận độc lập root cause từ node_modules source, không regression, pattern nhất quán với `data-[state=active]:` sẵn có trên TabsTrigger.

## Bài học

Comment mô tả hành vi library version cụ thể mà không verify = documentation debt thành bug. Khi một quyết định kỹ thuật dựa trên hành vi internal của dependency (hidden attr của Radix), phải verify source version đã cài ngay lúc đó — chính xác cùng lớp lỗi với "verified decisions are sticky": quyết định #216 chưa từng được verify nên không đáng tin.
