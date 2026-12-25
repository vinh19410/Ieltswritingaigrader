import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { CollocationSuggestionsPanel } from "../src/app/components/essay-submission/collocation-suggestions-panel.tsx";
import { WritingGuideSectionsView } from "../src/app/components/essay-submission/writing-guide-section-views.tsx";
import { WritingGuidePanel } from "../src/app/components/essay-submission/writing-guide-panel.tsx";
import {
  collocationSuggestionsQueryOptions,
  writingGuideQueryOptions,
} from "../src/app/server-state-query-options.ts";
import type { WritingQuestion } from "../src/app/components/writing-questions.ts";
import enStudio from "../src/i18n/locales/en/studio.json" with { type: "json" };
import viStudio from "../src/i18n/locales/vi/studio.json" with { type: "json" };
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const VIETNAMESE = /[ạảãàáâậầấẩẫăắằặẳẵóòọõỏôộổỗồốơờớợởỡéèẻẹẽêếềệểễúùụủũưựữửừứíìịỉĩýỳỷỵỹđ]/i;
const copy = { vi: viStudio, en: enStudio };

const question = (task: "task1" | "task2", type: string): WritingQuestion => ({
  id: "q1",
  task,
  type,
  title: "A question",
  prompt: "Discuss both views.",
});

/** Both requests for this question have failed, so the panels are left with their general copy. */
async function clientWithFailedSuggestions() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false } } });
  for (const { queryKey } of [collocationSuggestionsQueryOptions("q1"), writingGuideQueryOptions("q1")]) {
    await client.prefetchQuery({ queryKey, queryFn: () => Promise.reject(new Error("none")), retry: false });
  }
  return client;
}

for (const lng of ["vi", "en"] as const) {
  describe(`writing room without suggestions for the question (${lng})`, () => {
    for (const task of ["task1", "task2"] as const) {
      it(`shows general collocations for ${task}`, async () => {
        const html = await renderUnderRoot(
          () => <CollocationSuggestionsPanel question={question(task, "opinion")} />,
          await createTestI18n(lng),
          await clientWithFailedSuggestions(),
        );
        const groups = copy[lng].collocations.fallback[task];
        assert.equal(groups.length, 5);
        for (const { category, items } of groups) {
          assert.ok(html.includes(category), category);
          for (const { phrase, meaning } of items) assert.ok(html.includes(phrase) && html.includes(meaning), phrase);
        }
        if (lng === "en") assert.doesNotMatch(html, VIETNAMESE);
      });
    }

    for (const [task, type, outline] of [
      ["task1", "bar chart", copy[lng].guide.fallback.task1],
      ["task2", "two-part question", copy[lng].guide.fallback.task2.twoPart],
      ["task2", "a type nobody listed", copy[lng].guide.fallback.task2.opinion],
    ] as const) {
      it(`shows a general outline for ${task}, ${type}`, async () => {
        const html = await renderUnderRoot(
          () => <WritingGuidePanel question={question(task, type)} />,
          await createTestI18n(lng),
          await clientWithFailedSuggestions(),
        );
        for (const line of Object.values(outline)) assert.ok(html.includes(line), line);
        if (lng === "en") assert.doesNotMatch(html, VIETNAMESE);
      });
    }
  });
}

it("labels the parts of a question's own outline in the page language", async () => {
  const sections = [
    { kind: "intro", paraphraseHint: "hint", thesisHint: "hint" },
    { kind: "body", title: "Body 1", topicSentence: "topic", connector: "and", ideas: [{ idea: "i", explain: "x", example: "e", effect: "f" }] },
    { kind: "conclusion", summary: "s", restate: "r" },
    { kind: "t1-overview", visualType: "map", overviewHint: "o" },
    { kind: "t1-body", title: "Body 1", dataGrouping: "g", comparisonFocus: "c" },
  ] as unknown as Parameters<typeof WritingGuideSectionsView>[0]["sections"];
  const html = await renderUnderRoot(() => <WritingGuideSectionsView sections={sections} />, await createTestI18n("en"));

  for (const label of ["Introduction", "Conclusion", "Map", "Explanation", "Group the data"]) assert.ok(html.includes(label), label);
  assert.doesNotMatch(html, VIETNAMESE);
});
