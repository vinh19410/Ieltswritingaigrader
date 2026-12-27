import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { installClientDom } from "./client-dom.ts";
import { settle } from "./settle.ts";

installClientDom("https://app.example.test/");

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } = await import(
  "@tanstack/react-router"
);
const { I18nextProvider } = await import("react-i18next");
const { toast } = await import("sonner");
const { discardEssaysInAllTabs, useAppFlowStore } = await import("../src/app/app-flow-store.ts");
const { useOpenEditor } = await import("../src/app/open-draft.ts");
const { useFullTestSubmission } = await import("../src/app/use-full-test-submission.ts");
const { useGradingSubmission } = await import("../src/app/use-grading-submission.ts");
const { createTestI18n } = await import("./render-under-root.tsx");

const ESSAY_A = "Essay A, already submitted.";
const DRAFT_B = "Draft B, still being written.";
const TASK_1 = { id: "q1", task: "task1", type: "bar chart", title: "T1", prompt: "P1" } as never;
const TASK_2 = { id: "q2", task: "task2", type: "opinion", title: "T2", prompt: "P2" } as never;

const graded = (task: string, submissionId?: string) =>
  ({ overallBand: 6, submissionId, essay: { task, type: "opinion", question: "Q", content: ESSAY_A } });
const single = (overallBand = 6) => Response.json({ ...graded("task2", "sub-a"), overallBand });
const fullTest = () =>
  Response.json({ status: "completed", fullTestSessionId: "ft-1", task1Result: graded("task1"), task2Result: graded("task2") });
const partialTest = () =>
  Response.json({ status: "partial", task1Result: graded("task1"), task2Error: "Task 2 failed" });
const failed = () => Response.json({ message: "raw" }, { status: 500 });
const noQuota = () => Response.json({ code: "QUOTA_EXCEEDED", resetAt: "x" }, { status: 429 });

const store = () => useAppFlowStore.getState();

type Notice = { title: string; description?: string; action?: { label: string; onClick: () => void } };

let unmount = () => {};

/** Pages that use the real submission hooks; `draft` is what the page's editor holds. */
async function openApp(language: "en" | "vi" = "en") {
  let deliver: (response: Response) => void = () => {};
  let submit = () => {};
  const draft = { current: "" };
  const notices: Notice[] = [];
  const openedTabs: string[] = [];
  mock.method(globalThis, "fetch", () => new Promise<Response>((resolve) => { deliver = resolve; }));
  mock.method(console, "error", () => undefined);
  for (const kind of ["success", "error"] as const) {
    mock.method(toast, kind, (title: string, options?: object) => notices.push({ title, ...options }));
  }
  (window as { open: unknown }).open = (href: string) => void openedTabs.push(href);

  const root = createRootRoute();
  function EssayPage() {
    const { submit: send } = useGradingSubmission();
    useOpenEditor([draft.current]);
    submit = () => send({ task: "task2", type: "opinion", question: "P2", content: ESSAY_A });
    return null;
  }
  function RetryPage() {
    const { submit: send } = useGradingSubmission({ fullTestTask2Retry: true });
    submit = () => send({ task: "task2", type: "opinion", question: "P2", content: ESSAY_A });
    return null;
  }
  function FullTestPage() {
    useOpenEditor([draft.current]);
    const { submitFullTest } = useFullTestSubmission({
      task1Question: TASK_1,
      task2Question: TASK_2,
      readEssays: () => ({ task1: ESSAY_A, task2: ESSAY_A }),
      proctorRef: { current: null },
    });
    submit = () => void submitFullTest();
    return null;
  }
  const page = (path: string, component: () => null = () => null) =>
    createRoute({ getParentRoute: () => root, path, component });
  const slowPage = createRoute({
    getParentRoute: () => root,
    path: "/slow",
    loader: () => new Promise<void>(() => {}),
  });
  const router = createRouter({
    routeTree: root.addChildren([
      page("/questions"), page("/submit/a", EssayPage), page("/submit/b", EssayPage), page("/retry", RetryPage),
      page("/full-test", FullTestPage), page("/results"), page("/full-test/results"),
      page("/submissions"), page("/submissions/$submissionId"), slowPage,
    ]),
    history: createMemoryHistory({ initialEntries: ["/questions"] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } });
  const reactRoot = createRoot(document.createElement("div"));
  unmount = () => {
    reactRoot.unmount();
    queryClient.clear();
  };
  reactRoot.render(
    <I18nextProvider i18n={await createTestI18n(language)}>
      <QueryClientProvider client={queryClient}><RouterProvider router={router as never} /></QueryClientProvider>
    </I18nextProvider>,
  );
  await settle();

  const go = async (href: string) => {
    void router.navigate({ href });
    await settle();
  };
  return {
    notices,
    openedTabs,
    go,
    address: () => router.state.location.href,
    submitOn: async (href: string) => {
      await go(href);
      submit();
      await settle();
    },
    back: async () => {
      router.history.back();
      await settle();
    },
    write: async (href: string) => {
      draft.current = DRAFT_B;
      await go(href);
    },
    answer: async (response: Response) => {
      deliver(response);
      await settle();
    },
    /** Answers the submission made last, also after another one was made. */
    pendingAnswer: () => {
      const deliverThis = deliver;
      return async (response: Response) => {
        deliverThis(response);
        await settle();
      };
    },
    openResult: async (notice = 0) => {
      notices[notice].action?.onClick();
      await settle();
    },
  };
}

function openFullTest() {
  store().setFullTestQuestions(TASK_1, TASK_2);
  store().setFullTestLiveEssay("task1", ESSAY_A);
  store().setFullTestLiveEssay("task2", ESSAY_A);
}

describe("a grading answer for an essay the learner has left", () => {
  beforeEach(() => {
    store().resetFullTest();
    store().resetFlow();
  });
  afterEach(() => {
    unmount();
    mock.restoreAll();
  });

  it("leaves the next single essay alone and opens the result in a new tab", async () => {
    const app = await openApp();
    await app.submitOn("/submit/a");
    await app.back();
    await app.write("/submit/b");
    const before = store();
    await app.answer(single());

    assert.equal(app.address(), "/submit/b");
    assert.deepEqual(store(), before);
    assert.equal(app.notices.length, 1);
    assert.equal(app.notices[0].title, "Your earlier submission has been graded.");
    assert.equal(app.notices[0].action?.label, "See result");

    await app.openResult();
    assert.deepEqual(app.openedTabs, ["/submissions/sub-a"]);
    assert.equal(app.address(), "/submit/b");
  });

  it("leaves a Full Test alone, and opens the result in the same tab", async () => {
    const app = await openApp();
    await app.submitOn("/submit/a");
    await app.back();
    openFullTest();
    await app.write("/full-test");
    const before = store();
    await app.answer(single());

    assert.equal(app.address(), "/full-test");
    assert.deepEqual(store(), before);
    await app.openResult();
    assert.deepEqual(app.openedTabs, []);
    assert.equal(app.address(), "/submissions/sub-a");
  });

  it("saves the results of a Full Test at once, and leaves the single essay on screen alone", async () => {
    const app = await openApp();
    openFullTest();
    await app.submitOn("/full-test");
    await app.back();
    await app.write("/submit/b");
    const { selectedQuestion, gradingResult, revisionEssayContent } = store();
    await app.answer(fullTest());

    assert.equal(app.address(), "/submit/b");
    assert.equal(store().task1Result?.overallBand, 6);
    assert.equal(store().task2Result?.overallBand, 6);
    assert.equal(store().fullTestSessionId, "ft-1");
    assert.deepEqual(
      { selectedQuestion, gradingResult, revisionEssayContent },
      {
        selectedQuestion: store().selectedQuestion,
        gradingResult: store().gradingResult,
        revisionEssayContent: store().revisionEssayContent,
      },
    );
    await app.openResult();
    assert.deepEqual(app.openedTabs, ["/full-test/results"]);
  });

  it("keeps the first results of a Full Test that was submitted twice", async () => {
    const app = await openApp();
    openFullTest();
    await app.submitOn("/full-test");
    const answerFirst = app.pendingAnswer();
    await app.back();
    await app.submitOn("/full-test");
    const answerSecond = app.pendingAnswer();
    await app.back();
    await answerFirst(fullTest());
    const saved = store();
    await answerSecond(partialTest());

    assert.deepEqual(store(), saved);
    assert.equal(app.notices.length, 2);
    await app.openResult(1);
    assert.equal(app.address(), "/submissions");
    await app.openResult(0);
    assert.equal(app.address(), "/full-test/results");
  });

  it("opens the submissions when another Full Test was started after the results were saved", async () => {
    const app = await openApp();
    openFullTest();
    await app.submitOn("/full-test");
    await app.back();
    await app.answer(fullTest());
    store().resetFullTest();
    await app.openResult();
    assert.equal(app.address(), "/submissions");
  });

  it("opens the submissions instead when the Full Test was edited or replaced since", async () => {
    for (const change of [() => store().setFullTestLiveEssay("task1", DRAFT_B), () => store().resetFullTest()]) {
      const app = await openApp();
      openFullTest();
      await app.submitOn("/full-test");
      await app.back();
      change();
      const before = store();
      await app.answer(fullTest());
      await app.openResult();
      assert.equal(app.address(), "/submissions");
      assert.deepEqual(store(), before);
      unmount();
      mock.restoreAll();
    }
  });

  it("says when Task 2 of the Full Test could not be graded", async () => {
    const app = await openApp();
    openFullTest();
    await app.submitOn("/full-test");
    await app.back();
    await app.answer(partialTest());
    assert.equal(store().task1Result?.overallBand, 6);
    assert.equal(store().task2Error, "Task 2 failed");
    assert.equal(app.notices.length, 1);
    assert.equal(app.notices[0].description, "Task 2 could not be graded. Please resubmit it.");
    await app.openResult();
    assert.equal(app.address(), "/full-test/results");
  });

  it("puts a Task 2 retry into its Full Test only when asked", async () => {
    const app = await openApp();
    openFullTest();
    await app.submitOn("/retry");
    await app.back();
    const before = store();
    await app.answer(single());
    assert.deepEqual(store(), before);
    await app.openResult();
    assert.equal(app.address(), "/full-test/results");
    assert.equal(store().task2Result?.overallBand, 6);
  });

  it("keeps the newer result when Task 2 was retried twice", async () => {
    for (const isOldAnswerFirst of [true, false]) {
      const app = await openApp();
      openFullTest();
      await app.submitOn("/retry");
      const answerOld = app.pendingAnswer();
      await app.back();
      if (isOldAnswerFirst) await answerOld(single(5));
      await app.submitOn("/retry");
      // The learner waited for this one.
      await app.answer(single(8));
      assert.equal(app.address(), "/full-test/results");
      if (!isOldAnswerFirst) await answerOld(single(5));

      await app.openResult();
      assert.equal(app.address(), "/submissions/sub-a");
      assert.equal(store().task2Result?.overallBand, 8);
      unmount();
      mock.restoreAll();
      store().resetFullTest();
    }
  });

  it("counts as left as soon as another page starts to load", async () => {
    const app = await openApp();
    await app.submitOn("/submit/a");
    await app.go("/slow");
    await app.answer(single());
    assert.equal(app.address(), "/slow");
    assert.equal(app.notices.length, 1);
  });

  for (const [from, open] of [["/submit/a", () => {}], ["/full-test", openFullTest]] as const) {
    for (const [name, response, reason] of [
      ["failed", failed, /\S/],
      ["was refused for quota", noQuota, /^You've used all your gradings for today$/],
    ] as const) {
      it(`only announces that grading ${name} (${from})`, async () => {
        const app = await openApp();
        open();
        await app.submitOn(from);
        await app.back();
        await app.write("/submit/b");
        const before = store();
        await app.answer(response());
        assert.equal(app.address(), "/submit/b");
        assert.deepEqual(store(), before);
        assert.equal(app.notices.length, 1);
        assert.equal(app.notices[0].title, "About your earlier submission");
        assert.match(app.notices[0].description ?? "", reason);
      });
    }

    it(`says nothing after signing out (${from})`, async () => {
      for (const response of [from === "/full-test" ? fullTest : single, failed, noQuota]) {
        const app = await openApp();
        open();
        await app.submitOn(from);
        await app.back();
        discardEssaysInAllTabs();
        const before = store();
        await app.answer(response());
        assert.deepEqual(app.notices, []);
        assert.deepEqual(store(), before);
        assert.equal(app.address(), "/questions");
        unmount();
        mock.restoreAll();
      }
    });
  }

  it("does not open the result once the user has signed out", async () => {
    const app = await openApp();
    await app.submitOn("/submit/a");
    await app.back();
    await app.answer(single());
    assert.equal(app.notices.length, 1);
    discardEssaysInAllTabs();
    await app.openResult();
    assert.equal(app.address(), "/questions");
    assert.deepEqual(app.openedTabs, []);
  });

  it("speaks Vietnamese", async () => {
    const app = await openApp("vi");
    await app.submitOn("/submit/a");
    await app.back();
    await app.answer(single());
    assert.equal(app.notices[0].title, "Đã có kết quả của bài bạn nộp trước đó.");
    assert.equal(app.notices[0].action?.label, "Xem kết quả");
  });

  it("still opens the results for a learner who waited", async () => {
    const app = await openApp();
    await app.submitOn("/submit/a");
    await app.answer(single());
    assert.equal(app.address(), "/results");
    assert.equal(store().gradingResult?.overallBand, 6);

    openFullTest();
    await app.submitOn("/full-test");
    await app.answer(fullTest());
    assert.equal(app.address(), "/full-test/results");
    assert.deepEqual(app.notices, []);
    await app.back();
    assert.equal(app.address(), "/results");
  });
});

describe("the daily total after a refused submission", () => {
  beforeEach(() => {
    store().resetFullTest();
    store().resetFlow();
  });
  afterEach(() => {
    unmount();
    mock.restoreAll();
  });

  const refused = () =>
    Response.json(
      { code: "QUOTA_EXCEEDED", resetAt: "x" },
      { status: 429, headers: { "X-RateLimit-Limit": "50", "X-RateLimit-Remaining": "0" } },
    );

  it("is the API's total for a single essay", async () => {
    const app = await openApp();
    await app.submitOn("/submit/a");
    await app.answer(refused());
    assert.deepEqual(store().quotaInfo, { remaining: 0, resetAt: "x", total: 50 });
  });

  it("is the API's total for a full test", async () => {
    openFullTest();
    const app = await openApp();
    await app.submitOn("/full-test");
    await app.answer(refused());
    assert.deepEqual(store().quotaInfo, { remaining: 0, resetAt: "x", total: 50 });
  });
});
