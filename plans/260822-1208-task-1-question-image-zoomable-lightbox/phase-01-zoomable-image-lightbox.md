---
phase: 1
title: "Zoomable image lightbox"
status: pending
priority: P2
effort: 3h
dependencies: []
---

# Phase 1: Zoomable image lightbox

## Overview
Biến dialog "Phóng to" ảnh đề Task 1 trong Writing Guide panel thành lightbox zoom/pan được, không thêm dependency: Radix Dialog sẵn có + CSS transform + wheel/pointer/touch handlers, math tách pure helpers có unit test.

## Requirements
- Functional:
  - Wheel (kể cả ctrl+wheel = trackpad pinch trên macOS) zoom in/out, **neo theo vị trí con trỏ** (điểm ảnh dưới con trỏ đứng yên).
  - Pinch 2 ngón zoom (thiết bị cảm ứng — iPad/mobile), neo theo midpoint; 1 ngón pan khi `scale > 1`.
  - Double-click/double-tap toggle `1x ↔ 2.5x` tại điểm click.
  - Mouse drag pan khi `scale > 1` (cursor grab/grabbing).
  - Nút ZoomOut / ZoomIn / Reset (lucide icons) + label `% zoom`; keyboard focusable; ESC đóng (Radix sẵn).
  - Đóng dialog hoặc đổi ảnh (`src`) → reset `{scale: 1, offset: 0}`.
- Non-functional:
  - Scale clamp `[1, 5]`; offset clamp độc lập 2 trục để ảnh không bị kéo rời viewport.
  - Zoom/pan chỉ bật sau khi ảnh `onLoad` và rendered size đã được capture (tránh race: user zoom khi ảnh chưa load → clamp theo size 0, pan chết).
  - `touch-action: none` + listeners non-passive (React root wheel listener là passive → phải `addEventListener(..., {passive:false})` qua `useEffect` + ref).
  - Zoom/pan chỉ dùng `transform: translate() scale()` + `will-change: transform` — không re-layout.
  - File code mới >200 dòng thì tách helpers (đã tách sẵn theo thiết kế dưới).

## Architecture
- `ZoomableImageDialog` là controlled component: nhận `open`, `onOpenChange`, `src`, `alt`; state zoom nằm bên trong component.
- Dialog content mở rộng gần fullscreen (`w-[95vw] h-[92vh] max-w-none p-0 overflow-hidden`) để có không gian pan; ảnh nền `object-contain` giữa container; transform áp lên `<img>`.
- Pure helpers (test được, không phụ thuộc DOM):
  - `clampScale(scale, min = 1, max = 5)`
  - `computeZoomOffset({pointer, center, offset, scale, nextScale})` — neo điểm ảnh dưới con trỏ: `q = (pointer − center − offset) / scale`; `offset' = pointer − center − q · nextScale`
  - `clampOffset(offset, scale, renderedSize, viewportSize)` — mỗi trục: `max = max(0, (renderedSize · scale − viewportSize) / 2)`, offset bị chặn trong **range đối xứng `[−max, +max]`** (ảnh nhỏ hơn viewport ở trục nào → trục đó khóa về 0, không pan)
- Hai đường gesture riêng biệt, không trộn:
  - **Wheel handler** (non-passive, gắn trên image wrapper): phục vụ chuột thường VÀ trackpad pinch (macOS gửi `wheel` + `ctrlKey`) — cả hai đều zoom-around-cursor qua `computeZoomOffset`; trackpad pinch cho deltaY nhỏ mượt hơn nên nhân factor nhẹ (≈1.02) thay vì bước wheel (≈1.25).
  - **Touch handler** (non-passive): pinch 2 ngón (`touches.length === 2`): `nextScale = clampScale(startScale × currentDist / startDist)` với `dist = Math.hypot(dx, dy)`, zoom point = midpoint 2 ngón, rồi qua `computeZoomOffset`; 1 ngón pan khi `scale > 1`.
- Rendered size của ảnh (không dùng natural size cho clamp): capture `img.getBoundingClientRect()` trong `onLoad` và lưu vào state/ref; đổi `src` → reset cả rendered size lẫn zoom state.

## Related Code Files
- Create: `apps/web/src/app/components/essay-submission/zoom-transform-helpers.ts`
- Create: `apps/web/src/app/components/essay-submission/zoomable-image-dialog.tsx`
- Create: `apps/web/test/zoom-transform-helpers.test.ts` (glob test hiện tại chỉ chạy `test/*.test.ts` và `src/app/components/*.test.ts` flat — KHÔNG chạy được file test trong subdir `essay-submission/`, nên test đặt ở `apps/web/test/`)
- Modify: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` (thay block `<Dialog>...<img/></Dialog>` inline bằng `<ZoomableImageDialog>`; giữ state `imageZoomed` controlled + `DialogTitle` sr-only cho a11y)

## Implementation Steps
1. Viết `zoom-transform-helpers.ts` với 3 hàm pure + JSDoc ngắn giải thích bất biến (zoom-around-point, pan clamp).
2. Viết `zoom-transform-helpers.test.ts` (node:test + tsx, pattern như `apps/web/test/admin-grading-result-helpers.test.ts`): biên clampScale; computeZoomOffset giữ điểm neo (assert điểm ảnh dưới con trỏ không đổi sau zoom); clampOffset trả 0 khi ảnh nhỏ hơn viewport và bounded khi lớn hơn; scale về 1 → offset phải về 0.
3. Viết `zoomable-image-dialog.tsx`:
   - Dialog/DialogContent từ `ui/dialog`; toolbar nút + % zoom; wheel non-passive zoom-around-cursor (chuột + ctrl+wheel trackpad, factor riêng); touch pinch + pan handler riêng; double-click toggle; capture rendered size trong `onLoad` và chỉ bật zoom/pan sau đó; reset khi `open` false hoặc `src` đổi.
4. Sửa `writing-guide-panel.tsx`: import và thay Dialog inline bằng `ZoomableImageDialog`; xóa import Dialog không còn dùng.
5. Chạy `pnpm --filter @writebuddy/web test` rồi `pnpm --filter @writebuddy/web typecheck`.
6. Manual check trên dev server: đề Task 1 có ảnh → Phóng to → wheel zoom (chuột + ctrl+wheel), pinch (devtools touch emulation), double-click, drag pan, nút +/-/reset, ESC/mở lại → reset.

## Success Criteria
- [ ] Unit test helpers pass; `test` + `typecheck` pass
- [ ] Manual: zoom in/out liên tục được trong dialog (wheel/pinch/double-click/nút), pan bằng kéo khi zoomed, zoom neo con trỏ
- [ ] Đóng/mở lại dialog → zoom reset 1x; panel Task 2 và các view khác không đổi

## Risk Assessment
- **React wheel passive listener**: `onWheel` JSX attach passive → `preventDefault` vô hiệu, trang scroll theo. *Signal*: scroll nền khi wheel-zoom trong dialog. *Response*: đã thiết kế addEventListener non-passive qua ref — nếu vẫn lỗi, check devtools warning passive.
- **iOS Safari rubber-band / background scroll khi pinch**: *Signal*: body rung/scroll khi pinch trong dialog. *Response*: `touch-action: none` trên wrapper + `overscroll-behavior: contain` trên DialogContent.
- **Ảnh dọc rất dài** (screenshot đề dài): clamp 2 trục độc lập, ảnh nhỏ hơn viewport ở trục nào thì trục đó không pan — đúng hành vi lightbox chuẩn.
- **Race ảnh chưa load xong**: user zoom ngay khi mở dialog → clamp theo rendered size 0. *Signal*: pan không chạy trên ảnh vừa mở. *Response*: đã thiết kế capture size trong `onLoad` + gate zoom/pan tới khi có size.
- **Gesture conflict trackpad vs touch trên iPad + Magic Keyboard**: wheel handler và touch handler là hai đường riêng (wheel không xử lý touch) nên không double-fire; *signal*: scale nhảy gấp 2 khi pinch trên iPad — nếu gặp, kiểm tra cả hai handler có đang chạy trên cùng gesture.
- Rollback: hoàn nguyên `writing-guide-panel.tsx` về Dialog cũ (thay đổi nằm gọn trong 1 file sửa + 2 file mới không file khác dùng).
