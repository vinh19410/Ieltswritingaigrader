## Advisory: 5 điểm informational của PR #129 (dọn ở "lần sau")

> Tư vấn từ `ak:advise` — đã kiểm chứng bằng source. Không blocking PR này.

### Reframing (đã chốt với maintainer)

- **Vấn đề:** 5 điểm informational từ review PR #129, cân nhắc dọn ở lần sau.
- **Ràng buộc quyết định:** EN chỉ là scaffolding, **VI là UX thật** → mọi công việc i18n cho chuỗi VI hardcode có giá trị người dùng gần bằng 0.
- **Non-goal:** Không mở đợt i18n toàn diện lúc này.

### Verdict

Chỉ **2/5 điểm đáng dọn thật** (#2, #3). Hai điểm i18n (#1, #4) nên hoãn vô thời hạn theo quyết định EN=scaffolding. Điểm #5 nên reframe, đừng làm render-test như gợi ý. Đừng làm đều tay 5 điểm.

### Phát hiện đã kiểm chứng

| # | Điểm | Kết luận |
|---|------|----------|
| 1 | `results-back-button.tsx:22` "Quay lại" hardcode | i18n hoạt động thật (`fallbackLng:'en'`, switcher ở `account-menu.tsx`), nhưng EN=scaffolding → giá trị ~0. **Hoãn.** |
| 2 | `results-back-button.tsx:19` `router.history.back()` no-op | **Bug thật, xác nhận:** button render ở `routes/shared.$shareToken.tsx:75` (share công khai). Mở link trực tiếp → không history → no-op. **Fix.** |
| 3 | `grading-results-sticky-header.tsx:16` `STICKY_HEADER_HEIGHT_PX` | **Unused thật** (1 occurrence). Doc-comment **sai sự thật**: cái được `essay-annotation-view.tsx:19` import là `ANNOTATION_SCROLL_MARGIN_CLASS`, không phải constant này. **Xóa + sửa comment.** |
| 4 | 2 file hardcode VI | Cùng bản chất #1, reviewer xác nhận không phải regression. **Hoãn.** |
| 5 | Test render variant `page\|embedded` | Codebase **cố tình không render `GradingResults`** (web không có `@testing-library/react`/jsdom; comment test ghi rõ "heavy hook/context deps"). **Reframe hoặc skip.** |

### Nên làm (theo effort→impact)

1. **#3 — xóa `STICKY_HEADER_HEIGHT_PX` + sửa doc-comment sai** (~5 phút, rủi ro 0). Comment sai hại hơn không có comment.
2. **#2 — fallback route cho back button** (~15–30 phút, bug UX thật trên share công khai). Thêm prop `fallbackTo?: string` (mặc định `/`):

```tsx
onClick={() => {
  if (window.history.length > 1) router.history.back();
  else router.navigate({ to: fallbackTo ?? "/" });
}}
```

Truyền `fallbackTo` phù hợp ở `shared.$shareToken.tsx:75` và `_app/results.tsx:33`.

### Không nên làm

- **Đừng làm i18n #1/#4 piecemeal.** EN=scaffolding → thuần churn (YAGNI). Nếu sau này EN thành mục tiêu thật, làm **một sweep i18n duy nhất** quét toàn bộ grading components cùng lúc.
- **Đừng thêm render-test đầy đủ cho `GradingResults` (#5).** Đi ngược quyết định có chủ đích; kéo testing-library + jsdom vào chỉ để test một nhánh `if` là quá đắt.

### Có thể tốt hơn (#5 reframe)

Variant chỉ là branching tầm thường (`!isEmbedded` → sticky header; `isEmbedded` → top bar + actions). Nếu muốn coverage mà không phá pattern: tách helper thuần `resolveResultsChrome(variant) → { showStickyHeader, showTopBar, showActions }` rồi unit-test bằng `node:test` sẵn có. Không muốn thì **skip là chấp nhận được**.

### Trade-offs

- Hoãn i18n = chấp nhận nợ nhất quán trong code; rủi ro nếu EN đột ngột thành ưu tiên → giảm thiểu bằng 1 dòng backlog.
- `window.history.length` không hoàn hảo (>1 nếu điều hướng nội bộ trước) nhưng bắt đúng ca hỏng thực tế "mở link share tab mới". Đủ tốt.
- Skip #5 = nhánh variant dựa vào review; chấp nhận được vì branching tầm thường.

### Work checklist

- [ ] Xóa `export const STICKY_HEADER_HEIGHT_PX`; sửa doc-comment chỉ mô tả `ANNOTATION_SCROLL_MARGIN_CLASS`.
- [ ] Thêm `fallbackTo?: string` + logic fallback vào `ResultsBackButton`.
- [ ] Truyền `fallbackTo` tại `shared.$shareToken.tsx:75` và `_app/results.tsx:33`.
- [ ] (Tùy chọn) tách `resolveResultsChrome` + unit-test, hoặc skip #5.
- [ ] Backlog 1 dòng: i18n sweep grading — chỉ khi EN thành mục tiêu ship.
- [ ] Chạy test web hiện có, không hồi quy.

### Success metrics

- `grep -rn "STICKY_HEADER_HEIGHT_PX" apps/web/src` → 0 kết quả.
- Mở `shared.$shareToken.tsx` bằng URL trực tiếp (tab mới) → "Quay lại" điều hướng về `fallbackTo`, không đứng im.
- Doc-comment sticky-header không nhắc constant đã xóa; mọi tên nhắc tới đều tồn tại thật.
- Suite test web pass 100% sau thay đổi.
- (Nếu làm #5) helper phủ cả `page` và `embedded`, KHÔNG thêm `@testing-library/react`/jsdom vào `apps/web/package.json`.

### Unresolved

- Không có — quyết định EN=scaffolding đã gỡ điểm mơ hồ duy nhất.
