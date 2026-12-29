import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  EMPTY_QUESTION_FORM_VALUES,
  QuestionImagePreview,
  validateAdminQuestionImageFile,
} from "./admin-question-form-fields";
import { toUpdatePayload } from "./admin-question-form-dialog";

(globalThis as { React?: typeof React }).React = React;

function renderPreview(
  props: Partial<React.ComponentProps<typeof QuestionImagePreview>> = {},
): string {
  return renderToStaticMarkup(
    React.createElement(QuestionImagePreview, {
      url: "https://r2.example.com/writing-questions/a.png",
      showImage: true,
      failed: false,
      onError: () => undefined,
      onCopyUrl: () => undefined,
      onUploadFile: () => undefined,
      ...props,
    }),
  );
}

describe("validateAdminQuestionImageFile", () => {
  it("rejects non-whitelist mime", () => {
    const file = new File([new Uint8Array([1])], "x.gif", { type: "image/gif" });
    assert.equal(validateAdminQuestionImageFile(file), "Định dạng file không hỗ trợ");
  });

  it("rejects oversize files with Vietnamese message", () => {
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.png", {
      type: "image/png",
    });
    assert.equal(validateAdminQuestionImageFile(big), "File phải nhỏ hơn 10MB");
  });

  it("accepts png under 10MB", () => {
    const file = new File([new Uint8Array([1, 2, 3])], "ok.png", { type: "image/png" });
    assert.equal(validateAdminQuestionImageFile(file), null);
  });
});

describe("toUpdatePayload image fields", () => {
  const values = {
    ...EMPTY_QUESTION_FORM_VALUES,
    title: "T",
    prompt: "P",
    imageUrl: "https://r2.example.com/writing-questions/a.png",
  };

  it("leaves the image out when none was uploaded, so an old form cannot put a replaced image back", () => {
    const body = toUpdatePayload(values);
    assert.equal(Object.hasOwn(body, "imageUrl"), false);
    assert.equal(Object.hasOwn(body, "sourceImageUrl"), false);
  });

  it("sends the new image and sourceImageUrl: null after a manual upload", () => {
    const body = toUpdatePayload(values, { didManualUpload: true });
    assert.equal(body.imageUrl, values.imageUrl);
    assert.equal(body.sourceImageUrl, null);
  });
});

describe("QuestionImagePreview markup", () => {
  it("renders copy + upload actions and no text Image URL field", () => {
    const markup = renderPreview();
    assert.match(markup, /aria-label="Copy Image URL"/);
    assert.match(markup, /Tải ảnh khác lên/);
    // No free-text Image URL input field (label text input would include <label>...Image URL)
    assert.doesNotMatch(markup, /<label[^>]*>Image URL<\/label>/i);
    assert.doesNotMatch(markup, /placeholder="https:\/\/\.\.\."/);
    assert.match(markup, /type="file"/);
    assert.match(markup, /accept="image\/png,image\/jpeg,image\/webp"/);
  });

  it("disables copy when url is empty", () => {
    const markup = renderPreview({ url: "", showImage: false });
    assert.match(markup, /aria-label="Copy Image URL"/);
    assert.match(markup, /disabled/);
  });

  it("appends cache-bust query when previewVersion is set", () => {
    const markup = renderPreview({ previewVersion: 12345 });
    assert.match(markup, /v=12345/);
  });

  it("shows remove-watermark only when questionId is present", () => {
    const withoutId = renderPreview();
    assert.doesNotMatch(withoutId, /Xóa watermark/);

    const withId = renderPreview({
      questionId: "507f1f77bcf86cd799439011",
      onRemoveWatermark: () => undefined,
    });
    assert.match(withId, /Xóa watermark &amp; upload lại R2|Xóa watermark/);
  });

  it("disables remove-watermark when removeWatermarkDisabled is true (post-upload gate)", () => {
    const markup = renderPreview({
      questionId: "507f1f77bcf86cd799439011",
      onRemoveWatermark: () => undefined,
      removeWatermarkDisabled: true,
    });
    // The remove-watermark button is the last outline button; disabled attrs appear.
    assert.match(markup, /Xóa watermark/);
    assert.match(markup, /disabled/);
  });

  it("wraps the preview image in a click-to-zoom button when loaded", () => {
    const markup = renderPreview();
    assert.match(markup, /<button[^>]*type="button"[^>]*aria-label="Phóng to ảnh câu hỏi"/);
    assert.match(markup, /cursor-zoom-in/);
    assert.match(markup, /<img[^>]*src="https:\/\/r2\.example\.com\/writing-questions\/a\.png"/);
  });

  it("renders new-tab fallback link with noreferrer noopener when image fails to load", () => {
    const markup = renderPreview({ failed: true });
    assert.match(markup, /Ảnh không tải được/);
    assert.match(markup, /Mở ảnh trong tab mới/);
    assert.match(
      markup,
      /<a[^>]*href="https:\/\/r2\.example\.com\/writing-questions\/a\.png"[^>]*target="_blank"[^>]*rel="noreferrer noopener"/,
    );
    assert.doesNotMatch(markup, /<img/);
  });
});
