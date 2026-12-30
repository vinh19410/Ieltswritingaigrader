import { useRef, useState, type PointerEvent, type ReactNode } from "react";

const SWIPE_DISTANCE_PX = 80;

/** A card thrown left for the first option and right for the second. The buttons below do the same. */
export function SwipeCard({ children, onSwipe, disabled }: {
  children: ReactNode;
  onSwipe: (option: 0 | 1) => void;
  disabled: boolean;
}) {
  const startX = useRef<number | null>(null);
  const [offset, setOffset] = useState(0);

  const release = (event: PointerEvent, isCancelled: boolean) => {
    if (startX.current === null) return;
    const distance = event.clientX - startX.current;
    startX.current = null;
    setOffset(0);
    if (!isCancelled && Math.abs(distance) > SWIPE_DISTANCE_PX) onSwipe(distance > 0 ? 1 : 0);
  };

  return (
    <div className="relative mx-auto mb-5 h-56 max-w-lg sm:h-66">
      <div aria-hidden="true" className="absolute inset-0 translate-y-3 scale-96 rounded-2xl border bg-card" />
      <div
        onPointerDown={(event) => {
          if (disabled || event.button !== 0) return;
          startX.current = event.clientX;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (startX.current !== null) setOffset(event.clientX - startX.current);
        }}
        onPointerUp={(event) => release(event, false)}
        onPointerCancel={(event) => release(event, true)}
        style={{ transform: offset ? `translateX(${offset}px) rotate(${offset / 22}deg)` : undefined }}
        className="absolute inset-0 grid touch-pan-y place-items-center rounded-2xl border border-border-strong bg-card p-7 text-center text-xl leading-snug font-semibold shadow-md select-none sm:text-2xl"
      >
        {children}
      </div>
    </div>
  );
}
