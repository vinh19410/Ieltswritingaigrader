import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18next from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { ResultActionsSection } from "../src/app/components/grading-results-feedback-sections.tsx";

(globalThis as { React?: typeof React }).React = React;

const testI18n = i18next.createInstance().use(initReactI18next);
await testI18n.init({
  lng: "vi",
  resources: {
    vi: {
      common: {
        grading: {
          reviseEssay: "Viết lại",
          newEssay: "Nộp bài khác",
        },
      },
    },
  },
});

function renderActions(props: React.ComponentProps<typeof ResultActionsSection>): string {
  return renderToStaticMarkup(
    <I18nextProvider i18n={testI18n}>
      <ResultActionsSection {...props} />
    </I18nextProvider>,
  );
}

function countButtons(markup: string): number {
  return markup.match(/<button/g)?.length ?? 0;
}

describe("ResultActionsSection", () => {
  it("renders both revise and new-essay actions when revision is available", () => {
    const markup = renderActions({ onReviseEssay: () => undefined, onNewEssay: () => undefined });

    assert.equal(countButtons(markup), 2);
    assert.match(markup, /Viết lại/);
    assert.match(markup, /Nộp bài khác/);
  });

  it("keeps Full Test and history callers on the existing single action", () => {
    const markup = renderActions({ onNewEssay: () => undefined });

    assert.equal(countButtons(markup), 1);
    assert.doesNotMatch(markup, /Viết lại/);
    assert.match(markup, /Nộp bài khác/);
  });
});
