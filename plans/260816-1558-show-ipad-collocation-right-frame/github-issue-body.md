## Plan ready to review

**Branch:** `develop`

**Plan:** [plans/260816-1558-show-ipad-collocation-right-frame/plan.md](plans/260816-1558-show-ipad-collocation-right-frame/plan.md)

**Brainstorm report:** None found

**Open questions:** None

### Summary

Submit fullscreen đã cho iPad landscape vào app, nhưng frame collocation phải đang khóa `xl` (`min-width: 1280px`). iPad Mini / Air / Pro 11" (~1024–1194 CSS px) thấy writing guide trái, mất panel Collocations. Chỉ Pro 13" (1366) đủ 1280.

Fix: hiện collocation cùng breakpoint `lg` 1024 với guide. Giữ 3 cột guide | editor | collocations. Custom question vẫn ẩn. Không đụng Full Test hay ProductDeviceGuard.

### Acceptance criteria

- Width 1024 / 1133 / 1180 / 1194 / 1366 + official question: 3 cột, panel `#collocations` mount
- Cùng width + custom: guide + editor, không collocation
- Width `<1024`: chỉ editor
- Full Test không có panel collocation
- `isXl` / `min-width: 1280px` biến khỏi `EssaySubmission.tsx`
- Helper test cover Mini/Air/Pro × standard vs custom
- Cook cả 2 phase trong một run / một PR

### Cook notes

1. **Docs:** thêm bullet mới sau dòng grading `lg` split trong `docs/design-guidelines.md`. Không overwrite dòng DeviceGuard.
2. **Grep scope:** `isXl` / `1280` chỉ cần biến khỏi `EssaySubmission.tsx`. Đừng grep cả `apps/web` (test có thể nhắc tên cũ).
3. **Sizes:** đổi gate phải đổi `editorDefaultSize` — 3 cột = 22+56+22=100. Đừng để 22+78+22=122.

### Out of scope

- Hiện fallback generic cho custom question
- Full Test exam pane
- Đổi DeviceGuard / portrait rotate
- Prefetch collocation sớm hơn lúc mount panel
- Đổi ratio 22/56/22 trước khi QA Mini fail

### Cook

`/ak:cook plans/260816-1558-show-ipad-collocation-right-frame/plan.md`
