import { useCallback, useRef } from "react";

/**
 * Radix hands focus back to a dialog's trigger, so a dialog opened from state has
 * nowhere to return it and the next key press is lost. Spread these on its content
 * to go back to whatever had focus when it opened.
 */
export function useReturnFocus() {
  const openerRef = useRef<HTMLElement | null>(null);

  const onOpenAutoFocus = useCallback(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, []);
  const onCloseAutoFocus = useCallback((event: Event) => {
    event.preventDefault();
    openerRef.current?.focus({ preventScroll: true });
  }, []);

  return { onOpenAutoFocus, onCloseAutoFocus };
}
