export type ProctorSignalState = {
  isVisible: boolean;
  isFocused: boolean;
  isFullscreen: boolean;
  fullscreenNotRequired: boolean;
  isTearingDown: boolean;
  violationCount: number;
};

export type ProctorEvent =
  | { type: "visibility"; value: boolean }
  | { type: "focus"; value: boolean }
  | { type: "fullscreen"; value: boolean }
  | { type: "fullscreenNotRequired"; value: boolean }
  | { type: "teardown"; value: boolean }
  | { type: "setViolationCount"; value: number }
  | { type: "reloadPenalty" };

export type ProctorDocumentSignals = Pick<
  ProctorSignalState,
  "isVisible" | "isFocused" | "isFullscreen"
>;

export type ProctorReduceResult = {
  state: ProctorSignalState;
  isCompliant: boolean;
  justViolated: boolean;
};

export function createInitialProctorState(
  initialViolationCount = 0,
): ProctorSignalState {
  return {
    isVisible: true,
    isFocused: true,
    isFullscreen: false,
    fullscreenNotRequired: false,
    isTearingDown: false,
    violationCount: Math.max(0, Math.floor(initialViolationCount) || 0),
  };
}

export function isProctorCompliant(state: ProctorSignalState): boolean {
  if (state.isTearingDown) return true;
  return (
    state.isVisible &&
    state.isFocused &&
    (state.isFullscreen || state.fullscreenNotRequired)
  );
}

export function restoreProctorAfterTeardown(
  state: ProctorSignalState,
  signals: ProctorDocumentSignals,
): { state: ProctorSignalState; shouldShowWarning: boolean } {
  const next: ProctorSignalState = {
    ...state,
    isVisible: signals.isVisible,
    isFocused: signals.isFocused,
    isFullscreen: signals.isFullscreen,
    isTearingDown: false,
  };

  return {
    state: next,
    shouldShowWarning: !next.fullscreenNotRequired && !signals.isFullscreen,
  };
}

export function reduceProctorEvent(
  state: ProctorSignalState,
  event: ProctorEvent,
): ProctorReduceResult {
  const previousCompliant = isProctorCompliant(state);
  let next: ProctorSignalState = state;

  switch (event.type) {
    case "visibility":
      next = { ...state, isVisible: event.value };
      break;
    case "focus":
      next = { ...state, isFocused: event.value };
      break;
    case "fullscreen":
      next = { ...state, isFullscreen: event.value };
      break;
    case "fullscreenNotRequired":
      next = { ...state, fullscreenNotRequired: event.value };
      break;
    case "teardown":
      next = { ...state, isTearingDown: event.value };
      break;
    case "setViolationCount":
      next = {
        ...state,
        violationCount: Math.max(0, Math.floor(event.value) || 0),
      };
      return {
        state: next,
        isCompliant: isProctorCompliant(next),
        justViolated: false,
      };
    case "reloadPenalty":
      next = {
        ...state,
        violationCount: state.violationCount + 1,
      };
      return {
        state: next,
        isCompliant: isProctorCompliant(next),
        justViolated: true,
      };
    default: {
      const _exhaustive: never = event;
      void _exhaustive;
      return {
        state,
        isCompliant: previousCompliant,
        justViolated: false,
      };
    }
  }

  const isCompliant = isProctorCompliant(next);
  // Falling edge only; ignore while already non-compliant or while tearing down
  // (teardown makes isCompliant true so exit-fullscreen during teardown is ignored).
  const justViolated = previousCompliant && !isCompliant && !next.isTearingDown;
  if (justViolated) {
    next = { ...next, violationCount: next.violationCount + 1 };
  }

  return { state: next, isCompliant, justViolated };
}
