import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { LEARN_PARAPHRASE_PROMPTS, type LearnDraft } from "@writebuddy/contracts";
import { loadUnsentDraft, saveUnsentDraft } from "../src/app/learn/draft-storage.ts";
import { getLearnerSentence } from "../src/app/learn/learner-sentence.ts";
import {
  EMPTY_SESSION,
  clearLessonSession,
  loadLessonSession,
  recordAnswer,
  saveLessonSession,
} from "../src/app/learn/lesson-session.ts";

const values = new Map<string, string>();
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, value),
  removeItem: (key: string) => void values.delete(key),
};
const blocked = {
  getItem: (): never => { throw new Error("blocked"); },
  setItem: (): never => { throw new Error("blocked"); },
  removeItem: (): never => { throw new Error("blocked"); },
};
beforeEach(() => values.clear());

describe("lesson session", () => {
  const session = { stepIndex: 2, answers: { "1.1/bet": false }, sentence: "Cars pollute.", steps: { 2: { index: 1 } } };

  it("comes back after a reload, for the same learner and lesson only", () => {
    saveLessonSession(storage, "ana", "1.1", session);
    assert.deepEqual(loadLessonSession(storage, "ana", "1.1", 9), session);
    assert.deepEqual(loadLessonSession(storage, "ben", "1.1", 9), EMPTY_SESSION);
    assert.deepEqual(loadLessonSession(storage, "ana", "1.2", 9), EMPTY_SESSION);
    clearLessonSession(storage, "ana", "1.1");
    assert.deepEqual(loadLessonSession(storage, "ana", "1.1", 9), EMPTY_SESSION);
  });

  it("starts over when what is stored makes no sense", () => {
    saveLessonSession(storage, "ana", "1.1", session);
    const [key] = [...values.keys()];
    for (const bad of ["{", "null", "[]", '{"stepIndex":1}', JSON.stringify({ ...session, stepIndex: 9 }), JSON.stringify({ ...session, stepIndex: -1 })]) {
      values.set(key!, bad);
      assert.deepEqual(loadLessonSession(storage, "ana", "1.1", 9), EMPTY_SESSION, bad);
    }
  });

  it("works without storage", () => {
    assert.deepEqual(loadLessonSession(blocked, "ana", "1.1", 9), EMPTY_SESSION);
    saveLessonSession(blocked, "ana", "1.1", session);
    clearLessonSession(blocked, "ana", "1.1");
  });

  it("counts only the first answer to a question", () => {
    const once = recordAnswer(EMPTY_SESSION, "1.1/bet", false);
    assert.deepEqual(recordAnswer(once, "1.1/bet", true).answers, { "1.1/bet": false });
  });
});

describe("unsent draft", () => {
  const draft = { draftNo: 1, content: "Cars", paraphrases: LEARN_PARAPHRASE_PROMPTS.map(() => "x"), startedAt: 5 };
  const graded = (draftNo: number, content: string, paraphrases = draft.paraphrases) =>
    ({ draftNo, content, paraphrases }) as LearnDraft;

  it("comes back for the same learner and task, and not once it has been graded", () => {
    saveUnsentDraft(storage, "ana", "c1", { ...draft, content: "Cars " });
    assert.equal(loadUnsentDraft(storage, "ana", "c1", [])?.content, "Cars ");
    assert.equal(loadUnsentDraft(storage, "ana", "c1", [graded(1, "Cars")]), null);
    assert.equal(loadUnsentDraft(storage, "ana", "c1", [graded(1, "Cars"), graded(2, "Buses")]), null);
    saveUnsentDraft(storage, "ana", "c1", { ...draft, draftNo: 2 });
    assert.equal(loadUnsentDraft(storage, "ana", "c1", [graded(1, "Cars")]), null);
    assert.equal(loadUnsentDraft(storage, "ana", "c2", []), null);
    assert.equal(loadUnsentDraft(storage, "ben", "c1", []), null);
    assert.equal(loadUnsentDraft(blocked, "ana", "c1", []), null);
  });

  it("moves on to the next number when an older version of the text was graded meanwhile", () => {
    saveUnsentDraft(storage, "ana", "c1", draft);
    assert.deepEqual(loadUnsentDraft(storage, "ana", "c1", [graded(1, "Old cars")]), { ...draft, draftNo: 2 });
    assert.equal(loadUnsentDraft(storage, "ana", "c1", [graded(1, "Cars", ["other", "x", "x", "x", "x"])])?.draftNo, 2);
    saveUnsentDraft(storage, "ana", "c2", draft);
    assert.equal(loadUnsentDraft(storage, "ana", "c2", [graded(1, "Cars", [])]), null);
  });

  it("always has one text for each prompt", () => {
    values.set("wb-learn-draft-v1:ana:c1", JSON.stringify({ draftNo: 1, content: "a", paraphrases: ["b", 3] }));
    assert.deepEqual(loadUnsentDraft(storage, "ana", "c1", [])?.paraphrases, ["b", "", "", "", ""]);
  });
});

describe("learner's sentence", () => {
  const lesson = (lessonId: "1.1" | "1.2" | "1.3", sentence: string | null) => ({ lessonId, sentence, completedAt: "" });

  it("is the latest one, or the one a lesson started from", () => {
    const module = { lessons: [lesson("1.3", null), lesson("1.1", "first"), lesson("1.2", "second")] };
    assert.equal(getLearnerSentence(module), "second");
    assert.equal(getLearnerSentence(module, "1.2"), "first");
    assert.equal(getLearnerSentence(module, "1.1"), null);
  });
});
