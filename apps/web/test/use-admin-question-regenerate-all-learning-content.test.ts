import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  isRegenerateAllInFlight,
  RegenerateStepError,
  resetFailedStep,
  runRegenerateAllLearningContent,
  startStepFor,
  type LearningContentStep,
} from "../src/app/hooks/run-admin-question-regenerate-all-learning-content.ts";

type Call = { fn: LearningContentStep; force: boolean };

function makeDeps(opts: {
  failAt?: LearningContentStep;
  calls: Call[];
  invalidations: string[];
}) {
  const run = (fn: LearningContentStep) => async (id: string, options: { force: boolean }) => {
    opts.calls.push({ fn, force: options.force });
    if (opts.failAt === fn) throw new Error(`${fn} failed`);
    return { id };
  };
  return {
    regenerateWritingGuide: run("writing-guide"),
    regenerateCollocations: run("collocations"),
    regenerateSampleEssay: run("sample-essay"),
    invalidateAllSurfaces: async (id: string) => {
      opts.invalidations.push(id);
    },
  };
}

describe("runRegenerateAllLearningContent", () => {
  beforeEach(() => {
    resetFailedStep("q1");
    resetFailedStep("q2");
  });

  it("posts G then C then E with force=true and invalidates after each step", async () => {
    const calls: Call[] = [];
    const invalidations: string[] = [];
    const result = await runRegenerateAllLearningContent("q1", makeDeps({ calls, invalidations }));
    assert.deepEqual(
      calls,
      [
        { fn: "writing-guide", force: true },
        { fn: "collocations", force: true },
        { fn: "sample-essay", force: true },
      ],
    );
    assert.equal(invalidations.length, 3);
    assert.equal(result.failedStep, null);
    assert.equal(startStepFor("q1"), "writing-guide");
  });

  it("stops after G fail and does not call C or E", async () => {
    const calls: Call[] = [];
    const invalidations: string[] = [];
    await assert.rejects(
      () => runRegenerateAllLearningContent("q1", makeDeps({ failAt: "writing-guide", calls, invalidations })),
      /writing-guide failed/,
    );
    assert.deepEqual(calls, [{ fn: "writing-guide", force: true }]);
    assert.equal(invalidations.length, 1);
    assert.equal(startStepFor("q1"), "writing-guide");
  });

  it("stops after C fail, invalidates, and does not call E", async () => {
    const calls: Call[] = [];
    const invalidations: string[] = [];
    await assert.rejects(
      () => runRegenerateAllLearningContent("q1", makeDeps({ failAt: "collocations", calls, invalidations })),
      /collocations failed/,
    );
    assert.deepEqual(calls.map((c) => c.fn), ["writing-guide", "collocations"]);
    assert.equal(invalidations.length, 2);
    assert.equal(startStepFor("q1"), "collocations");
  });

  it("retries from the failed step and does not re-force a step that already 200ed", async () => {
    const first: Call[] = [];
    await assert.rejects(
      () => runRegenerateAllLearningContent("q1", makeDeps({ failAt: "collocations", calls: first, invalidations: [] })),
    );

    const retry: Call[] = [];
    const result = await runRegenerateAllLearningContent("q1", makeDeps({ calls: retry, invalidations: [] }));
    assert.deepEqual(
      retry,
      [
        { fn: "collocations", force: true },
        { fn: "sample-essay", force: true },
      ],
    );
    assert.equal(result.failedStep, null);
  });

  it("does not leak a failed step from question A onto question B", async () => {
    await assert.rejects(
      () =>
        runRegenerateAllLearningContent(
          "q1",
          makeDeps({ failAt: "collocations", calls: [], invalidations: [] }),
        ),
    );
    const calls: Call[] = [];
    await runRegenerateAllLearningContent("q2", makeDeps({ calls, invalidations: [] }));
    assert.equal(calls[0]?.fn, "writing-guide");
    assert.equal(calls.length, 3);
  });

  it("rejects a second in-flight run for the same question", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const hanging = {
      regenerateWritingGuide: async () => gate,
      regenerateCollocations: async () => undefined,
      regenerateSampleEssay: async () => undefined,
      invalidateAllSurfaces: async () => undefined,
    };
    const first = runRegenerateAllLearningContent("q1", hanging);
    await Promise.resolve();
    assert.equal(isRegenerateAllInFlight("q1"), true);
    await assert.rejects(
      () => runRegenerateAllLearningContent("q1", hanging),
      /Đang tạo lại 3 nội dung/,
    );
    release();
    await first;
    assert.equal(isRegenerateAllInFlight("q1"), false);
  });

  it("names the failed step in the error", async () => {
    await assert.rejects(
      () => runRegenerateAllLearningContent("q1", makeDeps({ failAt: "collocations", calls: [], invalidations: [] })),
      (error: unknown) => error instanceof RegenerateStepError && error.step === "collocations",
    );
  });

  it("starts over after the question changed", async () => {
    await assert.rejects(
      () => runRegenerateAllLearningContent("q1", makeDeps({ failAt: "sample-essay", calls: [], invalidations: [] })),
    );
    resetFailedStep("q1");
    assert.equal(startStepFor("q1"), "writing-guide");
  });

  it("starts over when the server refuses the essay because the guide is outdated", async () => {
    const deps = makeDeps({ calls: [], invalidations: [] });
    await assert.rejects(() =>
      runRegenerateAllLearningContent("q1", {
        ...deps,
        regenerateSampleEssay: async () => {
          throw Object.assign(new Error("outdated guide"), { status: 409 });
        },
      }),
    );
    assert.equal(startStepFor("q1"), "writing-guide");
  });

  for (const changedDuring of ["writing-guide", "sample-essay"] as const) {
    it(`does not mix two versions when the question changes during ${changedDuring}`, async () => {
      const calls: Call[] = [];
      const deps = makeDeps({ calls, invalidations: [] });
      const changeQuestion = (step: LearningContentStep, run: typeof deps.regenerateWritingGuide) =>
        async (id: string, options: { force: boolean }) => {
          if (step === changedDuring) {
            resetFailedStep(id);
            // The running pass still blocks a second one.
            assert.equal(isRegenerateAllInFlight(id), true);
          }
          return run(id, options);
        };

      await assert.rejects(
        () =>
          runRegenerateAllLearningContent("q1", {
            ...deps,
            regenerateWritingGuide: changeQuestion("writing-guide", deps.regenerateWritingGuide),
            regenerateSampleEssay: changeQuestion("sample-essay", deps.regenerateSampleEssay),
          }),
        /Đề vừa thay đổi/,
      );
      assert.equal(calls.at(-1)?.fn, changedDuring);
      assert.equal(startStepFor("q1"), "writing-guide");
      assert.equal(isRegenerateAllInFlight("q1"), false);
    });
  }
});
