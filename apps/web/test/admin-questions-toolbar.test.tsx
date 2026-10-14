import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminQuestionsToolbar } from "../src/app/components/admin-questions-toolbar.tsx";

(globalThis as { React?: typeof React }).React = React;

function renderToolbar(): string {
  return renderToStaticMarkup(
    <AdminQuestionsToolbar
      taskFilter="all"
      onTaskFilterChange={() => {}}
      statusFilter="all"
      onStatusFilterChange={() => {}}
      searchDraft=""
      onSearchDraftChange={() => {}}
      onSearchApply={() => {}}
      onCreateClick={() => {}}
    />,
  );
}

describe("AdminQuestionsToolbar", () => {
  it("renders the surviving filter controls and add button", () => {
    const markup = renderToolbar();
    assert.match(markup, /id="admin-questions-search"/);
    assert.match(markup, />Search<\/label>/);
    assert.match(markup, />Task<\/label>/);
    assert.match(markup, />Status<\/label>/);
    assert.match(markup, /Add question/);
  });

  it("no longer renders the manual crawl trigger", () => {
    const markup = renderToolbar();
    assert.doesNotMatch(markup, /Quét thủ công/);
  });
});
