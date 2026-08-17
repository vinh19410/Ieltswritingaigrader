import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  LINKED_REGENERATE_BUTTON_LABEL,
  LINKED_REGENERATE_CONFIRM_BODY,
  LINKED_REGENERATE_CONFIRM_TITLE,
  LINKED_REGENERATE_PUBLISHED_WARNING,
  RegenerateLinkedLearningContentButton,
} from "../src/app/components/admin-question-regenerate-linked-learning-content-button.tsx";

(globalThis as { React?: typeof React }).React = React;

function triggerHasDisabledAttr(html: string): boolean {
  const btn = html.match(/<button[^>]*>/)?.[0] ?? "";
  return /\sdisabled(=""|(?=[>\s]))/.test(btn);
}

describe("RegenerateLinkedLearningContentButton", () => {
  it("exports confirm copy covering all 3 surfaces and wipe", () => {
    assert.match(LINKED_REGENERATE_CONFIRM_TITLE, /3 nội dung/);
    assert.match(LINKED_REGENERATE_CONFIRM_BODY, /hướng dẫn viết/);
    assert.match(LINKED_REGENERATE_CONFIRM_BODY, /collocations/);
    assert.match(LINKED_REGENERATE_CONFIRM_BODY, /bài mẫu/);
    assert.match(LINKED_REGENERATE_CONFIRM_BODY, /chưa lưu/);
    assert.match(LINKED_REGENERATE_PUBLISHED_WARNING, /published/);
  });

  it("renders the section label and disables when archived or pending", () => {
    const idle = renderToStaticMarkup(
      <RegenerateLinkedLearningContentButton
        archived={false}
        published={false}
        pending={false}
        stepNumber={null}
        onConfirm={async () => undefined}
      />,
    );
    assert.ok(idle.includes(LINKED_REGENERATE_BUTTON_LABEL));
    assert.equal(triggerHasDisabledAttr(idle), false);

    const archived = renderToStaticMarkup(
      <RegenerateLinkedLearningContentButton
        archived
        published={false}
        pending={false}
        stepNumber={null}
        onConfirm={async () => undefined}
      />,
    );
    assert.equal(triggerHasDisabledAttr(archived), true);

    const pending = renderToStaticMarkup(
      <RegenerateLinkedLearningContentButton
        archived={false}
        published={false}
        pending
        stepNumber={2}
        onConfirm={async () => undefined}
      />,
    );
    assert.ok(pending.includes("Đang tạo 3 nội dung... (bước 2/3)"));
    assert.equal(triggerHasDisabledAttr(pending), true);
  });
});
