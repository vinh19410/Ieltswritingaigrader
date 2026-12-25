import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { installClientDom, textOf } from "./client-dom.ts";
import { settle } from "./settle.ts";

installClientDom("https://app.example.test/");

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { I18nextProvider } = await import("react-i18next");
const alertDialog = await import("../src/app/components/ui/alert-dialog.tsx");
const dialog = await import("../src/app/components/ui/dialog.tsx");
const sheet = await import("../src/app/components/ui/sheet.tsx");
const { createTestI18n } = await import("./render-under-root.tsx");

const i18n = await createTestI18n("en");

describe("overlays", () => {
  let reactRoot: ReturnType<typeof createRoot>;
  beforeEach(() => mock.method(console, "error", () => {}));
  afterEach(() => {
    reactRoot.unmount();
    mock.restoreAll();
  });

  // One test for all: React gives this warning once, so a second test would miss it.
  it("open without a warning about refs", async () => {
    reactRoot = createRoot(document.createElement("div"));
    for (const [name, view] of Object.entries({
      "alert dialog": (
        <alertDialog.AlertDialog open>
          <alertDialog.AlertDialogContent>
            <alertDialog.AlertDialogTitle>Title</alertDialog.AlertDialogTitle>
          </alertDialog.AlertDialogContent>
        </alertDialog.AlertDialog>
      ),
      dialog: <dialog.Dialog open><dialog.DialogContent><dialog.DialogTitle>Title</dialog.DialogTitle></dialog.DialogContent></dialog.Dialog>,
      sheet: <sheet.Sheet open><sheet.SheetContent><sheet.SheetTitle>Title</sheet.SheetTitle></sheet.SheetContent></sheet.Sheet>,
    })) {
      reactRoot.render(<I18nextProvider key={name} i18n={i18n}>{view}</I18nextProvider>);
      await settle();
      assert.match(textOf(document.body), /Title/, `the ${name} did not open`);
      const errors = (console.error as unknown as { mock: { calls: { arguments: unknown[] }[] } }).mock.calls;
      assert.deepEqual(errors.map((call) => String(call.arguments[0])).filter((text) => /refs/.test(text)), [], name);
    }
  });
});
