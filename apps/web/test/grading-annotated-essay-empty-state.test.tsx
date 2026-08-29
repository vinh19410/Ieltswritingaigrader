import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18next from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import type { GrammarError } from "@writebuddy/contracts";
import { AnnotatedEssaySection } from "../src/app/components/grading-results-feedback-sections.tsx";
import { createEssayAnnotationModel } from "../src/app/components/essay-annotation-view.tsx";

(globalThis as { React?: typeof React }).React = React;

const here = dirname(fileURLToPath(import.meta.url));

const localeFiles = {
  vi: join(here, "../src/i18n/locales/vi/common.json"),
  en: join(here, "../src/i18n/locales/en/common.json"),
};

const locales = Object.fromEntries(
  Object.entries(localeFiles).map(([lang, file]) => [
    lang,
    { common: JSON.parse(readFileSync(file, "utf8")) },
  ])
) as Record<string, { common: object }>;

type GradingLocale = { noMatchedAnnotations: string; noErrorAnnotations?: string };
const viGrading = (locales.vi.common as { grading: GradingLocale }).grading;
const enGrading = (locales.en.common as { grading: GradingLocale }).grading;

const testI18n = i18next.createInstance().use(initReactI18next);
await testI18n.init({
  lng: "vi",
  fallbackLng: "en",
  resources: locales,
});

const essayContent = "Sedans fell from 74% to 51% while SUVs doubled their share.";

const grammarError = (text: string): GrammarError[] => [
  {
    category: "grammar",
    count: 1,
    examples: [
      {
        text,
        correction: "corrected span",
        explanation: "explain the fix",
      },
    ],
  },
];

const BANNER_TEXT = viGrading.noMatchedAnnotations;
const NEUTRAL_TEXT = viGrading.noErrorAnnotations as string;

function renderSection(content: string, errors: GrammarError[]): string {
  const model = createEssayAnnotationModel(content, errors, "test");
  return renderToStaticMarkup(
    <I18nextProvider i18n={testI18n}>
      <AnnotatedEssaySection
        content={content}
        errors={errors}
        model={model}
        activeAnnotationId={null}
      />
    </I18nextProvider>
  );
}

describe("AnnotatedEssaySection empty state (issue #257)", () => {
  it("defines grading.noErrorAnnotations in both real locale files", () => {
    assert.ok(
      typeof viGrading.noErrorAnnotations === "string" &&
        viGrading.noErrorAnnotations.length > 0,
      "grading.noErrorAnnotations must exist in vi/common.json"
    );
    assert.ok(
      typeof enGrading.noErrorAnnotations === "string" &&
        enGrading.noErrorAnnotations.length > 0,
      "grading.noErrorAnnotations must exist in en/common.json"
    );
  });

  it("does not show the mismatch banner when the result ships zero error annotations", () => {
    const markup = renderSection(essayContent, []);
    assert.ok(
      !markup.includes(BANNER_TEXT),
      `mismatch banner must not render for empty errors, got: ${markup}`
    );
    assert.ok(
      markup.includes(NEUTRAL_TEXT),
      `neutral no-annotations message must render for empty errors, got: ${markup}`
    );
  });

  it("keeps the mismatch banner when annotations exist but none match the essay", () => {
    const markup = renderSection(essayContent, grammarError("paraphrased quote that is absent"));
    assert.ok(
      markup.includes(BANNER_TEXT),
      `mismatch banner must render when no annotation matches, got: ${markup}`
    );
  });

  it("shows neither banner when annotations match the essay", () => {
    const markup = renderSection(essayContent, grammarError("SUVs doubled their share"));
    assert.ok(!markup.includes(BANNER_TEXT));
    assert.ok(!markup.includes(NEUTRAL_TEXT));
    assert.ok(markup.includes("SUVs doubled their share"));
  });
});
