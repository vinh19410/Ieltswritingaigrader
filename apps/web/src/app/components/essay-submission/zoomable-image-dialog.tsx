import { useCallback, useEffect, useRef, useState } from "react";
import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { useReturnFocus } from "./use-return-focus";
import {
  MAX_SCALE,
  MIN_SCALE,
  clampOffset,
  clampScale,
  computeZoomOffset,
  nextZoomStep,
  type Point,
  type Size,
} from "./zoom-transform-helpers";

interface ZoomableImageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string;
  alt: string;
}

interface ZoomState {
  scale: number;
  offset: Point;
}

interface GestureSizes {
  rendered: Size;
  viewport: Size;
}

const INITIAL_ZOOM: ZoomState = { scale: 1, offset: { x: 0, y: 0 } };

/** Mouse-wheel zoom step per notch; pinch/button zoom uses the same ratio. */
const WHEEL_STEP = 1.25;
/** Trackpad pinch sends tiny ctrl+wheel deltas — scale smoothly instead. */
const TRACKPAD_PINCH_SENSITIVITY = 0.01;
const DOUBLE_TAP_SCALE = 2.5;
/** Tap-vs-drag discrimination for touch: short + barely moved counts as tap. */
const TAP_SLOP_PX = 8;
const TAP_MAX_DURATION_MS = 250;
const DOUBLE_TAP_WINDOW_MS = 300;
const DOUBLE_TAP_SLOP_PX = 32;
/**
 * Chrome on touch devices keeps firing synthetic `wheel` (ctrlKey) briefly
 * after the fingers lift; ignore wheel events for this long after touchend.
 */
const TOUCH_SESSION_LINGER_MS = 500;

/**
 * Fullscreen-ish lightbox for the Task 1 question image: wheel zoom (mouse +
 * ctrl+wheel trackpad pinch), two-finger pinch, double-click/double-tap
 * toggle, drag pan with bounds clamping, and +/-/reset toolbar. Zoom state is
 * internal and resets whenever the dialog closes or the image source changes.
 */
export function ZoomableImageDialog({
  open,
  onOpenChange,
  src,
  alt,
}: ZoomableImageDialogProps) {
  const { t } = useTranslation("studio");
  const returnFocus = useReturnFocus();
  const [zoom, setZoom] = useState<ZoomState>(INITIAL_ZOOM);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [panning, setPanning] = useState(false);

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const sizesRef = useRef<GestureSizes | null>(null);
  // Mirror of `zoom` for gesture handlers that must read the current value
  // at event time (native listeners and gesture starts).
  const zoomRef = useRef(zoom);

  const touchActiveRef = useRef(false);
  const touchClearTimerRef = useRef<number | null>(null);
  const panRef = useRef<{ startX: number; startY: number; startOffset: Point } | null>(null);
  // A touch pan candidate stays "unarmed" until the finger actually drags
  // beyond the tap slop; only armed pans suppress the tap branch in touchend,
  // so a plain tap while zoomed never counts as a pan and double-tap zoom-out
  // stays reachable.
  const panArmedRef = useRef(false);
  const pinchRef = useRef<{
    startDist: number;
    startScale: number;
    startOffset: Point;
    startMidpoint: Point;
  } | null>(null);
  const tapStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // Reset everything when the dialog closes/reopens or the image changes.
  useEffect(() => {
    setZoom(INITIAL_ZOOM);
    setReady(false);
    setLoadError(false);
    setPanning(false);
    sizesRef.current = null;
    panRef.current = null;
    panArmedRef.current = false;
    pinchRef.current = null;
    tapStartRef.current = null;
    lastTapRef.current = null;
  }, [open, src]);

  /** Read back the fitted image size + surface size; re-clamp current zoom. */
  const captureSizes = useCallback(() => {
    const img = imgRef.current;
    const surface = surfaceRef.current;
    if (!img || !surface) return;
    // Guard cached images: the load event may have fired before listeners
    // attached, so also treat a completed image as measured.
    if (!img.complete || img.naturalWidth === 0) return;
    // offsetWidth/Height are the layout box WITHOUT the zoom transform —
    // getBoundingClientRect() would report fitted × scale while zoomed and
    // pollute the clamp bounds when re-captured on resize/rotation.
    const surfaceRect = surface.getBoundingClientRect();
    if (img.offsetWidth === 0 || img.offsetHeight === 0 || surfaceRect.width === 0) {
      return;
    }
    sizesRef.current = {
      rendered: { width: img.offsetWidth, height: img.offsetHeight },
      viewport: { width: surfaceRect.width, height: surfaceRect.height },
    };
    setReady(true);
    setZoom((prev) => {
      const sizes = sizesRef.current;
      if (!sizes) return prev;
      return {
        scale: prev.scale,
        offset: clampOffset(prev.offset, prev.scale, sizes.rendered, sizes.viewport),
      };
    });
  }, []);

  // Capture on mount (cached images), then re-capture + re-clamp whenever the
  // surface or the image box resizes (window resize, device rotation).
  useEffect(() => {
    if (!open) return;
    const surface = surfaceRef.current;
    const img = imgRef.current;
    if (!surface || !img) return;
    captureSizes();
    const observer = new ResizeObserver(() => captureSizes());
    observer.observe(surface);
    observer.observe(img);
    return () => observer.disconnect();
  }, [open, src, captureSizes]);

  const markTouchSession = useCallback(() => {
    touchActiveRef.current = true;
    if (touchClearTimerRef.current !== null) {
      window.clearTimeout(touchClearTimerRef.current);
    }
  }, []);

  const scheduleTouchSessionEnd = useCallback(() => {
    touchClearTimerRef.current = window.setTimeout(() => {
      touchActiveRef.current = false;
    }, TOUCH_SESSION_LINGER_MS);
  }, []);

  const surfaceRectCenter = useCallback((): { rect: DOMRect; center: Point } | null => {
    const surface = surfaceRef.current;
    if (!surface) return null;
    const rect = surface.getBoundingClientRect();
    return { rect, center: { x: rect.width / 2, y: rect.height / 2 } };
  }, []);

  const toggleZoomAt = useCallback((clientX: number, clientY: number) => {
    const sizes = sizesRef.current;
    const geometry = surfaceRectCenter();
    if (!sizes || !geometry) return;
    const pointer = {
      x: clientX - geometry.rect.left,
      y: clientY - geometry.rect.top,
    };
    setZoom((prev) => {
      if (prev.scale <= 1.001) {
        const nextScale = clampScale(DOUBLE_TAP_SCALE);
        const offset = computeZoomOffset({
          pointer,
          center: geometry.center,
          offset: prev.offset,
          scale: prev.scale,
          nextScale,
        });
        return {
          scale: nextScale,
          offset: clampOffset(offset, nextScale, sizes.rendered, sizes.viewport),
        };
      }
      return INITIAL_ZOOM;
    });
  }, [surfaceRectCenter]);

  const zoomByStep = useCallback(
    (direction: 1 | -1) => {
      const sizes = sizesRef.current;
      const geometry = surfaceRectCenter();
      if (!sizes || !geometry) return;
      setZoom((prev) => {
        // Toolbar buttons step through browser-style presets (100 ↔ 90 ↔ 75
        // ...) rather than ×1.25 hops, so zooming below fit lands on exact
        // familiar percentages.
        const nextScale = clampScale(nextZoomStep(prev.scale, direction));
        const offset = computeZoomOffset({
          // Zooming from the toolbar anchors at the viewport center.
          pointer: geometry.center,
          center: geometry.center,
          offset: prev.offset,
          scale: prev.scale,
          nextScale,
        });
        return {
          scale: nextScale,
          offset: clampOffset(offset, nextScale, sizes.rendered, sizes.viewport),
        };
      });
    },
    [surfaceRectCenter],
  );

  // Non-passive wheel on the whole surface (covers the letterbox too): mouse
  // wheel AND macOS trackpad pinch (ctrl+wheel) zoom around the cursor.
  useEffect(() => {
    if (!open) return;
    const surface = surfaceRef.current;
    if (!surface) return;
    const onWheel = (event: WheelEvent) => {
      // Touch screens may emit synthetic ctrl+wheel for the same pinch —
      // skip while a touch session is (or just was) active to avoid
      // double-applying the zoom. Still preventDefault: the trailing
      // synthetic ctrl+wheel would otherwise page-zoom the whole app.
      if (touchActiveRef.current) {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      const sizes = sizesRef.current;
      const geometry = surfaceRectCenter();
      if (!sizes || !geometry) return;
      const pointer = {
        x: event.clientX - geometry.rect.left,
        y: event.clientY - geometry.rect.top,
      };
      const { deltaY, ctrlKey } = event;
      setZoom((prev) => {
        const factor = ctrlKey
          ? Math.exp(-deltaY * TRACKPAD_PINCH_SENSITIVITY)
          : deltaY < 0
            ? WHEEL_STEP
            : 1 / WHEEL_STEP;
        const nextScale = clampScale(prev.scale * factor);
        const offset = computeZoomOffset({
          pointer,
          center: geometry.center,
          offset: prev.offset,
          scale: prev.scale,
          nextScale,
        });
        return {
          scale: nextScale,
          offset: clampOffset(offset, nextScale, sizes.rendered, sizes.viewport),
        };
      });
    };
    surface.addEventListener("wheel", onWheel, { passive: false });
    return () => surface.removeEventListener("wheel", onWheel);
  }, [open, surfaceRectCenter]);

  // Touch path: two-finger pinch (anchored at the midpoint, carrying midpoint
  // drag) and one-finger pan while zoomed. Native + non-passive.
  useEffect(() => {
    if (!open) return;
    const surface = surfaceRef.current;
    if (!surface) return;

    const touchPoint = (touch: Touch): Point => ({ x: touch.clientX, y: touch.clientY });
    const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

    const onTouchStart = (event: TouchEvent) => {
      markTouchSession();
      if (event.touches.length === 2) {
        // Entering a pinch from any finger count: re-baseline everything and
        // cancel any pending pan/tap.
        panRef.current = null;
        panArmedRef.current = false;
        tapStartRef.current = null;
        setPanning(false);
        const a = touchPoint(event.touches[0]);
        const b = touchPoint(event.touches[1]);
        pinchRef.current = {
          startDist: distance(a, b),
          startScale: zoomRef.current.scale,
          startOffset: zoomRef.current.offset,
          startMidpoint: {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
          },
        };
      } else if (event.touches.length === 1) {
        const touch = touchPoint(event.touches[0]);
        tapStartRef.current = { ...touch, time: Date.now() };
        if (zoomRef.current.scale > 1 && sizesRef.current) {
          panRef.current = {
            startX: touch.x,
            startY: touch.y,
            startOffset: zoomRef.current.offset,
          };
          // Candidate only — arms in touchmove once past the tap slop.
          panArmedRef.current = false;
          setPanning(true);
        }
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      const sizes = sizesRef.current;
      if (!sizes) return;
      const geometry = surfaceRectCenter();
      if (!geometry) return;

      if (event.touches.length === 2 && pinchRef.current) {
        event.preventDefault();
        const pinch = pinchRef.current;
        const a = touchPoint(event.touches[0]);
        const b = touchPoint(event.touches[1]);
        const dist = distance(a, b);
        const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (pinch.startDist === 0) return;
        const nextScale = clampScale(pinch.startScale * (dist / pinch.startDist));
        const pointer = {
          x: midpoint.x - geometry.rect.left,
          y: midpoint.y - geometry.rect.top,
        };
        let offset = computeZoomOffset({
          pointer,
          center: geometry.center,
          offset: pinch.startOffset,
          scale: pinch.startScale,
          nextScale,
        });
        // Carry the midpoint drag so pinch+drag follows the fingers instead
        // of fighting the clamp.
        offset = {
          x: offset.x + (midpoint.x - pinch.startMidpoint.x),
          y: offset.y + (midpoint.y - pinch.startMidpoint.y),
        };
        setZoom({
          scale: nextScale,
          offset: clampOffset(offset, nextScale, sizes.rendered, sizes.viewport),
        });
        return;
      }

      if (event.touches.length === 1) {
        const touch = touchPoint(event.touches[0]);
        // Invalidate the tap candidate as soon as it becomes a drag.
        const tap = tapStartRef.current;
        if (tap && distance(touch, tap) > TAP_SLOP_PX) {
          tapStartRef.current = null;
        }
        const pan = panRef.current;
        if (pan) {
          if (
            !panArmedRef.current &&
            distance(touch, { x: pan.startX, y: pan.startY }) > TAP_SLOP_PX
          ) {
            panArmedRef.current = true;
          }
          event.preventDefault();
          setZoom((prev) => ({
            scale: prev.scale,
            offset: clampOffset(
              {
                x: pan.startOffset.x + (touch.x - pan.startX),
                y: pan.startOffset.y + (touch.y - pan.startY),
              },
              prev.scale,
              sizes.rendered,
              sizes.viewport,
            ),
          }));
        }
      }
    };

    const onTouchEnd = (event: TouchEvent) => {
      scheduleTouchSessionEnd();
      if (event.touches.length === 1) {
        // Pinch dropped to one finger: re-baseline as a fresh pan gesture.
        pinchRef.current = null;
        tapStartRef.current = null;
        const touch = touchPoint(event.touches[0]);
        if (zoomRef.current.scale > 1 && sizesRef.current) {
          panRef.current = {
            startX: touch.x,
            startY: touch.y,
            startOffset: zoomRef.current.offset,
          };
          // Continuation of a pinch drag — never a tap candidate.
          panArmedRef.current = true;
          setPanning(true);
        } else {
          panRef.current = null;
          setPanning(false);
        }
        return;
      }
      if (event.touches.length === 0) {
        const wasPan = panArmedRef.current;
        panArmedRef.current = false;
        panRef.current = null;
        pinchRef.current = null;
        setPanning(false);
        const tap = tapStartRef.current;
        tapStartRef.current = null;
        const now = Date.now();
        if (
          !wasPan &&
          tap &&
          now - tap.time <= TAP_MAX_DURATION_MS
        ) {
          const last = lastTapRef.current;
          if (
            last &&
            now - last.time <= DOUBLE_TAP_WINDOW_MS &&
            distance(tap, last) <= DOUBLE_TAP_SLOP_PX
          ) {
            lastTapRef.current = null;
            toggleZoomAt(tap.x, tap.y);
          } else {
            lastTapRef.current = { ...tap, time: now };
          }
        } else {
          lastTapRef.current = null;
        }
      }
    };

    const onTouchCancel = () => {
      scheduleTouchSessionEnd();
      panRef.current = null;
      panArmedRef.current = false;
      pinchRef.current = null;
      tapStartRef.current = null;
      setPanning(false);
    };

    surface.addEventListener("touchstart", onTouchStart, { passive: false });
    surface.addEventListener("touchmove", onTouchMove, { passive: false });
    surface.addEventListener("touchend", onTouchEnd, { passive: false });
    surface.addEventListener("touchcancel", onTouchCancel, { passive: false });
    return () => {
      surface.removeEventListener("touchstart", onTouchStart);
      surface.removeEventListener("touchmove", onTouchMove);
      surface.removeEventListener("touchend", onTouchEnd);
      surface.removeEventListener("touchcancel", onTouchCancel);
      if (touchClearTimerRef.current !== null) {
        window.clearTimeout(touchClearTimerRef.current);
      }
      // The linger timer above never fires when the dialog closes inside its
      // window; reset the flag so a stale touch session cannot silently kill
      // wheel zoom after a reopen.
      touchActiveRef.current = false;
    };
  }, [open, markTouchSession, scheduleTouchSessionEnd, surfaceRectCenter, toggleZoomAt]);

  // Mouse pan: React pointer events, mouse pointers only (touch has its own
  // path above, so the two never double-handle a gesture).
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    // Let clicks on toolbar buttons behave normally — never start a pan there.
    if ((event.target as HTMLElement).closest("button")) return;
    if (!sizesRef.current || zoomRef.current.scale <= 1) return;
    panRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startOffset: zoomRef.current.offset,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setPanning(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const pan = panRef.current;
    const sizes = sizesRef.current;
    if (!pan || !sizes) return;
    setZoom((prev) => ({
      scale: prev.scale,
      offset: clampOffset(
        {
          x: pan.startOffset.x + (event.clientX - pan.startX),
          y: pan.startOffset.y + (event.clientY - pan.startY),
        },
        prev.scale,
        sizes.rendered,
        sizes.viewport,
      ),
    }));
  };

  const endMousePan = (event?: ReactPointerEvent<HTMLDivElement>) => {
    // Pointer capture auto-releases on pointerup per spec, but release it
    // defensively so an interrupted gesture (tab switch, browser sleep)
    // cannot leave the capture stuck on the surface.
    if (event?.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    panRef.current = null;
    setPanning(false);
  };

  const handleDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    toggleZoomAt(event.clientX, event.clientY);
  };

  // A pinch that starts at the very screen edge lands its first touch
  // outside the content box; keep touch outside-presses from closing the
  // dialog (mouse click-outside still closes, as desktop users expect).
  const handlePointerDownOutside = (
    event: CustomEvent<{ originalEvent: Event }>,
  ) => {
    const original = event.detail?.originalEvent as PointerEvent | undefined;
    if (touchActiveRef.current || original?.pointerType === "touch") {
      event.preventDefault();
    }
  };

  const handleInteractOutside = (event: CustomEvent<{ originalEvent: Event }>) => {
    if (touchActiveRef.current) event.preventDefault();
  };

  const zoomPercent = Math.round(zoom.scale * 100);
  const controlsDisabled = !ready || loadError;
  const isAtInitialZoom =
    zoom.scale === 1 && zoom.offset.x === 0 && zoom.offset.y === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[92dvh] w-[95vw] max-w-none flex-col gap-0 overflow-hidden overscroll-contain p-0 sm:max-w-none"
        {...returnFocus}
        onPointerDownOutside={handlePointerDownOutside}
        onInteractOutside={handleInteractOutside}
      >
        <DialogTitle className="sr-only">{alt}</DialogTitle>
        <div
          ref={surfaceRef}
          className="relative flex min-h-0 flex-1 touch-none select-none items-center justify-center overflow-hidden"
          style={{
            cursor: zoom.scale > 1 ? (panning ? "grabbing" : "grab") : "default",
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endMousePan}
          onPointerCancel={endMousePan}
          onDoubleClick={handleDoubleClick}
        >
          {loadError ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              {t("zoom.loadError")}
            </p>
          ) : (
            <img
              ref={imgRef}
              src={src}
              alt={alt}
              draggable={false}
              onDragStart={(event) => event.preventDefault()}
              onLoad={captureSizes}
              onError={() => setLoadError(true)}
              className="max-h-full max-w-full object-contain will-change-transform"
              style={{
                transform: `translate(${zoom.offset.x}px, ${zoom.offset.y}px) scale(${zoom.scale})`,
              }}
            />
          )}
        </div>
        <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-foreground/85 px-3 py-1.5 text-background shadow-lg backdrop-blur-sm">
          <ToolbarButton
            label={t("zoom.out")}
            disabled={controlsDisabled || zoom.scale <= MIN_SCALE + 1e-9}
            onClick={() => zoomByStep(-1)}
          >
            <ZoomOut className="size-4" />
          </ToolbarButton>
          <span className="min-w-12 text-center text-xs font-medium tabular-nums">
            {zoomPercent}%
          </span>
          <ToolbarButton
            label={t("zoom.in")}
            disabled={controlsDisabled || zoom.scale >= MAX_SCALE - 1e-9}
            onClick={() => zoomByStep(1)}
          >
            <ZoomIn className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            label={t("zoom.reset")}
            disabled={controlsDisabled || isAtInitialZoom}
            onClick={() => setZoom(INITIAL_ZOOM)}
          >
            <RotateCcw className="size-4" />
          </ToolbarButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ToolbarButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex items-center justify-center rounded-full p-1.5 transition-colors pointer-coarse:size-11 hover:bg-background/20 focus-visible:ring-2 focus-visible:ring-background/70 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}
