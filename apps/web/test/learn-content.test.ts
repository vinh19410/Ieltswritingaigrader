import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LEARN_LESSON_IDS, LEARN_LESSON_ITEMS, LEARN_PARAPHRASE_PROMPTS, roundToNearestHalf } from "@writebuddy/contracts";
import { LESSONS, getReviewQuestion, pickMissedQuestions } from "../src/app/learn/content/lessons.ts";
import type { ChoiceQuestion, FourBands, LessonStep, QuotedNote } from "../src/app/learn/content/lesson-types.ts";
import { TARGET_NOTES, TARGET_SENTENCE } from "../src/app/learn/content/mark-notes.ts";

const steps = LEARN_LESSON_IDS.flatMap((id) => LESSONS[id].steps);
const stepsOf = <K extends LessonStep["kind"]>(kind: K) =>
  steps.filter((step): step is Extract<LessonStep, { kind: K }> => step.kind === kind);
const questions: ChoiceQuestion[] = stepsOf("choices").flatMap((step) => [...step.questions]);

function itemIdsOf(step: LessonStep): string[] {
  switch (step.kind) {
    case "bet": return [step.itemId];
    case "duel": return [step.itemId, step.reasonsItemId];
    case "choices":
    case "order": return step.questions.map((question) => question.itemId);
    case "redPen": return step.sentences.flatMap((sentence) => sentence.fault?.itemId ?? []);
    default: return [];
  }
}

const overall = (bands: FourBands) => roundToNearestHalf(bands.reduce((sum, band) => sum + band, 0) / 4);

describe("lesson content", () => {
  for (const lessonId of LEARN_LESSON_IDS) {
    it(`${lessonId} asks exactly the questions the API knows`, () => {
      assert.deepEqual(LESSONS[lessonId].steps.flatMap(itemIdsOf).sort(), [...LEARN_LESSON_ITEMS[lessonId]].sort());
    });

    it(`${lessonId} works on the learner's sentence and ends with a summary`, () => {
      const kinds = LESSONS[lessonId].steps.map((step) => step.kind);
      assert.equal(kinds.at(-1), "finish");
      assert.equal(kinds.at(-2), "sentence");
      if (lessonId !== "1.1") assert.equal(kinds[0], "review");
    });
  }

  it("gives every question one valid answer and distinct options", () => {
    for (const { itemId, options, answer, wrong } of questions) {
      assert.ok(options[answer], itemId);
      assert.equal(new Set(options).size, options.length, itemId);
      for (const index of Object.keys(wrong ?? {})) {
        assert.notEqual(Number(index), answer, itemId);
        assert.ok(options[Number(index)], itemId);
      }
    }
  });

  it("does not let learners pass by always tapping the same place", () => {
    for (const step of stepsOf("choices").filter((choices) => choices.questions.length > 1)) {
      const places = step.questions.map((question) => question.answer);
      const most = Math.max(...places.map((place) => places.filter((other) => other === place).length));
      assert.ok(most / places.length < 0.8, step.heading);
    }
  });

  it("shows a corrected sentence for every wrong join in 1.2, and only for those", () => {
    const joins = questions.filter(({ itemId }) => itemId.startsWith("1.2/join-"));
    assert.equal(joins.length, 6);
    for (const { itemId, text, options, answer, fix } of joins) {
      assert.equal(Boolean(fix), options[answer] === "Nối sai", itemId);
      assert.notEqual(fix, text, itemId);
    }
  });

  it("puts one gap in every gap question", () => {
    for (const step of stepsOf("choices").filter((choices) => choices.look === "gap")) {
      for (const { itemId, text } of step.questions) assert.equal(text.split("___").length, 2, itemId);
    }
  });

  it("quotes its texts word for word, without overlaps", () => {
    const texts: [string, readonly QuotedNote[]][] = [
      [TARGET_SENTENCE, TARGET_NOTES],
      ...stepsOf("bet").map((step): [string, readonly QuotedNote[]] => [step.sentence, step.notes]),
      ...stepsOf("formula").map((step): [string, readonly QuotedNote[]] => [step.model, step.parts]),
      ...stepsOf("duel").flatMap((step): [string, readonly QuotedNote[]][] =>
        [step.better, step.worse].map(({ text, notes }) => [text, notes])),
    ];
    for (const [text, notes] of texts) {
      const spans = notes.map(({ quote }) => {
        assert.equal(text.split(quote).length, 2, quote);
        return [text.indexOf(quote), text.indexOf(quote) + quote.length] as const;
      }).sort((a, b) => a[0] - b[0]);
      spans.slice(1).forEach(([start], index) => assert.ok(start >= spans[index]![1], text));
    }
  });

  it("has no decoy that also belongs to the answer", () => {
    for (const question of stepsOf("order").flatMap((step) => [...step.questions])) {
      const pieces = [...question.answer, ...question.decoys];
      assert.equal(new Set(pieces).size, pieces.length, question.itemId);
    }
  });

  it("leaves some ink to spare and names three true reasons", () => {
    for (const step of stepsOf("redPen")) {
      const faults = step.sentences.filter((sentence) => sentence.fault).length;
      assert.ok(step.strokes > faults && step.strokes < step.sentences.length, step.heading);
    }
    for (const step of stepsOf("duel")) {
      assert.equal(step.reasons.filter((reason) => reason.isTrue).length, 3);
      assert.ok(step.better.band > step.worse.band);
    }
  });

  it("rounds bands the way the grader does", () => {
    for (const step of stepsOf("choices").filter((choices) => choices.bands)) {
      const [question] = step.questions;
      assert.equal(question?.options[question.answer], overall(step.bands!).toFixed(1));
    }
    for (const { bands, targetBand, easierBands } of stepsOf("columns")) {
      const [tr, cc, lr, gra] = bands;
      assert.ok(overall(bands) < targetBand);
      assert.ok(overall([tr, cc, 9, gra]) >= targetBand, "must be reachable");
      assert.equal(overall(easierBands), targetBand);
      const needed = [6.5, 7, 7.5, 8, 8.5, 9].find((band) => overall([tr, cc, band, gra]) >= targetBand);
      assert.ok(needed! - lr >= 2, "vocabulary alone has to be the hard way");
      assert.ok(Math.max(...easierBands) <= targetBand);
    }
  });
});

describe("review questions", () => {
  it("asks for a missed red pen sentence among sentences that were fine", () => {
    const places = new Set<number>();
    for (const step of stepsOf("redPen")) {
      for (const { text, fault } of step.sentences) {
        if (!fault) continue;
        const { options, answer } = getReviewQuestion(fault.itemId)!;
        places.add(answer);
        assert.equal(options[answer], text);
        assert.equal(new Set(options).size, 3, fault.itemId);
        const others = options.filter((_, index) => index !== answer);
        assert.ok(others.every((other) => step.sentences.some((sentence) => sentence.text === other && !sentence.fault)));
      }
    }
    assert.equal(places.size, 3, "the answer must not always stand in the same place");
  });

  it("does not hand learners a worked answer to a graded task", () => {
    const taught = JSON.stringify(LESSONS);
    for (const prompt of LEARN_PARAPHRASE_PROMPTS) assert.ok(!taught.includes(prompt), prompt);
  });

  it("can ask every fallback question again, from an earlier lesson", () => {
    for (const lessonId of LEARN_LESSON_IDS) {
      for (const step of LESSONS[lessonId].steps) {
        if (step.kind !== "review") continue;
        assert.equal(step.fallbackItemIds.length, 3);
        for (const itemId of step.fallbackItemIds) {
          assert.ok(getReviewQuestion(itemId), itemId);
          assert.ok(itemId < lessonId, itemId);
        }
      }
    }
  });

  it("brings back at most three missed questions, and only from earlier lessons", () => {
    const answers = {
      "1.1/bet": false, // makes no sense outside its lesson
      "1.1/card-2": false,
      "1.1/card-3": true,
      "1.1/pen-1": false,
      "1.2/join-1": false,
      "1.2/join-2": false,
      "1.3/dangle-1": false,
    };
    const ids = (lessonId: "1.2" | "1.3") => pickMissedQuestions(lessonId, answers).map((question) => question.itemId);
    assert.deepEqual(ids("1.2"), ["1.1/card-2", "1.1/pen-1"]);
    assert.deepEqual(ids("1.3"), ["1.1/card-2", "1.1/pen-1", "1.2/join-1"]);
  });
});
