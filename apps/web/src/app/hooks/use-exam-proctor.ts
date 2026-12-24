import { useCallback, useEffect, useRef, useState } from "react";
import {
  createInitialProctorState,
  reduceProctorEvent,
  restoreProctorAfterTeardown,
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

const MAX_AUTO_FORCE_ATTEMPTS = 2;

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
  /** False once every automatic attempt has failed: from then on only the learner can submit. */
  canAutoSubmit: boolean;
  acknowledgeWarning: () => void;
  beginTeardown: () => void;
  cancelTeardown: () => void;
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
  const [canAutoSubmit, setCanAutoSubmit] = useState(true);
  const stateRef = useRef<ProctorSignalState>(createInitialProctorState(initialViolationCount));
  const pendingEventsRef = useRef<ProctorEvent[]>([]);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const forceInFlightRef = useRef(false);
  const autoForceAttemptsRef = useRef(0);
  const onViolationCountChangeRef = useRef(onViolationCountChange);
  const onForceSubmitRef = useRef(onForceSubmit);
  const initialCountRef = useRef(initialViolationCount);

  onViolationCountChangeRef.current = onViolationCountChange;
  onForceSubmitRef.current = onForceSubmit;
  initialCountRef.current = initialViolationCount;

  const tryForceSubmit = useCallback(() => {
    if (forceInFlightRef.current) return;
    if (autoForceAttemptsRef.current >= MAX_AUTO_FORCE_ATTEMPTS) return;
    forceInFlightRef.current = true;
    autoForceAttemptsRef.current += 1;
    setCanAutoSubmit(autoForceAttemptsRef.current < MAX_AUTO_FORCE_ATTEMPTS);
    setShowWarning(false);
    onForceSubmitRef.current();
  }, []);

  const applyResult = useCallback((next: ProctorSignalState, justViolated: boolean) => {
    const previousCount = stateRef.current.violationCount;
    stateRef.current = next;
    if (next.violationCount !== previousCount) {
      setViolationCount(next.violationCount);
      onViolationCountChangeRef.current(next.violationCount);
    }

    if (next.violationCount >= FORCE_SUBMIT_AT) {
      tryForceSubmit();
      return;
    }

    if (justViolated) {
      setShowWarning(true);
    }
  }, [tryForceSubmit]);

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

  /** Re-enable leave tracking after a failed submit (caps auto-force retries). */
  const cancelTeardown = useCallback(() => {
    forceInFlightRef.current = false;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingEventsRef.current = [];
    const signals = readDocumentSignals();
    const restored = restoreProctorAfterTeardown(stateRef.current, signals);
    stateRef.current = restored.state;
    if (restored.shouldShowWarning) setShowWarning(true);
  }, []);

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
    forceInFlightRef.current = false;

    if (
      typeof sessionStorage !== "undefined" &&
      sessionKey &&
      sessionStorage.getItem(UNCLEAN_LEAVE_KEY) === sessionKey
    ) {
      sessionStorage.removeItem(UNCLEAN_LEAVE_KEY);
      const penalty = reduceProctorEvent(stateRef.current, { type: "reloadPenalty" });
      applyResult(penalty.state, penalty.justViolated);
    } else if (seedCount >= FORCE_SUBMIT_AT) {
      applyResult(stateRef.current, true);
    }

    const markUncleanLeave = () => {
      if (stateRef.current.isTearingDown) return;
      if (typeof sessionStorage !== "undefined" && sessionKey) {
        sessionStorage.setItem(UNCLEAN_LEAVE_KEY, sessionKey);
      }
    };

    const onVisibility = () => {
      enqueue({ type: "visibility", value: document.visibilityState !== "hidden" });
    };
    const onFocus = () => enqueue({ type: "focus", value: true });
    const onBlur = () => enqueue({ type: "focus", value: false });
    const onFullscreen = () => {
      enqueue({ type: "fullscreen", value: Boolean(document.fullscreenElement) });
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      markUncleanLeave();
      event.preventDefault();
      event.returnValue = "";
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("pagehide", markUncleanLeave);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("pagehide", markUncleanLeave);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [enabled, sessionKey, applyResult, enqueue]);

  return {
    showWarning,
    remainingWarnings: Math.max(0, FORCE_SUBMIT_AT - violationCount),
    canAutoSubmit,
    acknowledgeWarning,
    beginTeardown,
    cancelTeardown,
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
