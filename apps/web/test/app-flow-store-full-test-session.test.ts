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

test("hydrates Full Test essay content from persisted result session", async () => {
  const storage = new MemoryStorage();
  const previousWindow = globalThis.window;

  storage.setItem(
    "wb_full_test_session",
    JSON.stringify({
      task1Question: {
        id: "task1-question",
        task: "task1",
        type: "bar chart",
        title: "Task 1 chart",
        prompt: "Summarize the chart.",
      },
      task2Question: {
        id: "task2-question",
        task: "task2",
        type: "opinion",
        title: "Task 2 opinion",
        prompt: "Give your opinion.",
      },
      task1Result: { overallBand: 6.5 },
      task2Result: { overallBand: 7 },
      task2Error: null,
      task1EssayContent: "Task 1 persisted essay.",
      task2EssayContent: "Task 2 persisted essay.",
    })
  );

  try {
    globalThis.window = { localStorage: storage } as typeof window;
    const { useAppFlowStore } = await import("../src/app/app-flow-store.ts");
    const state = useAppFlowStore.getState();

    assert.equal(state.task1EssayContent, "Task 1 persisted essay.");
    assert.equal(state.task2EssayContent, "Task 2 persisted essay.");
    assert.equal(state.task1Result?.overallBand, 6.5);
    assert.equal(state.task2Result?.overallBand, 7);
  } finally {
    if (previousWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      globalThis.window = previousWindow;
    }
  }
});
