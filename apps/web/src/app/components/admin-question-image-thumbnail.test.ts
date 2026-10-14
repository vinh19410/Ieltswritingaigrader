import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminQuestionImageThumbnail } from "./admin-question-image-thumbnail";

Reflect.set(globalThis, "React", React);

describe("AdminQuestionImageThumbnail", () => {
  it("renders a lazy-loaded zoomable button when url is a valid http(s) URL", () => {
    const url = "https://cms.writebuddy.io.vn/writing-questions/chart-1.png";
    const markup = renderToStaticMarkup(
      React.createElement(AdminQuestionImageThumbnail, {
        url,
        alt: "Bar chart of household spending",
      }),
    );

    assert.match(markup, /<button[^>]*type="button"/);
    assert.match(markup, /aria-label="Phóng to ảnh câu hỏi"/);
    assert.match(markup, /cursor-zoom-in/);
    assert.match(markup, /<img[^>]*loading="lazy"/);
    assert.match(markup, /<img[^>]*decoding="async"/);
    assert.ok(markup.includes(url));
    assert.ok(markup.includes('alt="Bar chart of household spending"'));
  });

  it("renders a muted dash and no img when url is missing, empty, or non-http(s)", () => {
    for (const url of [undefined, null, "", "   ", "javascript:alert(1)"]) {
      const markup = renderToStaticMarkup(
        React.createElement(AdminQuestionImageThumbnail, {
          url,
          alt: "No image question",
        }),
      );
      assert.match(markup, />—</);
      assert.doesNotMatch(markup, /<img/);
      assert.doesNotMatch(markup, /<button/);
    }
  });
});
