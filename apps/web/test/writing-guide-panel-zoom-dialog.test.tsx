import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { WritingQuestion } from "../src/app/components/writing-questions";
import { WritingGuidePanel } from "../src/app/components/essay-submission/writing-guide-panel";
import { ZoomableImageDialog } from "../src/app/components/essay-submission/zoomable-image-dialog";
import { createTestI18n } from "./render-under-root.tsx";

(globalThis as { React?: typeof React }).React = React;

const IMAGE_URL = "https://example.com/task1-chart.png";

const TASK1_WITH_IMAGE: WritingQuestion = {
  id: "q-zoom-test",
  task: "task1",
  type: "bar chart",
  title: "Housing tenure chart",
  prompt: "The chart below shows housing tenure between 1918 and 2011.",
  imageUrl: IMAGE_URL,
};

const TASK2_WITHOUT_IMAGE: WritingQuestion = {
  id: "q-task2-test",
  task: "task2",
  type: "discussion",
  title: "Technology and daily life",
  prompt: "Discuss both views and give your opinion.",
};

const i18n = await createTestI18n("vi");

function renderPanel(question: WritingQuestion | null): string {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <WritingGuidePanel question={question} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("WritingGuidePanel ↔ ZoomableImageDialog wiring", () => {
  it("renders the zoom trigger and passes the question image through", () => {
    const html = renderPanel(TASK1_WITH_IMAGE);
    assert.ok(html.includes("Phóng to"), "zoom trigger button present for image questions");
    const img = html.match(/<img[^>]*src="https:\/\/example\.com\/task1-chart\.png"[^>]*>/);
    assert.ok(img, "panel thumbnail img carries the question imageUrl");
  });

  it("renders no zoom trigger for questions without an image (Task 2 unchanged)", () => {
    const html = renderPanel(TASK2_WITHOUT_IMAGE);
    assert.ok(!html.includes("Phóng to"), "no zoom trigger without imageUrl");
    assert.ok(!html.includes(IMAGE_URL), "no image markup without imageUrl");
  });

  it("renders no zoom trigger without a selected question", () => {
    const html = renderPanel(null);
    assert.ok(html.includes("Chọn một đề bài"));
    assert.ok(!html.includes("Phóng to"));
  });

  // Radix Dialog portals its content and mounts it client-side, so static
  // markup cannot show the dialog surface (sr-only DialogTitle, toolbar, zoom
  // img). Those are covered by the helpers unit tests, code review, and the
  // manual dev-server checklist; here we pin the component renders safely
  // under static rendering in both open states.
  it("ZoomableImageDialog renders without crashing statically in both states", () => {
    const closed = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <ZoomableImageDialog open={false} onOpenChange={() => {}} src={IMAGE_URL} alt="Chart" />
      </I18nextProvider>,
    );
    assert.equal(closed, "", "closed dialog renders nothing");

    const opened = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <ZoomableImageDialog open={true} onOpenChange={() => {}} src={IMAGE_URL} alt="Chart" />
      </I18nextProvider>,
    );
    assert.equal(typeof opened, "string", "open dialog renders portal-gated (empty) markup");
  });
});
