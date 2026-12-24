import assert from "node:assert/strict";
import { test } from "node:test";

class MemoryStorage {
  private readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }
}

const sampleQuestions = {
  task1Question: {
    id: "task1-question",
    task: "task1" as const,
    type: "bar chart",
    title: "Task 1 chart",
    prompt: "Summarize the chart.",
  },
  task2Question: {
    id: "task2-question",
    task: "task2" as const,
    type: "opinion",
    title: "Task 2 opinion",
    prompt: "Give your opinion.",
  },
};

test("hydrates Full Test essay content and violation count from persisted session", async () => {
  const storage = new MemoryStorage();
  const previousWindow = globalThis.window;

  storage.setItem(
    "wb_full_test_session",
    JSON.stringify({
      ...sampleQuestions,
      task1Result: { status: "no_response" },
      task2Result: { overallBand: 7 },
      task2Error: null,
      task1EssayContent: "Task 1 persisted essay.",
      task2EssayContent: "Task 2 persisted essay.",
      fullTestViolationCount: 2,
      fullTestTimerStartedAt: 1_766_550_000_000,
    })
  );
  // Left by a newer test in another tab.
  storage.setItem("wb_full_test_start", "1766553600000");

  try {
    globalThis.window = { localStorage: storage, addEventListener: () => {} } as unknown as typeof window;
    const { useAppFlowStore } = await import("../src/app/app-flow-store.ts");
    const state = useAppFlowStore.getState();

    assert.equal(state.task1EssayContent, "Task 1 persisted essay.");
    assert.equal(state.task2EssayContent, "Task 2 persisted essay.");
    assert.deepEqual(state.task1Result, { status: "no_response" });
    assert.equal(state.task2Result?.overallBand, 7);
    assert.equal(state.fullTestViolationCount, 2);
    assert.equal(state.fullTestTimerStartedAt, 1_766_550_000_000);

    state.setFullTestResult("task1", {
      status: "no_response",
      essay: {
        content: "",
        question: sampleQuestions.task1Question.prompt,
        questionId: sampleQuestions.task1Question.id,
        task: "task1",
        type: "bar chart",
      },
    });
    assert.deepEqual(useAppFlowStore.getState().task1Result, { status: "no_response" });
    assert.equal(useAppFlowStore.getState().task1EssayContent, "");

    state.setFullTestLiveEssay("task1", "Live draft task 1");
    state.setFullTestViolationCount(3);

    const raw = storage.getItem("wb_full_test_session");
    assert.ok(raw);
    const persisted = JSON.parse(raw) as {
      task1EssayContent?: string;
      fullTestViolationCount?: number;
    };
    assert.equal(persisted.task1EssayContent, "Live draft task 1");
    assert.equal(persisted.fullTestViolationCount, 3);
    assert.equal(useAppFlowStore.getState().fullTestViolationCount, 3);

    useAppFlowStore.getState().resetFullTest();
    assert.equal(useAppFlowStore.getState().fullTestViolationCount, 0);
    assert.equal(useAppFlowStore.getState().task1EssayContent, null);
    assert.equal(storage.getItem("wb_full_test_session"), null);
  } finally {
    if (previousWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      globalThis.window = previousWindow;
    }
  }
});
