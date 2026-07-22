import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  collectLinkedStylesheetCss,
  injectLinkedStylesheetCss,
} from "../src/app/components/grading-result-pdf-capture-styles.ts";

describe("PDF capture stylesheet cloning", () => {
  it("serializes linked stylesheet rules and ignores inline or inaccessible sheets", () => {
    const inaccessibleSheet = {
      href: "https://cdn.example.com/external.css",
      get cssRules(): never {
        throw new DOMException("Blocked", "SecurityError");
      },
    };

    const css = collectLinkedStylesheetCss([
      { href: null, cssRules: [{ cssText: ".inline { color: red; }" }] },
      {
        href: "https://writebuddy.io.vn/assets/index.css",
        cssRules: [
          { cssText: ".flex { display: flex; }" },
          { cssText: ".rounded-2xl { border-radius: 1rem; }" },
        ],
      },
      inaccessibleSheet,
    ]);

    assert.equal(
      css,
      ".flex { display: flex; }\n.rounded-2xl { border-radius: 1rem; }",
    );
  });

  it("injects serialized production CSS into the cloned document", () => {
    const appended: Array<{ textContent: string | null; attributes: Record<string, string> }> = [];
    const clonedDocument = {
      head: {
        appendChild(node: { textContent: string | null; attributes: Record<string, string> }) {
          appended.push(node);
        },
      },
      createElement() {
        return {
          textContent: null as string | null,
          attributes: {} as Record<string, string>,
          setAttribute(name: string, value: string) {
            this.attributes[name] = value;
          },
        };
      },
    };

    injectLinkedStylesheetCss(
      clonedDocument as unknown as Document,
      ".flex { display: flex; }",
    );

    assert.equal(appended.length, 1);
    assert.equal(appended[0]?.textContent, ".flex { display: flex; }");
    assert.equal(appended[0]?.attributes["data-grading-pdf-capture-styles"], "true");
  });
});
