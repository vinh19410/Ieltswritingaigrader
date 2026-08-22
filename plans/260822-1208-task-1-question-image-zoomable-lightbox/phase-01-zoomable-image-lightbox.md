---
phase: 1
title: "Zoomable image lightbox"
status: completed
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
  - Double-click/double-tap toggle `1x ↔ 2.5x` tại điểm click. Touch path phải phân biệt tap-vs-drag: tap chỉ tính khi tổng displacement < ~8px và duration < ~250ms (tránh tap đầu của double-tap bị tính là pan-delta).
  - Mouse drag pan khi `scale > 1` (cursor grab/grabbing).
  - `<img>` phải có `draggable={false}` + `onDragStart={(e) => e.preventDefault()}` + `select-none` — nếu không, native HTML5 image drag chiếm mouse-drag pan ngay lần kéo đầu (ghost image, stream pointermove bị ngắt).
  - Nút ZoomOut / ZoomIn / Reset (lucide icons) + label `% zoom`; keyboard focusable; ESC đóng (Radix sẵn).
  - Toolbar zoom đặt **bottom-center** (có backdrop nền để contrast với ảnh) — KHÔNG đặt top-right: `DialogContent` wrapper luôn render sẵn nút close X absolute `top-4 right-4` (`ui/dialog.tsx`); pan/wheel handlers bỏ qua pointerdown bắt đầu trên button (`event.target.closest('button')`) để drag không đóng dialog/tigger toolbar giữa gesture.
  - Đóng dialog hoặc đổi ảnh (`src`) → reset `{scale: 1, offset: 0}`.
- Non-functional:
  - Scale clamp `[1, 5]`; offset clamp độc lập 2 trục để ảnh không bị kéo rời viewport.
  - Zoom/pan chỉ bật sau khi ảnh load xong VÀ rendered size đã được capture (tránh race: user zoom khi ảnh chưa load → clamp theo size 0, pan chết). Lifecycle đầy đủ: (a) `onLoad` capture size; (b) effect mount check `img.complete && naturalWidth > 0` (ảnh cached — load event có thể đã nổ trước khi listener gắn); (c) `onError` → error fallback trong dialog + disable zoom controls (không spinner vô hạn); (d) `ResizeObserver` trên wrapper → re-capture rendered/viewport size + re-clamp offset hiện tại (chống stale khi window resize / iPad rotation).
  - `touch-action: none` + listeners non-passive (React root wheel listener là passive → phải `addEventListener(..., {passive:false})` qua `useEffect` + ref).
  - Wheel non-passive gắn trên **toàn bộ surface full-bleed của DialogContent** (không chỉ image wrapper): ảnh dọc dài có letterbox 2 bên — nếu wheel chỉ gắn trên wrapper ảnh, ctrl+wheel ở vùng letterbox rơi xuống browser page zoom của cả trang.
  - Chống double-fire wheel/touch trên cùng gesture (Chrome Android gửi kèm synthetic `wheel` + `ctrlKey=true` cho pinch): track touch-session flag (set khi `touchstart`, clear sau `touchend` + timeout ngắn); wheel handler bỏ qua event khi flag đang bật.
  - Zoom/pan chỉ dùng `transform: translate() scale()` + `will-change: transform` — không re-layout.
  - CSS `<img>` phải pin: `max-w-full max-h-full object-contain` trong flex-centered container — element box == content box đã fit (letterbox nằm ở container, không nằm trong img). Nếu dùng `w-full h-full object-contain` thì `getBoundingClientRect()` trả element box == viewport box → clampOffset tính `max > 0` ở cả 2 trục ngay cả khi content nhỏ hơn viewport → ảnh kéo rời viewport, vỡ invariant clamp.
  - File code mới >200 dòng thì tách helpers (đã tách sẵn theo thiết kế dưới).

## Architecture
- `ZoomableImageDialog` là controlled component: nhận `open`, `onOpenChange`, `src`, `alt`; state zoom nằm bên trong component.
- Dialog content mở rộng gần fullscreen (`w-[95vw] h-[92vh] max-w-none sm:max-w-none p-0 overflow-hidden` + `overscroll-behavior: contain`) để có không gian pan. **Buộc phải có cả `sm:max-w-none`**: base `DialogContent` có `sm:max-w-lg` ở variant-group riêng, `cn()` dùng tailwind-merge nên `max-w-none` (base) không xóa được `sm:max-w-lg` → thiếu nó thì dialog bị khóa 32rem trên mọi màn hình ≥640px. Chấp nhận nút close X built-in của wrapper (top-4 right-4, giữ nguyên — cần nổi bậc để đóng) nhưng toolbar zoom + % label đặt bottom-center có backdrop.
- Suppress đóng dialog khi gesture chạm mép: `onPointerDownOutside`/`onInteractOutside` → `e.preventDefault()` khi gesture đang active hoặc pointer nằm trong vùng content (pinch 2 ngón hay bắt đầu bằng 1 ngón chạm sát mép màn hình).
- `<img>` pin CSS `max-w-full max-h-full object-contain` trong flex-centered wrapper — element box == content box, `getBoundingClientRect()` đáng tin cho clamp. Transform áp lên chính `<img>`.
- Pure helpers (test được, không phụ thuộc DOM):
  - `clampScale(scale, min = 1, max = 5)`
  - `computeZoomOffset({pointer, center, offset, scale, nextScale})` — neo điểm ảnh dưới con trỏ: `q = (pointer − center − offset) / scale`; `offset' = pointer − center − q · nextScale`
  - `clampOffset(offset, scale, renderedSize, viewportSize)` — mỗi trục: `max = max(0, (renderedSize · scale − viewportSize) / 2)`, offset bị chặn trong **range đối xứng `[−max, +max]`** (ảnh nhỏ hơn viewport ở trục nào → trục đó khóa về 0, không pan)
- Hai đường gesture, được guard chống double-fire:
  - **Wheel handler** (non-passive, gắn trên surface full-bleed của DialogContent — phủ cả letterbox): phục vụ chuột thường VÀ trackpad pinch (macOS gửi `wheel` + `ctrlKey`) — cả hai đều zoom-around-cursor qua `computeZoomOffset`; trackpad pinch cho deltaY nhỏ mượt hơn nên nhân factor nhẹ (≈1.02) thay vì bước wheel (≈1.25). Bỏ qua event khi touch-session flag đang bật (Chrome Android gửi synthetic ctrl+wheel cho pinch — không guard thì scale áp 2 lần).
  - **Touch handler** (non-passive): pinch 2 ngón (`touches.length === 2`): `nextScale = clampScale(startScale × currentDist / startDist)` với `dist = Math.hypot(dx, dy)`, zoom point = midpoint 2 ngón, qua `computeZoomOffset`, **cộng thêm delta midpoint `(midpoint − startMidpoint)`** trước khi clamp (pinch + drag đồng thời là gesture phổ biến — bỏ delta này thì ảnh "chống lại" tay user). Khi số ngón thay đổi (1↔2): re-baseline `startDist/startScale/startMidpoint` và hủy pending pan. 1 ngón pan khi `scale > 1` (áp ngưỡng tap-vs-drag 8px/250ms).
- Rendered size của ảnh (không dùng natural size cho clamp): capture `img.getBoundingClientRect()` — qua `onLoad`, check `img.complete && naturalWidth > 0` khi mount (ảnh cached), và re-capture qua `ResizeObserver` trên wrapper (kèm re-clamp offset). `onError` → error fallback + disable controls. Đổi `src` → reset cả rendered size lẫn zoom state.

## Related Code Files
- Create: `apps/web/src/app/components/essay-submission/zoom-transform-helpers.ts`
- Create: `apps/web/src/app/components/essay-submission/zoomable-image-dialog.tsx`
- Create: `apps/web/test/zoom-transform-helpers.test.ts` (glob test hiện tại chạy `test/*.test.ts`, `test/*.test.tsx` và `src/app/components/*.test.ts` flat — KHÔNG chạy được file test trong subdir `essay-submission/`, nên test đặt ở `apps/web/test/`)
- Create: `apps/web/test/writing-guide-panel-zoom-dialog.test.tsx` (static markup test kiểu `renderToStaticMarkup` + node:test, pattern như `apps/web/test/admin-question-learning-surfaces-tabs.test.tsx`: render panel với question có `imageUrl` → assert sr-only `DialogTitle` tồn tại + `<img>` nhận đúng `src` qua `ZoomableImageDialog`)
- Modify: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` (thay block `<Dialog>...<img/></Dialog>` inline bằng `<ZoomableImageDialog>`; giữ state `imageZoomed` controlled + `DialogTitle` sr-only cho a11y)

## Implementation Steps
1. Viết `zoom-transform-helpers.ts` với 3 hàm pure + JSDoc ngắn giải thích bất biến (zoom-around-point, pan clamp).
2. Viết `zoom-transform-helpers.test.ts` (node:test + tsx, pattern như `apps/web/test/admin-grading-result-helpers.test.ts`): biên clampScale; computeZoomOffset giữ điểm neo (assert điểm ảnh dưới con trỏ không đổi sau zoom); clampOffset trả 0 khi ảnh nhỏ hơn viewport và bounded khi lớn hơn; scale về 1 → offset phải về 0.
3. Viết `zoomable-image-dialog.tsx`:
   - Dialog/DialogContent từ `ui/dialog` với `w-[95vw] h-[92vh] max-w-none sm:max-w-none p-0 overflow-hidden`; toolbar bottom-center (nút +/-/reset + % zoom, có backdrop); nút close X built-in giữ nguyên.
   - `<img draggable={false}>` + `onDragStart` preventDefault + `select-none`, CSS `max-w-full max-h-full object-contain` trong flex-centered wrapper.
   - Wheel non-passive gắn trên full-bleed surface của DialogContent, zoom-around-cursor (chuột + ctrl+wheel trackpad, factor riêng), bỏ qua khi touch-session flag bật.
   - Touch pinch + pan handler riêng: re-baseline khi 1↔2 ngón, pinch cộng delta midpoint, ngưỡng tap 8px/250ms cho double-tap.
   - `onPointerDownOutside`/`onInteractOutside` preventDefault khi gesture active.
   - Size lifecycle: `onLoad` capture rect; mount check `img.complete && naturalWidth > 0`; `onError` → fallback + disable controls; `ResizeObserver` re-capture + re-clamp; reset khi `open` false hoặc `src` đổi.
4. Sửa `writing-guide-panel.tsx`: import và thay Dialog inline bằng `ZoomableImageDialog`; xóa import Dialog không còn dùng; giữ `DialogTitle` sr-only.
5. Viết `writing-guide-panel-zoom-dialog.test.tsx` (renderToStaticMarkup): assert dialog markup có sr-only title + img đúng `src`.
6. Chạy `pnpm --filter @writebuddy/web test` rồi `pnpm --filter @writebuddy/web typecheck`.
7. Manual check trên dev server: đề Task 1 có ảnh → Phóng to → dialog rộng ≥90vw (không bị khóa ~512px); wheel zoom (chuột + ctrl+wheel, kể cả ở vùng letterbox), pinch (devtools touch emulation), double-click, drag pan (kéo từ góc phải-trên không đóng dialog), nút +/-/reset, ESC/mở lại → reset; đổi ảnh → reset.

## Success Criteria
- [x] Unit test helpers pass; `test` + `typecheck` pass (218/218 web suite, typecheck sạch)
- [ ] Manual: zoom in/out liên tục được trong dialog (wheel/pinch/double-click/nút), pan bằng kéo khi zoomed, zoom neo con trỏ — **deferred to beta verification trên thiết bị thật** (môi trường ship headless không chạy dev-server gesture test được; wiring tự động đã phủ bằng unit + static markup test)
- [x] Đóng/mở lại dialog → zoom reset 1x (effect reset [open, src]); panel Task 2 và các view khác không đổi (wiring test + blast-radius review: chỉ thay Dialog inline trong panel, không consumer nào khác)

## Risk Assessment
- **React wheel passive listener**: `onWheel` JSX attach passive → `preventDefault` vô hiệu, trang scroll theo. *Signal*: scroll nền khi wheel-zoom trong dialog. *Response*: đã thiết kế addEventListener non-passive qua ref — nếu vẫn lỗi, check devtools warning passive.
- **iOS Safari rubber-band / background scroll khi pinch**: *Signal*: body rung/scroll khi pinch trong dialog. *Response*: `touch-action: none` trên wrapper + `overscroll-behavior: contain` trên DialogContent.
- **Ảnh dọc rất dài** (screenshot đề dài): clamp 2 trục độc lập, ảnh nhỏ hơn viewport ở trục nào thì trục đó không pan — đúng hành vi lightbox chuẩn. Wheel gắn trên full-bleed surface nên letterbox 2 bên ảnh dọc vẫn zoom được thay vì rơi vào browser page zoom.
- **Race ảnh chưa load xong**: user zoom ngay khi mở dialog → clamp theo rendered size 0. *Signal*: pan không chạy trên ảnh vừa mở. *Response*: gate zoom/pan tới khi có size (`onLoad` + mount `complete` check); ảnh lỗi load → error fallback, không gate vô hạn.
- **Gesture conflict trackpad vs touch / synthetic wheel**: Chrome Android gửi synthetic `wheel` + `ctrlKey` cho pinch trên touchscreen → nếu không guard, scale áp 2 lần trên cùng gesture. *Response (bắt buộc, không chờ gặp)*: touch-session flag — wheel handler bỏ qua event khi touch đang active; re-baseline pinch state khi số ngón đổi. *Signal còn sót*: scale nhảy ~bình phương khi pinch → check flag wiring.
- **Native image drag chiếm pan**: thiếu `draggable={false}` → ghost-drag thay vì pan. *Signal*: kéo ảnh ra ghost image theo chuột. *Response*: `draggable={false}` + `onDragStart` preventDefault + `select-none`.
- Rollback: hoàn nguyên `writing-guide-panel.tsx` về Dialog cũ (thay đổi nằm gọn trong 1 file sửa + các file mới không file khác dùng).
