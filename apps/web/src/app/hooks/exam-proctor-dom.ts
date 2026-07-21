import type { ProctorSignalState } from "../components/full-test-proctor-violation-reducer";

export const MAX_PROCTOR_WARNINGS = 2;
export const FORCE_SUBMIT_AT = MAX_PROCTOR_WARNINGS + 1;
export const PROCTOR_DEBOUNCE_MS = 300;
export const UNCLEAN_LEAVE_KEY = "wb_full_test_unclean_leave";

export function readDocumentSignals(): Pick<
  ProctorSignalState,
  "isVisible" | "isFocused" | "isFullscreen"
> {
  if (typeof document === "undefined") {
    return { isVisible: true, isFocused: true, isFullscreen: false };
  }
  return {
    isVisible: document.visibilityState !== "hidden",
    isFocused: typeof document.hasFocus === "function" ? document.hasFocus() : true,
    isFullscreen: Boolean(document.fullscreenElement),
  };
}

export async function requestExamFullscreen(): Promise<boolean> {
  if (typeof document === "undefined") return false;
  const root = document.documentElement;
  if (!root.requestFullscreen) return false;
  if (document.fullscreenElement) return true;
  try {
    await root.requestFullscreen();
    return true;
  } catch {
    return false;
  }
}

export function exitExamFullscreen(): void {
  if (typeof document === "undefined") return;
  if (!document.fullscreenElement || !document.exitFullscreen) return;
  void document.exitFullscreen().catch(() => undefined);
}
