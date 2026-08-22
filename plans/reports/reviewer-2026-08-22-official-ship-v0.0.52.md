# Reviewer report — official ship v0.0.52 (develop → main)

Date: 2026-08-22
Scope: `git diff origin/main...HEAD -- apps/web` (5 files, +993/−15)
Verdict: **DONE_WITH_CONCERNS — nên fix C1 trước khi merge** (C1 là regression hành vi touch đã liệt kê trong feature intent; fix ~5 dòng, không đổi contract)

## Verification performed
- `pnpm test` (apps/web): 224/224 pass
- `pnpm typecheck` (apps/web): sạch
- Đọc full diff + 2 file mới + plan `plans/260822-1208-task-1-question-image-zoomable-lightbox/phase-01-zoomable-image-lightbox.md` (fact-check claim vs code)
- Grep consumer: `ZoomableImageDialog` chỉ dùng trong `writing-guide-panel.tsx` — blast radius đúng như plan

## Findings — Pass 1 (critical: security/correctness)

### C1. Double-tap zoom-out trên touch KHÔNG hoạt động khi đã zoom (scale > 1)
- File: `apps/web/src/app/components/essay-submission/zoomable-image-dialog.tsx:306-313` + `:402-414`
- Severity: critical
- Evidence: touchstart 1 ngón khi `scale > 1` set `panRef` NGAY bất kể có di chuyển hay không (:306-313). Tại touchend, `wasPan = panRef.current !== null` (:403) luôn true → nhánh tap `if (!wasPan && tap && ...)` (:410) không bao giờ reached → `toggleZoomAt` không bao giờ fire khi zoomed. Kết quả: double-tap chỉ zoom ĐƯỢC vào (1x→2.5x), không zoom ra được (2.5x→1x) trên touch. Mouse double-click vẫn OK (path riêng).
- Feature intent + plan requirement bị vi phạm: task intent ghi "double-click/double-tap toggle"; plan phase-01 dòng 19 yêu cầu rõ "tránh tap đầu của double-tap bị tính là pan-delta" — code chỉ guard `tapStartRef` (hủy tap candidate khi move >8px ở :359-361) nhưng flag `wasPan` vẫn đánh dấu tap đứng yên là pan.
- Fix đề xuất: phân loại pan lười — giữ `panRef` eager làm baseline offset, thêm `panArmedRef` set true trong touchmove khi `distance > TAP_SLOP_PX`, reset ở touchstart; dùng `wasPan = panArmedRef.current` tại touchend. Test hiện tại không catch được (không gesture test) — đúng gap manual verification đã defer.

### C2. `touchActiveRef` stale-true qua close/reopen → wheel zoom chết im lặng trên thiết bị hybrid
- File: `apps/web/src/app/components/essay-submission/zoomable-image-dialog.tsx:444-452` (cleanup clear timer nhưng không reset flag) + `:96-106` (reset effect không reset flag)
- Severity: critical (tần suất thấp, tự heal sau 1 lần chạm surface)
- Evidence: cleanup touch-effect chỉ `clearTimeout(touchClearTimerRef)` (:449-451), không set `touchActiveRef.current = false`; reset effect `[open, src]` cũng không. Nếu dialog đóng trong cửa sổ 500ms touch-linger (VD touchscreen laptop: chạm surface xong lập tức tap nút X, hoặc Escape ngay sau pinch), flag giữ true. Reopen → wheel handler (:237-240) preventDefault + drop MỌI wheel event (kể cả chuột thật) đến khi user chạm surface thêm lần nữa (touchstart→touchend→+500ms).
- Fix đề xuất: thêm `touchActiveRef.current = false;` vào cleanup effect touch (:444) hoặc vào reset effect (:96).

## Findings — Pass 2 (informational)

### I1. Wheel không capture trên vùng toolbar pill
- `zoomable-image-dialog.tsx:566` — toolbar là sibling của surface (absolute bottom), không phải con → wheel/ctrl+wheel trên pill không vào listener của surface → ctrl+wheel tại đó trigger browser page-zoom cả trang. Vùng nhỏ (~pill 36px cao). Plan yêu cầu wheel trên "toàn bộ surface" — letterbox ĐÃ cover, chỉ pill là sót.

### I2. Wheel thật bị swallow trong 500ms touch-linger
- `zoomable-image-dialog.tsx:237-241` — mọi wheel event trong linger window bị preventDefault + drop, kể cả mouse wheel thật. Tradeoff đã comment rõ ràng (chống synthetic ctrl+wheel Chrome Android) — chấp nhận được, ghi nhận thôi.

### I3. Epsilon + magic threshold trùng lặp
- `1e-9` lặp 3 chỗ: `zoom-transform-helpers.ts:40`, `zoomable-image-dialog.tsx:569,579`; `1.001` threshold tại `:181`. Nên export `SCALE_EPSILON` từ helpers.

### I4. `clampScale(scale, min, max)` params tùy chọn không caller nào dùng
- `zoom-transform-helpers.ts:55-61` — mọi call đều default. YAGNI: bỏ params hoặc dùng.

### I5. Test gaps vs gesture behaviors
- Không có gesture test nào (wheel/pinch/double-tap/pan wiring) — đã acknowledge trong comment test (`writing-guide-panel-zoom-dialog.test.tsx:62-66`) + plan success criteria (manual deferred to beta). C1 slip qua đúng gap này.
- `writing-guide-panel-zoom-dialog.test.tsx:43-48`: assertion "passes the question image through" thực ra match thumbnail img trong panel, không phải img trong dialog (portal render rỗng ở static markup) — tên test hơi mạnh hơn điều nó chứng minh; comment đã trung thực về giới hạn.
- Helpers math được phủ tốt (invariant zoom-around-point, clamp độc lập 2 trục, preset stops 1↔0.9↔0.75, boundary min/max).

### I6. File 620 dòng vs guideline 200 dòng
- `zoomable-image-dialog.tsx` — helpers đã tách, nhưng có thể tách tiếp gesture hooks (`useSurfaceWheel`, `useSurfaceTouch`). Không block.

### I7. `isAtInitialZoom` strict equality
- `:523-524` — float dust từ wheel quay về ~1 giữ nút Reset enabled vô nghĩa. Cosmetic.

## Verified clean (Pass 1 checklist)
- **XSS/injection**: `src`/`alt` chỉ qua React props (escaped), không `dangerouslySetInnerHTML`; transform string (`:561`) build toàn từ số đã clamp. Không vector.
- **Listener leaks**: wheel (`:270-271`) + 4 touch listeners (`:440-452`) add khi open / remove trong cùng effect cleanup; ResizeObserver disconnect (`:146-149`); touch timer cleared.
- **Non-passive**: wheel + touch* đều `{ passive: false }` có chủ đích (cần preventDefault); `touch-none` trên surface + `overscroll-contain` trên DialogContent (`:529,536`).
- **NaN/Infinity**: pinch chia `startDist === 0` được guard (`:330`); scale luôn qua `clampScale` (≥0.5) trước khi chia trong `computeZoomOffset`; `clampAxis` tránh −0 (`helpers:97-102`); `captureSizes` guard size 0 + cached image qua `img.complete` (`:115-121`).
- **Hooks**: không conditional hook; deps đúng (callbacks ổn định qua useCallback); gesture đọc qua ref + functional `setZoom` — không stale closure trong pan/pinch math.
- **Unmount/close race**: listener gate trên `open`; reset effect clear gesture refs khi close/đổi src (`:96-106`).
- **Class conflict**: `cn()` = clsx + tailwind-merge (`ui/utils.ts`) → `p-0` thắng `p-6`, `max-w-none` thắng `max-w-[calc(100%-2rem)]`, `sm:max-w-none` thắng `sm:max-w-lg` — đúng trap plan dòng 37 đã cảnh báo.
- **Zoom math khớp CSS**: `translate() scale()` quanh center ảnh == model `viewportCenter + offset + q·scale`; ảnh flex-centered giữ invariant center; `offsetWidth` (không phải getBoundingClientRect) tránh transform pollution (`:116-118`).
- **Feature claims fact-checked**: zoom-out below fit qua ZOOM_STOPS (test pin 1→0.9, snap 1.13→1.25); reset khi close/đổi src; toolbar anchors center; pinch + midpoint-delta (`:345-348`).
- **Conventions**: label tiếng Việt, sr-only DialogTitle giữ nguyên, lucide icons, pattern test node:test + renderToStaticMarkup giống test hiện có.

## Metrics
- Tests: 224/224 pass (đã chạy)
- Typecheck: sạch (đã chạy)
- Lint: không có lint script trong `apps/web/package.json` (chỉ build/dev/test/typecheck) — n/a

## Unresolved questions
- Không. C1 nên fix pre-merge (beta verification trên device thật sẽ catch, nhưng fix sẵn rẻ hơn 1 round-trip).
