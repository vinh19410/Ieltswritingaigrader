import { useEffect, useRef } from "react";
import { postWaitEvent, type WaitTelemetryKind } from "../api-client";

export type WaitSurfaceKind = "grading" | "rewrite" | "full-test";

export function resolveWaitTelemetryKind(
  surfaceKind: WaitSurfaceKind,
  reason: "pagehide" | "tab-hidden",
): WaitTelemetryKind {
  return reason === "tab-hidden" ? "tab-hidden" : surfaceKind;
}

export function useWaitTelemetry(
  kind: WaitSurfaceKind,
  isPending: boolean,
  submissionId?: string,
): void {
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (isPending) {
      if (startedAtRef.current == null) startedAtRef.current = Date.now();
    } else {
      startedAtRef.current = null;
    }
  }, [isPending]);

  useEffect(() => {
    if (!isPending) return;

    const send = (reason: "pagehide" | "tab-hidden") => {
      const startedAt = startedAtRef.current ?? Date.now();
      void postWaitEvent({
        kind: resolveWaitTelemetryKind(kind, reason),
        elapsedMs: Date.now() - startedAt,
        submissionId,
        phase: reason === "tab-hidden" ? kind : undefined,
      });
    };

    const onPageHide = () => send("pagehide");
    const onVisibility = () => {
      if (document.visibilityState === "hidden") send("tab-hidden");
    };

    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isPending, kind, submissionId]);
}
