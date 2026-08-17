import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminQuestionLearningSurfaces } from "../src/app/components/admin-question-learning-surfaces.tsx";

(globalThis as { React?: typeof React }).React = React;

/**
 * The surface tabs mount every pane with `forceMount` so unsaved editor drafts
 * survive tab switches. Radix 1.1.3 never sets the `hidden` attribute on
 * force-mounted content, so inactive panes must hide through the shared
 * TabsContent `data-[state=inactive]:hidden` class — without it all three
 * panes render stacked and the tabs appear broken.
 */
function renderSurfaces(): string {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <AdminQuestionLearningSurfaces questionId="q1" status="draft" task="task2" />
    </QueryClientProvider>,
  );
}

describe("AdminQuestionLearningSurfaces tabs", () => {
  it("keeps all three panes mounted (forceMount, drafts survive switches)", () => {
    const panels = renderSurfaces().match(/<div[^>]*role="tabpanel"[^>]*>/g) ?? [];
    assert.equal(panels.length, 3, "guide + collocations + sample-essay panes all mounted");
  });

  it("hides inactive panes via the data-state class (Radix skips hidden under forceMount)", () => {
    const panels = renderSurfaces().match(/<div[^>]*role="tabpanel"[^>]*>/g) ?? [];
    for (const panel of panels) {
      if (panel.includes('data-state="inactive"')) {
        assert.ok(
          panel.includes("data-[state=inactive]:hidden"),
          `inactive pane must carry the hiding class: ${panel}`,
        );
      }
    }
  });

  it("marks exactly one pane active (defaultValue writing-guide)", () => {
    const panels = renderSurfaces().match(/<div[^>]*role="tabpanel"[^>]*>/g) ?? [];
    const active = panels.filter((panel) => panel.includes('data-state="active"'));
    assert.equal(active.length, 1, "exactly the writing-guide pane is active");
  });

  it("renders one section linked-regenerate button and no per-tab generate buttons", () => {
    const html = renderSurfaces();
    const linked = html.match(/Tạo lại theo framework hiện tại/g) ?? [];
    assert.equal(linked.length, 1, "exactly one section button");
    assert.equal(html.includes("Tạo theo framework hiện tại"), false, "old per-tab label gone");
    assert.ok(html.includes("Nội dung học (cache)"), "button sits with the section heading");
  });
});
