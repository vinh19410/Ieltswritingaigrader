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

const posted: ShareComment = {
  id: "new",
  content: "First words",
  identityMode: "anonymous",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  isMine: true,
};

const page = (items: ShareComment[]) =>
  Response.json({ items, total: items.length, page: 1, limit: 20, totalPages: 1 });

type Pending = (response: Response) => void;

const POST_FAILED = /Could not save comment/;

let unmount = () => {};

/** The page before anyone commented, so its only text box is the one for a new comment. */
async function openNewComment() {
  const lists: Pending[] = [];
  const posts: Pending[] = [];
  const sent: string[] = [];
  mock.method(globalThis, "fetch", (_url: unknown, init?: RequestInit) =>
    new Promise<Response>((resolve) => {
      if (init?.method !== "POST") return void lists.push(resolve);
      posts.push(resolve);
      sent.push(JSON.parse(String(init.body)).content);
    }));

  const container = document.createElement("div");
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } });
  const reactRoot = createRoot(container);
  unmount = () => {
    reactRoot.unmount();
    queryClient.clear();
    // With no `gcTime`, a request left unanswered would reschedule its own cleanup for ever.
    for (const answer of posts) answer(Response.json({}, { status: 500 }));
  };
  reactRoot.render(
    <I18nextProvider i18n={await createTestI18n("en")}>
      <QueryClientProvider client={queryClient}>
        <SharedCommentsSection shareToken="token" canComment />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  await settle();
  lists[0](page([]));
  await settle();

  const element = (name: string, label = "") => {
    const found = findNode(container, (node) => node.nodeName === name && textOf(node).includes(label));
    assert.ok(found, `no ${label || name}`);
    return propsOf(found);
  };
  const box = () => element("TEXTAREA");
  const postButton = () => element("BUTTON", "Post comment");
  const type = async (content: string) => {
    box().onChange({ target: { value: content } });
    await settle();
  };

  return {
    lists,
    sent,
    isLocked: () => Boolean(box().disabled),
    text: () => box().value,
    pageText: () => textOf(container),
    /** Types `content` and presses Post. */
    post: async (content: string) => {
      await type(content);
      assert.equal(Boolean(postButton().disabled), false, "the comment can be posted");
      postButton().onClick();
      await settle();
    },
    confirmPost: async () => {
      posts[0](Response.json(posted));
      await settle();
    },
    failPost: async () => {
      posts[0](Response.json({}, { status: 500 }));
      await settle();
    },
  };
}

describe("writing a new shared comment", () => {
  afterEach(() => {
    unmount();
    mock.restoreAll();
  });

  it("locks the box while the comment is being posted", async () => {
    const app = await openNewComment();
    assert.equal(app.isLocked(), false);
    await app.post("First words");

    assert.equal(app.isLocked(), true);
  });

  it("unlocks the box with the typed text when posting fails", async () => {
    const app = await openNewComment();
    await app.post("First words");
    await app.failPost();

    assert.equal(app.isLocked(), false);
    assert.equal(app.text(), "First words");
    assert.match(app.pageText(), POST_FAILED);
  });

  it("empties and unlocks the box while the list is still reloading", async () => {
    const app = await openNewComment();
    await app.post("First words");
    await app.confirmPost();

    assert.equal(app.lists.length, 2, "the list is still reloading");
    assert.equal(app.text(), "");
    assert.equal(app.isLocked(), false);
  });

  it("posts the next comment while the list is still reloading", async () => {
    const app = await openNewComment();
    await app.post("First words");
    await app.confirmPost();
    await app.post("Second words");
    assert.deepEqual(app.sent, ["First words", "Second words"]);

    app.lists[1](page([posted]));
    await settle();
    assert.equal(app.text(), "Second words");
    assert.match(app.pageText(), /First words/);
  });
});
