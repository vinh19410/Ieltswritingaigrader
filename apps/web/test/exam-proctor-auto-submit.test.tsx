import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { installClientDom, textOf } from "./client-dom.ts";
import { settle } from "./settle.ts";

installClientDom("https://app.example.test/full-test");

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { I18nextProvider } = await import("react-i18next");
const { FullTestProctorWarningDialog } = await import("../src/app/components/full-test-proctor-warning-dialog.tsx");
const { FORCE_SUBMIT_AT, PROCTOR_DEBOUNCE_MS } = await import("../src/app/hooks/exam-proctor-dom.ts");
const { useExamProctor } = await import("../src/app/hooks/use-exam-proctor.ts");
const { createTestI18n } = await import("./render-under-root.tsx");

const setFullscreen = (isFullscreen: boolean) =>
  Object.assign(document, { fullscreenElement: isFullscreen ? document.documentElement : null });

let unmount = () => {};

/** An exam whose every submission fails, `leaves` times after the learner had left it. */
async function openExam({ leaves, lng = "en" }: { leaves: number; lng?: "vi" | "en" }) {
  const submit = mock.fn();
  let proctor!: ReturnType<typeof useExamProctor>;
  function Exam() {
    proctor = useExamProctor({
      enabled: true,
      sessionKey: null,
      initialViolationCount: leaves,
      onViolationCountChange: () => {},
      onForceSubmit: submit,
    });
    return (
      <FullTestProctorWarningDialog
        open={proctor.showWarning}
        remainingWarnings={proctor.remainingWarnings}
        canAutoSubmit={proctor.canAutoSubmit}
        onReturnToExam={proctor.acknowledgeWarning}
      />
    );
  }
  setFullscreen(true);
  const reactRoot = createRoot(document.createElement("div"));
  unmount = () => reactRoot.unmount();
  reactRoot.render(<I18nextProvider i18n={await createTestI18n(lng)}><Exam /></I18nextProvider>);
  await settle();
  return {
    submissions: () => submit.mock.callCount(),
    warning: () => textOf(document.body),
    /** What the exam page does around a submission that fails. */
    failSubmission: async () => {
      proctor.beginTeardown();
      setFullscreen(false);
      proctor.cancelTeardown();
      await settle();
    },
    leave: async () => {
      window.dispatchEvent(new Event("blur"));
      await new Promise((resolve) => setTimeout(resolve, PROCTOR_DEBOUNCE_MS + 50));
      await settle();
    },
  };
}

describe("the warning after an exam could not be submitted by itself", () => {
  beforeEach(() => mock.method(console, "error", () => {}));
  afterEach(() => {
    unmount();
    mock.restoreAll();
  });

  for (const [lng, automatic, byHand] of [
    ["en", /will be submitted automatically/, /submit them yourself/],
    ["vi", /sẽ được nộp tự động/, /tự bấm nộp bài/],
  ] as const) {
    it(`announces another try while there is one, then asks the learner to submit (${lng})`, async () => {
      const exam = await openExam({ leaves: FORCE_SUBMIT_AT, lng });
      assert.equal(exam.submissions(), 1);
      await exam.failSubmission();
      assert.match(exam.warning(), automatic);
      assert.doesNotMatch(exam.warning(), byHand);

      await exam.leave();
      assert.equal(exam.submissions(), 2);
      await exam.failSubmission();
      assert.match(exam.warning(), byHand);
      assert.doesNotMatch(exam.warning(), automatic);

      await exam.leave();
      assert.equal(exam.submissions(), 2);
    });
  }
});
