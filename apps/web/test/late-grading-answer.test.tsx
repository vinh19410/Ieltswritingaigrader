import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { discardEssaysInAllTabs, useAppFlowStore } from "../src/app/app-flow-store.ts";
import type { WritingQuestion } from "../src/app/components/writing-questions.ts";
import { useFullTestSubmission } from "../src/app/use-full-test-submission.ts";
import { useGradingSubmission } from "../src/app/use-grading-submission.ts";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const OLD_ESSAY = "Essay of the test that was left.";
const TASK_1 = { id: "q1", task: "task1", type: "bar chart", title: "T1", prompt: "P1" } as WritingQuestion;
const TASK_2 = { id: "q2", task: "task2", type: "opinion", title: "T2", prompt: "P2" } as WritingQuestion;

const gradedEssay = (task: "task1" | "task2") => ({
  overallBand: 6,
  essay: { task, type: "opinion", question: "Q", content: OLD_ESSAY },
});
const ANSWERS = {
  completed: () =>
    Response.json({ status: "completed", task1Result: gradedEssay("task1"), task2Result: gradedEssay("task2") }),
  partial: () =>
    Response.json({ status: "partial", task1Result: gradedEssay("task1"), task2Error: "Task 2 failed" }),
  "failed request": () => Response.json({ message: "raw" }, { status: 500 }),
  "no quota left": () => Response.json({ code: "QUOTA_EXCEEDED", resetAt: "x" }, { status: 429 }),
};

const store = () => useAppFlowStore.getState();
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

let clock = 1_766_550_000_000;
function openFullTest() {
  clock += 60_000;
  mock.method(Date, "now", () => clock);
  store().setFullTestQuestions(TASK_1, TASK_2);
}

/** Submits, lets `meanwhile` happen while the answer is on its way, then delivers the answer. */
type Submission = "full test" | "Task 2 retry" | "single essay" | "essay file";
async function submitThen(kind: Submission, answer: () => Response, meanwhile: () => void) {
  let deliver: (response: Response) => void = () => {};
  mock.method(globalThis, "fetch", (input: RequestInfo | URL) =>
    // Without presigned uploads the file travels with the grading request itself.
    String(input).endsWith("/uploads/presign")
      ? Promise.resolve(new Response(null, { status: 404 }))
      : new Promise<Response>((resolve) => { deliver = resolve; }));
  mock.method(console, "error", () => undefined);
  const toasts = [mock.method(toast, "error", () => "toast-id"), mock.method(toast, "success", () => "toast-id")];
  const visited: unknown[] = [];
  let submit: () => void = () => {};

  await renderUnderRoot(() => {
    const router = useRouter();
    router.navigate = async (options: { to?: unknown }) => void visited.push(options.to);
    const fullTest = useFullTestSubmission({
      task1Question: TASK_1,
      task2Question: TASK_2,
      readEssays: () => ({ task1: OLD_ESSAY, task2: OLD_ESSAY }),
      proctorRef: { current: null },
    });
    const retry = useGradingSubmission({ fullTestTask2Retry: true });
    const single = useGradingSubmission();
    const essay = { task: "task2", type: "opinion", question: "P2" } as const;
    submit = {
      "full test": () => void fullTest.submitFullTest(),
      "Task 2 retry": () => retry.submit({ ...essay, content: OLD_ESSAY }),
      "single essay": () => single.submit({ ...essay, content: OLD_ESSAY }),
      "essay file": () => single.submitFile(essay, new File([OLD_ESSAY], "essay.pdf")),
    }[kind];
    return null;
  }, await createTestI18n("en"));

  submit();
  await settle();
  meanwhile();
  const before = store();
  deliver(answer());
  await settle();
  return { visited, before, toastCount: toasts.reduce((count, { mock: { calls } }) => count + calls.length, 0) };
}

const leaveTest = {
  "was discarded": () => store().resetFullTest(),
  "was replaced by a new one with the same questions": () => {
    store().resetFullTest();
    openFullTest();
    store().setFullTestLiveEssay("task2", "Essay of the new test.");
  },
};

describe("a grading answer that arrives late", () => {
  beforeEach(() => openFullTest());
  afterEach(() => {
    mock.restoreAll();
    store().resetFullTest();
    store().resetFlow();
  });

  for (const [left, leave] of Object.entries(leaveTest)) {
    for (const [name, answer] of Object.entries(ANSWERS)) {
      it(`is only announced when the Full Test ${left} (${name})`, async () => {
        const { visited, before, toastCount } = await submitThen("full test", answer, leave);
        assert.deepEqual(store(), before);
        assert.deepEqual(visited, []);
        assert.equal(toastCount, 1);
      });
    }

    for (const [name, answer] of [
      ["graded", () => Response.json(gradedEssay("task2"))],
      ["failed request", ANSWERS["failed request"]],
      ["no quota left", ANSWERS["no quota left"]],
    ] as const) {
      it(`is only announced for a Task 2 retry when the Full Test ${left} (${name})`, async () => {
        const { visited, before, toastCount } = await submitThen("Task 2 retry", answer, leave);
        assert.deepEqual(store(), before);
        assert.deepEqual(visited, []);
        assert.equal(toastCount, 1);
      });
    }
  }

  for (const kind of ["single essay", "essay file", "Task 2 retry"] as const) {
    for (const [name, answer] of [
      ["graded", () => Response.json(gradedEssay("task2"))],
      ["failed request", ANSWERS["failed request"]],
      ["no quota left", ANSWERS["no quota left"]],
    ] as const) {
      it(`is ignored after signing out (${kind}, ${name})`, async () => {
        // The retry must not depend on a Full Test being open.
        store().resetFullTest();
        const { visited, before, toastCount } = await submitThen(kind, answer, discardEssaysInAllTabs);
        assert.deepEqual(store(), before);
        assert.deepEqual(visited, []);
        assert.equal(toastCount, 0);
      });
    }
  }

  it("still opens the results of a single essay", async () => {
    const { visited } = await submitThen("essay file", () => Response.json(gradedEssay("task2")), () => {});
    assert.deepEqual(visited, ["/results"]);
    assert.equal(store().revisionEssayContent, OLD_ESSAY);
  });

  it("still opens the results of the test that is open", async () => {
    const fullTest = await submitThen("full test", ANSWERS.completed, () => {});
    assert.deepEqual(fullTest.visited, ["/full-test/results"]);
    assert.equal(store().task2EssayContent, OLD_ESSAY);
    mock.restoreAll();

    const retry = await submitThen("Task 2 retry", () => Response.json(gradedEssay("task2")), () => {});
    assert.deepEqual(retry.visited, ["/full-test/results"]);
  });
});
