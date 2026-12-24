import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it, mock } from "node:test";
import { toast } from "sonner";
import { ESSAY_CONTENT_MAX_LENGTH } from "@writebuddy/contracts";
import enSubmission from "../src/i18n/locales/en/submission.json" with { type: "json" };
import viSubmission from "../src/i18n/locales/vi/submission.json" with { type: "json" };
import type { WritingQuestion } from "../src/app/components/writing-questions.ts";
import { getGradingErrorMessageKey } from "../src/app/grading-error-message.ts";
import { GradingRequestError, GradingStatusUnknownError } from "../src/app/grading-job-poller.ts";
import { isDraftStillOpen, registerOpenEditor } from "../src/app/open-draft.ts";
import { useFullTestSubmission } from "../src/app/use-full-test-submission.ts";
import { useGradingSubmission } from "../src/app/use-grading-submission.ts";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const copyByLanguage = { vi: viSubmission.toast, en: enSubmission.toast };
const languages = ["vi", "en"] as const;
const question = (task: "task1" | "task2"): WritingQuestion => ({
  id: `q-${task}`,
  task,
  type: task === "task1" ? "bar chart" : "opinion",
  title: "Title",
  prompt: "Prompt",
}) as WritingQuestion;

const failedJob = (method: string) =>
  method === "POST"
    ? Response.json({ jobId: "j1", status: "failed" }, { status: 202 })
    : Response.json({ jobId: "j1", status: "failed", errorCode: "GRADING_WORKFLOW_FAILED" });
const rejected = (status: number) => () => Response.json({ message: "raw server text" }, { status });

let closeEditor: (() => void) | undefined;
afterEach(() => {
  closeEditor?.();
  closeEditor = undefined;
  mock.restoreAll();
});

function watchToast(): Promise<string> {
  mock.method(console, "error", () => undefined);
  return new Promise((resolve) => {
    mock.method(toast, "error", (message: unknown) => {
      resolve(String(message));
      return "toast-id";
    });
  });
}

function mockApi(respond: (method: string) => Response) {
  return mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => respond(init?.method ?? "GET"));
}

async function submitEssay(lng: "vi" | "en", respond: (method: string) => Response): Promise<string> {
  mockApi(respond);
  const shown = watchToast();
  let submission: ReturnType<typeof useGradingSubmission> | undefined;
  await renderUnderRoot(() => {
    submission = useGradingSubmission();
    return null;
  }, await createTestI18n(lng));
  submission?.submit({ task: "task2", type: "opinion", question: "Q", content: "My essay" });
  return shown;
}

async function submitFullTest(
  lng: "vi" | "en",
  respond: (method: string) => Response,
  essays = { task1: " First ", task2: "Second" },
) {
  const api = mockApi(respond);
  const shown = watchToast();
  const proctor = { beginTeardown: mock.fn(), cancelTeardown: mock.fn() };
  let submission: ReturnType<typeof useFullTestSubmission> | undefined;
  await renderUnderRoot(() => {
    submission = useFullTestSubmission({
      task1Question: question("task1"),
      task2Question: question("task2"),
      readEssays: () => essays,
      proctorRef: { current: proctor },
    });
    return null;
  }, await createTestI18n(lng));
  await submission?.submitFullTest();
  return { message: await shown, api, proctor };
}

describe("'your writing is still here'", () => {
  it("is said only while the submitted text is in an open editor", async () => {
    for (const lng of languages) {
      const copy = copyByLanguage[lng];
      assert.equal(await submitEssay(lng, failedJob), copy.gradingFailed);
      mock.restoreAll();

      closeEditor = registerOpenEditor(() => ["My essay"]);
      assert.equal(await submitEssay(lng, failedJob), copy.gradingFailedDraftKept);
      mock.restoreAll();
      assert.equal(await submitEssay(lng, () => { throw new TypeError("offline"); }), copy.gradingStatusUnknownDraftKept);
      mock.restoreAll();

      closeEditor();
      assert.equal(await submitEssay(lng, () => { throw new TypeError("offline"); }), copy.gradingStatusUnknown);
      mock.restoreAll();
    }
  });

  it("needs every submitted essay, in one editor, and never holds for blank or uploaded work", () => {
    let contents = ["one", "two"];
    closeEditor = registerOpenEditor(() => contents);
    assert.equal(isDraftStillOpen(["one", "two"]), true);
    assert.equal(isDraftStillOpen(["one", ""]), true);
    assert.equal(isDraftStillOpen([]), false);
    assert.equal(isDraftStillOpen(["", "  "]), false);
    contents = ["one", ""];
    assert.equal(isDraftStillOpen(["one", "two"]), false);
    closeEditor();
    assert.equal(isDraftStillOpen(["one"]), false);
  });

  it("is not said when a 401 is about to send the learner to sign in", () => {
    const unauthorized = new GradingRequestError("x", 401);
    assert.equal(getGradingErrorMessageKey(unauthorized, true), "submission:toast.gradingFailed");
    assert.equal(
      getGradingErrorMessageKey(new GradingStatusUnknownError("x", { cause: unauthorized }), true),
      "submission:toast.gradingStatusUnknown",
    );
  });

  // Effects do not run in a static render, so the registration itself is checked in the source.
  it("is backed by every editor", () => {
    const read = (path: string) => readFileSync(join(import.meta.dirname, "../src/app/components", path), "utf8");
    assert.match(read("EssaySubmission.tsx"), /useOpenEditor\(\[essayContent\]\)/);
    assert.match(read("custom-question-setup.tsx"), /useOpenEditor\(uploadedFile \? \[\] : \[content\], hasQuestionOrFile\)/);
    assert.match(read("full-test-session.tsx"), /useOpenEditor\(\[sentTask1, sentTask2\]\)/);
  });
});

describe("refused submissions", () => {
  it("get their own message, without advice to simply try again later", async () => {
    for (const status of [400, 413, 422]) {
      for (const lng of languages) {
        const message = await submitEssay(lng, rejected(status));
        assert.equal(message, copyByLanguage[lng].gradingRejected);
        assert.doesNotMatch(message, /ít phút|few minutes|raw server text/);
        mock.restoreAll();
      }
    }
  });

  it("do not include temporary server errors", async () => {
    assert.equal(await submitEssay("vi", rejected(500)), viSubmission.toast.gradingFailed);
  });
});

describe("cancelled submissions", () => {
  it("show nothing", async () => {
    assert.equal(getGradingErrorMessageKey(new DOMException("Aborted", "AbortError"), true), null);

    mock.method(globalThis, "fetch", async () => { throw new DOMException("Aborted", "AbortError"); });
    const toastError = mock.method(toast, "error", () => "toast-id");
    let submission: ReturnType<typeof useGradingSubmission> | undefined;
    await renderUnderRoot(() => {
      submission = useGradingSubmission();
      return null;
    }, await createTestI18n("vi"));
    submission?.submit({ task: "task2", type: "opinion", question: "Q", content: "My essay" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(toastError.mock.callCount(), 0);
  });
});

describe("full test submission", () => {
  it("shows friendly copy instead of the raw error, and re-arms the proctor", async () => {
    for (const lng of languages) {
      const { message, proctor } = await submitFullTest(lng, failedJob);
      assert.equal(message, copyByLanguage[lng].gradingFailed);
      assert.equal(proctor.beginTeardown.mock.callCount(), 1);
      assert.equal(proctor.cancelTeardown.mock.callCount(), 1);
      mock.restoreAll();
    }
  });

  it("says the writing is still here when both essays are on screen as sent", async () => {
    closeEditor = registerOpenEditor(() => ["First", "Second"]);
    const { message } = await submitFullTest("vi", failedJob);
    assert.equal(message, viSubmission.toast.gradingFailedDraftKept);
  });

  it("keeps an over-long essay in the session instead of sending it when time runs out", async () => {
    for (const task of ["task1", "task2"] as const) {
      const essays = { task1: "ok", task2: "ok", [task]: "a".repeat(ESSAY_CONTENT_MAX_LENGTH + 1) };
      const { message, api, proctor } = await submitFullTest("vi", failedJob, essays);
      assert.match(message, /vượt giới hạn 5\.000 ký tự/);
      assert.equal(api.mock.callCount(), 0);
      assert.equal(proctor.beginTeardown.mock.callCount(), 0);
      assert.equal(proctor.cancelTeardown.mock.callCount(), 1);
      mock.restoreAll();
    }
  });

  it("sends an essay that fits once surrounding spaces are removed", async () => {
    const essays = { task1: `  ${"a".repeat(ESSAY_CONTENT_MAX_LENGTH)}\n`, task2: "ok" };
    const { api } = await submitFullTest("vi", failedJob, essays);
    assert.ok(api.mock.callCount() > 0);
  });
});
