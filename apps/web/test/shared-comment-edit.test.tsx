import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import type { ShareComment } from "@writebuddy/contracts";
import { findNode, installClientDom, propsOf, textOf } from "./client-dom.ts";
import { settle } from "./settle.ts";

installClientDom("https://app.example.test/");

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const { SharedCommentsSection } = await import("../src/app/components/shared-comments-section.tsx");
const { createTestI18n } = await import("./render-under-root.tsx");

const comment = (id: string, content: string): ShareComment => ({
  id,
  content,
  identityMode: "anonymous",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  isMine: true,
});

const page = (items: ShareComment[]) =>
  Response.json({ items, total: items.length, page: 1, limit: 20, totalPages: 1 });
const oldPage = () => page([comment("a", "Old words"), comment("b", "Other words")]);

type Pending = (response: Response) => void;

/** What the first comment's row showed after one commit. */
type Frame = { isEditing: boolean; text: string };

const SAVE_FAILED = /Could not save comment/;

let unmount = () => {};

async function openComments() {
  const lists: Pending[] = [];
  const saves: Pending[] = [];
  mock.method(globalThis, "fetch", (_url: unknown, init?: RequestInit) =>
    new Promise<Response>((resolve) => (init?.method === "PATCH" ? saves : lists).push(resolve)));

  const container = document.createElement("div");
  const frames: Frame[] = [];
  const rows = () => {
    const found: Node[] = [];
    findNode(container, (node) => {
      if (node.nodeName === "LI") found.push(node);
      return false;
    });
    return found;
  };
  const isEditing = (row: Node) => Boolean(findNode(row, (node) => node.nodeName === "TEXTAREA"));
  const record = () => {
    const [row] = rows();
    if (row) frames.push({ isEditing: isEditing(row), text: textOf(row) });
  };

  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } });
  const reactRoot = createRoot(container);
  unmount = () => {
    reactRoot.unmount();
    queryClient.clear();
    // With no `gcTime`, a save left unanswered would reschedule its own cleanup for ever.
    for (const answer of saves) answer(Response.json({}, { status: 500 }));
  };
  reactRoot.render(
    <I18nextProvider i18n={await createTestI18n("en")}>
      <QueryClientProvider client={queryClient}>
        <React.Profiler id="comments" onRender={record}>
          <SharedCommentsSection shareToken="token" canComment={false} />
        </React.Profiler>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  await settle();
  lists[0](oldPage());
  await settle();

  const button = (row: number, label: string) => {
    const found = findNode(rows()[row], (node) => node.nodeName === "BUTTON" && textOf(node) === label);
    assert.ok(found, `no ${label} button in row ${row}`);
    return found;
  };
  const press = async (row: number, label: string) => {
    propsOf(button(row, label)).onClick();
    await settle();
  };

  const editor = (row: number) => {
    const found = findNode(rows()[row], (node) => node.nodeName === "TEXTAREA");
    assert.ok(found, `no editor in row ${row}`);
    return propsOf(found);
  };

  return {
    lists,
    frames,
    queryClient,
    press,
    isLocked: (row: number) => Boolean(editor(row).disabled),
    editorText: (row: number) => editor(row).value,
    isEditing: (row: number) => isEditing(rows()[row]),
    pageText: () => textOf(container),
    rowText: (row: number) => textOf(rows()[row]),
    /** Opens the first comment's editor, types `content` and presses Save. */
    save: async (content: string) => {
      await press(0, "Edit");
      editor(0).onChange({ target: { value: content } });
      await settle();
      await press(0, "Save");
    },
    confirmSave: async (content: string) => {
      saves[0](Response.json(comment("a", content)));
      await settle();
    },
    failSave: async () => {
      saves[0](Response.json({}, { status: 500 }));
      await settle();
    },
  };
}

/** Every commit after the editor closed for good shows the new text. */
function assertNeverShowsOldText(frames: Frame[]) {
  const closed = frames.slice(frames.findLastIndex((frame) => frame.isEditing) + 1);
  assert.ok(closed.length > 0, "the editor never closed");
  for (const frame of closed) {
    assert.match(frame.text, /New words/);
    assert.doesNotMatch(frame.text, /Old words/);
  }
}

describe("editing a shared comment", () => {
  afterEach(() => {
    unmount();
    mock.restoreAll();
  });

  it("shows the saved text while the list is still reloading", async () => {
    const app = await openComments();
    await app.save("New words");
    await app.confirmSave("New words");

    assert.equal(app.isEditing(0), false);
    assert.equal(app.lists.length, 2, "the list is reloaded");
    assertNeverShowsOldText(app.frames);
  });

  it("keeps the saved text when reloading the list fails", async () => {
    const app = await openComments();
    await app.save("New words");
    await app.confirmSave("New words");
    app.lists[1](Response.json({}, { status: 500 }));
    await settle();

    assert.match(app.rowText(0), /New words/);
    assertNeverShowsOldText(app.frames);
  });

  it("ignores a list request that was sent before the save", async () => {
    const app = await openComments();
    await app.save("New words");
    void app.queryClient.refetchQueries({ queryKey: ["shared-comments", "token"] });
    await settle();
    await app.confirmSave("New words");
    app.lists[1](oldPage());
    await settle();

    assert.match(app.rowText(0), /New words/);
    assertNeverShowsOldText(app.frames);
  });

  it("leaves open the editor of another comment opened while saving", async () => {
    const app = await openComments();
    await app.save("New words");
    await app.press(1, "Edit");
    await app.confirmSave("New words");

    assert.equal(app.isEditing(1), true);
    assert.match(app.rowText(0), /New words/);
  });

  it("locks the editor while its text is being saved", async () => {
    const app = await openComments();
    await app.save("New words");

    assert.equal(app.isLocked(0), true);
  });

  it("unlocks the editor with the typed text when saving fails", async () => {
    const app = await openComments();
    await app.save("New words");
    await app.failSave();

    assert.equal(app.isLocked(0), false);
    assert.equal(app.editorText(0), "New words");
  });

  it("keeps the editor locked when it is cancelled and opened again while saving", async () => {
    const app = await openComments();
    await app.save("New words");
    await app.press(0, "Cancel");
    await app.press(0, "Edit");

    assert.equal(app.isLocked(0), true);
  });

  it("locks only the comment being saved, even after cancelling another edit", async () => {
    const app = await openComments();
    await app.save("New words");
    await app.press(1, "Edit");
    assert.equal(app.isLocked(1), false);

    await app.press(1, "Cancel");
    await app.press(0, "Edit");
    assert.equal(app.isLocked(0), true);
  });

  it("reports a failed save even after its editor was cancelled", async () => {
    const app = await openComments();
    await app.save("New words");
    await app.press(0, "Cancel");
    await app.failSave();

    assert.match(app.pageText(), SAVE_FAILED);
  });

  it("clears the failure when the edit is cancelled", async () => {
    const app = await openComments();
    await app.save("New words");
    await app.failSave();
    assert.match(app.pageText(), SAVE_FAILED);

    await app.press(0, "Cancel");
    assert.doesNotMatch(app.pageText(), SAVE_FAILED);
  });

  it("lets the comment be edited again while the list is still reloading", async () => {
    const app = await openComments();
    await app.save("New words");
    await app.confirmSave("New words");
    await app.press(0, "Edit");

    assert.equal(app.lists.length, 2, "the list is still reloading");
    assert.equal(app.isLocked(0), false);
  });
});
