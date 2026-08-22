/**
 * Pure math helpers for the zoomable image lightbox.
 *
 * Coordinate model: the image is centered in the viewport and rendered at
 * `renderedSize` (its element box, which equals the fitted content box). A
 * zoom/pan state is `{ scale, offset }` where `offset` is a screen-space
 * translation applied before the scale around the image center, i.e. the
 * screen position of an image point `q` (measured from the image center, in
 * unscaled pixels) is `viewportCenter + offset + q * scale`.
 */
export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export const MIN_SCALE = 0.5;
export const MAX_SCALE = 5;

/**
 * Browser-style zoom presets for the toolbar buttons, so stepping out from
 * 100% lands on exact familiar values (90%, 75%, ...) instead of ×0.8 hops,
 * and stepping in from 100% hits 110%, 125%, ...
 */
export const ZOOM_STOPS = [
  0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5,
] as const;

/**
 * Next toolbar zoom preset strictly above (direction 1) or strictly below
 * (direction -1) the current scale. Continuous gestures (wheel/pinch) can
 * land between stops; this snaps to the adjacent stop. Returns the floor /
 * ceiling stop when already past the last one in that direction.
 */
export function nextZoomStep(scale: number, direction: 1 | -1): number {
  const epsilon = 1e-9;
  if (direction > 0) {
    for (const stop of ZOOM_STOPS) {
      if (stop > scale + epsilon) return stop;
    }
    return ZOOM_STOPS[ZOOM_STOPS.length - 1];
  }
  for (let i = ZOOM_STOPS.length - 1; i >= 0; i -= 1) {
    const stop = ZOOM_STOPS[i];
    if (stop < scale - epsilon) return stop;
  }
  return ZOOM_STOPS[0];
}

/** Clamp a scale factor into the lightbox zoom range (default [0.5, 5]). */
export function clampScale(
  scale: number,
  min: number = MIN_SCALE,
  max: number = MAX_SCALE,
): number {
  return Math.min(max, Math.max(min, scale));
}

export interface ComputeZoomOffsetInput {
  /** Screen-space pointer position relative to the surface top-left. */
  pointer: Point;
  /** Screen-space viewport center relative to the surface top-left. */
  center: Point;
  /** Current pan offset. */
  offset: Point;
  /** Current scale (> 0). */
  scale: number;
  /** Requested next scale. */
  nextScale: number;
}

/**
 * Zoom-around-point: keep the image point under `pointer` fixed while the
 * scale changes. Invariant: `(pointer − center − offset) / scale` equals
 * `(pointer − center − offset') / nextScale`. The returned offset is NOT
 * clamped — pair with {@link clampOffset}.
 */
export function computeZoomOffset({
  pointer,
  center,
  offset,
  scale,
  nextScale,
}: ComputeZoomOffsetInput): Point {
  const qx = (pointer.x - center.x - offset.x) / scale;
  const qy = (pointer.y - center.y - offset.y) / scale;
  return {
    x: pointer.x - center.x - qx * nextScale,
    y: pointer.y - center.y - qy * nextScale,
  };
}

function clampAxis(value: number, max: number): number {
  // max <= 0 means the scaled image fits on this axis: lock it to +0 (avoid
  // the -0 that Math.max(-0, negative) would produce).
  if (max <= 0) return 0;
  return Math.min(max, Math.max(-max, value));
}

/**
 * Clamp the pan offset per axis so the image can never be dragged out of the
 * viewport. Each axis allows the symmetric range [−max, +max] where
 * `max = (renderedSize · scale − viewportSize) / 2`; an axis whose scaled
 * image fits inside the viewport is locked to 0 (no pan on that axis).
 */
export function clampOffset(
  offset: Point,
  scale: number,
  renderedSize: Size,
  viewportSize: Size,
): Point {
  const maxX = (renderedSize.width * scale - viewportSize.width) / 2;
  const maxY = (renderedSize.height * scale - viewportSize.height) / 2;
  return {
    x: clampAxis(offset.x, maxX),
    y: clampAxis(offset.y, maxY),
  };
}
