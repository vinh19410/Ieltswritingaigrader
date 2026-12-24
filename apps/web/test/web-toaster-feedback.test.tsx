import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it, mock } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { toast } from "sonner";
import enSubmission from "../src/i18n/locales/en/submission.json" with { type: "json" };
import viSubmission from "../src/i18n/locales/vi/submission.json" with { type: "json" };
import { EssaySubmitAction } from "../src/app/components/essay-submission/essay-submit-action.tsx";
import { getGradingErrorMessageKey } from "../src/app/grading-error-message.ts";
import {
  GradingJobFailedError,
  GradingStatusUnknownError,
  submitAndPollJob,
} from "../src/app/grading-job-poller.ts";
import { UploadFileRejectedError } from "../src/app/r2-presigned-upload.ts";
import { useGradingSubmission } from "../src/app/use-grading-submission.ts";
import { readRootTheme } from "../src/app/components/ui/sonner.tsx";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

(globalThis as { React?: typeof React }).React = React;

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listSourceFiles(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

describe("app root Toaster", () => {
  it("renders the toast region exactly once around every page", async () => {
    const html = await renderUnderRoot(() => <p>page body</p>, await createTestI18n("vi"));
    assert.match(html, /page body/);
    // Sonner's always-mounted live region; it exists only when <Toaster> is rendered.
    assert.equal(html.match(/<section aria-label="Notifications[^>]*aria-live="polite"/g)?.length, 1);
  });

  it("is mounted nowhere else, so a toast can never show twice", () => {
    const srcDir = join(import.meta.dirname, "../src");
    const owners = listSourceFiles(srcDir)
      .filter((path) => /<Toaster\b/.test(readFileSync(path, "utf8")))
      .map((path) => path.slice(srcDir.length + 1));
    assert.deepEqual(owners, ["routes/__root.tsx"]);
  });

  it("follows the app's own light or dark class", () => {
    const rootWith = (...classes: string[]) =>
      ({ classList: { contains: (name: string) => classes.includes(name) } }) as unknown as Element;
    assert.equal(readRootTheme(rootWith("dark")), "dark");
    assert.equal(readRootTheme(rootWith()), "light");
    assert.equal(readRootTheme(rootWith("light")), "light");
  });
});

describe("grading failure message", () => {
  afterEach(() => mock.restoreAll());

  async function submitAndReadToast(
    lng: "vi" | "en",
    respond: (method: string) => Response,
  ): Promise<string> {
    mock.method(console, "error", () => undefined);
    mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => respond(init?.method ?? "GET"));
    const shown = new Promise<string>((resolve) => {
      mock.method(toast, "error", (message: unknown) => {
        resolve(String(message));
        return "toast-id";
      });
    });

    let submit: ReturnType<typeof useGradingSubmission>["submit"] | undefined;
    await renderUnderRoot(() => {
      submit = useGradingSubmission().submit;
      return null;
    }, await createTestI18n(lng));
    assert.ok(submit);
    submit({ task: "task2", type: "opinion", question: "Q", content: "Essay" });
    return shown;
  }

  // `status: "failed"` on accept makes the poller skip its first real delay.
  const failedJob = (method: string) =>
    method === "POST"
      ? Response.json({ jobId: "j1", status: "failed" }, { status: 202 })
      : Response.json({ jobId: "j1", status: "failed", errorCode: "GRADING_WORKFLOW_FAILED" });

  for (const [lng, copy] of [["vi", viSubmission], ["en", enSubmission]] as const) {
    it(`shows friendly ${lng} copy instead of the raw job error code`, async () => {
      const message = await submitAndReadToast(lng, failedJob);
      assert.equal(message, copy.toast.gradingFailed);
      assert.doesNotMatch(message, /GRADING_WORKFLOW_FAILED/);
    });
  }

  it("keeps the quota message for QuotaExceededError", async () => {
    const message = await submitAndReadToast("vi", () =>
      Response.json({ code: "QUOTA_EXCEEDED", resetAt: "2026-12-24T00:00:00.000Z" }, { status: 429 }),
    );
    assert.equal(message, "Đã hết lượt chấm hôm nay");
  });

  it("maps every failure to a key that exists in both languages", async () => {
    const cases: Array<[unknown, string]> = [
      [new GradingJobFailedError("x", "GRADING_WORKFLOW_FAILED"), "submission:toast.gradingFailed"],
      [new GradingJobFailedError("x", null), "submission:toast.gradingFailed"],
      [new GradingJobFailedError("x", "EXTRACTION_EMPTY"), "submission:toast.fileUnreadable"],
      [new GradingJobFailedError("x", "PAYLOAD_TOO_LARGE"), "common:customQuestion.essayUploadTooBig"],
      [new GradingStatusUnknownError("x"), "submission:toast.gradingStatusUnknown"],
      [new UploadFileRejectedError("unsupported", "x"), "common:customQuestion.essayUploadUnsupported"],
      [new UploadFileRejectedError("empty", "x"), "submission:toast.fileUnreadable"],
      [new UploadFileRejectedError("too-large", "x"), "common:customQuestion.essayUploadTooBig"],
      [new TypeError("Failed to fetch"), "submission:toast.gradingFailed"],
      ["not an error", "submission:toast.gradingFailed"],
    ];
    const languages = [await createTestI18n("vi"), await createTestI18n("en")];
    for (const [error, key] of cases) {
      assert.equal(getGradingErrorMessageKey(error, false), key);
      for (const instance of languages) assert.ok(instance.exists(key), `${instance.language} ${key}`);
    }
  });

  it("reports a lost job as unknown, not failed, because it may still finish", async () => {
    const accept = () => Response.json({ jobId: "j1", status: "queued" }, { status: 202 });
    const run = (poll: () => Response, timeoutMs?: number) =>
      submitAndPollJob({
        apiBaseUrl: "https://api.test",
        submitPath: "/grading",
        getAuthHeaders: async () => ({}),
        sleep: async () => undefined,
        fetchImpl: async (_url, init) => (init?.method === "POST" ? accept() : poll()),
        timeoutMs,
      });

    await assert.rejects(run(() => new Response("", { status: 502 })), GradingStatusUnknownError);
    await assert.rejects(run(() => { throw new TypeError("offline"); }), GradingStatusUnknownError);
    await assert.rejects(run(accept, 0), GradingStatusUnknownError);
  });
});

describe("submit button hint", () => {
  async function renderAction(lng: "vi" | "en", blockedReason: string | null, draftHint: string | null = null): Promise<string> {
    return renderToStaticMarkup(
      <I18nextProvider i18n={await createTestI18n(lng)}>
        <EssaySubmitAction
          isGrading={false}
          blockedReason={blockedReason}
          draftHint={draftHint}
          onSubmit={() => undefined}
        />
      </I18nextProvider>,
    );
  }

  it("explains the locked button and links the text to it for screen readers", async () => {
    for (const [lng, copy] of [["vi", viSubmission], ["en", enSubmission]] as const) {
      const html = await renderAction(lng, copy.sampleModeSubmitHint);
      const describedBy = html.match(/<button[^>]*aria-describedby="([^"]+)"/)?.[1];
      assert.ok(describedBy);
      assert.match(html, /<button[^>]*\sdisabled=""/);
      assert.ok(html.includes(`<p id="${describedBy}" role="status"`));
      assert.ok(html.includes(copy.sampleModeSubmitHint));
    }
  });

  it("shows no hint and leaves the button enabled when nothing blocks submitting", async () => {
    assert.doesNotMatch(await renderAction("vi", null), /aria-describedby|\sdisabled=""/);
  });

  it("stays locked until the draft meets the requirements", async () => {
    const html = await renderAction("vi", null, "Needs more words");
    assert.match(html, /<button[^>]*\sdisabled=""/);
    assert.ok(html.includes("Needs more words"));
  });

  it("gives the blocking reason before what the draft still needs", async () => {
    const html = await renderAction("vi", "Out of gradings", "Needs more words");
    assert.ok(html.includes("Out of gradings"));
    assert.ok(!html.includes("Needs more words"));
  });

  it("is wired to the sample switch in the essay editor", () => {
    const source = readFileSync(join(import.meta.dirname, "../src/app/components/EssaySubmission.tsx"), "utf8");
    assert.match(source, /submitBlockedReason = isSampleMode \? t\('sampleModeSubmitHint'\)/);
    assert.match(source, /<EssaySubmitAction[^>]*blockedReason=\{submitBlockedReason\}/);
  });
});
