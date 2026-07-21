import { useCallback, useEffect, useRef, useState } from "react";
import {
  createInitialProctorState,
  reduceProctorEvent,
  type ProctorEvent,
  type ProctorSignalState,
} from "../components/full-test-proctor-violation-reducer";
import {
  exitExamFullscreen,
  FORCE_SUBMIT_AT,
  PROCTOR_DEBOUNCE_MS,
  readDocumentSignals,
  requestExamFullscreen,
  UNCLEAN_LEAVE_KEY,
} from "./exam-proctor-dom";

export type UseExamProctorOptions = {
  enabled: boolean;
  sessionKey: string | null;
  initialViolationCount: number;
  onViolationCountChange: (count: number) => void;
  onForceSubmit: () => void;
};

export type UseExamProctorResult = {
  showWarning: boolean;
  remainingWarnings: number;
  acknowledgeWarning: () => void;
  beginTeardown: () => void;
  requestExamFullscreen: () => Promise<void>;
};

export { requestExamFullscreen } from "./exam-proctor-dom";

export function useExamProctor({
  enabled,
  sessionKey,
  initialViolationCount,
  onViolationCountChange,
  onForceSubmit,
}: UseExamProctorOptions): UseExamProctorResult {
  const [showWarning, setShowWarning] = useState(false);
  const [violationCount, setViolationCount] = useState(initialViolationCount);
  const stateRef = useRef<ProctorSignalState>(createInitialProctorState(initialViolationCount));
  const pendingEventsRef = useRef<ProctorEvent[]>([]);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const forcedRef = useRef(false);
  const onViolationCountChangeRef = useRef(onViolationCountChange);
  const onForceSubmitRef = useRef(onForceSubmit);
  const initialCountRef = useRef(initialViolationCount);

  onViolationCountChangeRef.current = onViolationCountChange;
  onForceSubmitRef.current = onForceSubmit;
  initialCountRef.current = initialViolationCount;

  const applyResult = useCallback((next: ProctorSignalState, justViolated: boolean) => {
    const previousCount = stateRef.current.violationCount;
    stateRef.current = next;
    if (next.violationCount !== previousCount) {
      setViolationCount(next.violationCount);
      onViolationCountChangeRef.current(next.violationCount);
    }
    if (!justViolated) return;

    if (next.violationCount >= FORCE_SUBMIT_AT) {
      if (forcedRef.current) return;
      forcedRef.current = true;
      setShowWarning(false);
      onForceSubmitRef.current();
      return;
    }
    setShowWarning(true);
  }, []);

  const flushEvents = useCallback(() => {
    const batch = pendingEventsRef.current;
    pendingEventsRef.current = [];
    if (batch.length === 0) return;

    let state = stateRef.current;
    let anyJustViolated = false;
    for (const event of batch) {
      const result = reduceProctorEvent(state, event);
      state = result.state;
      if (result.justViolated) anyJustViolated = true;
    }
    applyResult(state, anyJustViolated);
  }, [applyResult]);

  const enqueue = useCallback((event: ProctorEvent) => {
    pendingEventsRef.current.push(event);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      flushEvents();
    }, PROCTOR_DEBOUNCE_MS);
  }, [flushEvents]);

  const beginTeardown = useCallback(() => {
    const result = reduceProctorEvent(stateRef.current, { type: "teardown", value: true });
    stateRef.current = result.state;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingEventsRef.current = [];
    exitExamFullscreen();
    if (typeof sessionStorage !== "undefined" && sessionKey) {
      sessionStorage.removeItem(UNCLEAN_LEAVE_KEY);
    }
  }, [sessionKey]);

  const acknowledgeWarning = useCallback(() => {
    void requestExamFullscreen().then((ok) => {
      if (!ok) {
        stateRef.current = reduceProctorEvent(stateRef.current, {
          type: "fullscreenNotRequired",
          value: true,
        }).state;
      }
      const signals = readDocumentSignals();
      let state = stateRef.current;
      state = reduceProctorEvent(state, { type: "visibility", value: signals.isVisible }).state;
      state = reduceProctorEvent(state, { type: "focus", value: signals.isFocused }).state;
      state = reduceProctorEvent(state, {
        type: "fullscreen",
        value: signals.isFullscreen || state.fullscreenNotRequired,
      }).state;
      stateRef.current = state;
      setShowWarning(false);
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const seedCount = initialCountRef.current;
    const signals = readDocumentSignals();
    stateRef.current = {
      ...createInitialProctorState(seedCount),
      isVisible: signals.isVisible,
      isFocused: signals.isFocused,
      isFullscreen: signals.isFullscreen,
      fullscreenNotRequired: !signals.isFullscreen,
    };
    setViolationCount(seedCount);
    forcedRef.current = seedCount >= FORCE_SUBMIT_AT;

    if (
      typeof sessionStorage !== "undefined" &&
      sessionKey &&
      sessionStorage.getItem(UNCLEAN_LEAVE_KEY) === sessionKey
    ) {
      sessionStorage.removeItem(UNCLEAN_LEAVE_KEY);
      const penalty = reduceProctorEvent(stateRef.current, { type: "reloadPenalty" });
      applyResult(penalty.state, penalty.justViolated);
    }

    const onVisibility = () => {
      enqueue({ type: "visibility", value: document.visibilityState !== "hidden" });
    };
    const onFocus = () => enqueue({ type: "focus", value: true });
    const onBlur = () => enqueue({ type: "focus", value: false });
    const onFullscreen = () => {
      enqueue({ type: "fullscreen", value: Boolean(document.fullscreenElement) });
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (stateRef.current.isTearingDown) return;
      if (typeof sessionStorage !== "undefined" && sessionKey) {
        sessionStorage.setItem(UNCLEAN_LEAVE_KEY, sessionKey);
      }
      event.preventDefault();
      event.returnValue = "";
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [enabled, sessionKey, applyResult, enqueue]);

  return {
    showWarning,
    remainingWarnings: Math.max(0, FORCE_SUBMIT_AT - violationCount),
    acknowledgeWarning,
    beginTeardown,
    requestExamFullscreen: async () => {
      const ok = await requestExamFullscreen();
      if (!ok) {
        stateRef.current = reduceProctorEvent(stateRef.current, {
          type: "fullscreenNotRequired",
          value: true,
        }).state;
      }
    },
  };
}
