import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import vm from "node:vm";

const ORIGIN = "https://app.example.test";
const ENTRY = `${ORIGIN}/assets/index-old.js`;
const STYLES = `${ORIGIN}/assets/index-old.css`;
const COUNT = "wb_entry_reloads";
const INDEX_HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const GA_OFF = `ga-disable-${/gtag\/js\?id=(G-\w+)/.exec(INDEX_HTML)![1]!}`;

type Listener = (event: { target: unknown }) => void;

class FakeElement {
  style = { cssText: "" };
  textContent = "";
  children: FakeElement[] = [];
  listeners: Record<string, () => void> = {};
  attributes: Record<string, string> = {};
  constructor(readonly tagName: string) {}
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  appendChild(child: FakeElement) {
    this.children.push(child);
    return child;
  }
  addEventListener(type: string, listener: () => void) {
    this.listeners[type] = listener;
  }
  all(): FakeElement[] {
    return [this, ...this.children.flatMap((child) => child.all())];
  }
}

/** What survives a reload of the same tab. */
interface Tab {
  session: Map<string, string>;
  local: Map<string, string>;
  isStorageBlocked?: boolean;
}

const newTab = (over: Partial<Tab> = {}): Tab => ({ session: new Map(), local: new Map(), ...over });

/** Runs the inline scripts of the real index.html, then plays the part of the browser. */
function openPage(address: string, tab: Tab = newTab()) {
  let location = new URL(address, ORIGIN);
  const listeners: Record<string, Listener[]> = {};
  const timers: Array<{ run: () => void; delay: number }> = [];
  const hookedMoves: string[] = [];
  const reloads: string[] = [];
  const body = new FakeElement("BODY");

  const readStorage = (items: Map<string, string>) => {
    if (tab.isStorageBlocked) throw new Error("SecurityError");
    return {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: unknown) => void items.set(key, String(value)),
      removeItem: (key: string) => void items.delete(key),
    };
  };
  const currentAddress = () => location.pathname + location.search + location.hash;
  class FakeHistory {
    state = null;
    pushState(_state: unknown, _title: string, url?: string | null) {
      if (url != null) location = new URL(url, location);
    }
    replaceState(_state: unknown, _title: string, url?: string | null) {
      if (url != null) location = new URL(url, location);
    }
  }
  const page = {
    document: {
      title: "WriteBuddy",
      body,
      documentElement: { classList: { add() {} }, style: {} },
      createElement: (tag: string) => new FakeElement(tag.toUpperCase()),
    },
    URL,
    History: FakeHistory,
    history: new FakeHistory(),
    matchMedia: () => ({ matches: false }),
    setTimeout: (run: () => void, delay: number) => timers.push({ run, delay }),
    addEventListener: (type: string, listener: Listener) => void (listeners[type] ??= []).push(listener),
    removeEventListener: (type: string, listener: Listener) => {
      listeners[type] = (listeners[type] ?? []).filter((item) => item !== listener);
    },
    get location() {
      const { origin, pathname, search, hash, href } = location;
      return { origin, pathname, search, hash, href, reload: () => void reloads.push(currentAddress()) };
    },
    get sessionStorage() {
      return readStorage(tab.session);
    },
    get localStorage() {
      return readStorage(tab.local);
    },
  } as Record<string, unknown> & { dataLayer: unknown[]; history: FakeHistory };
  page.window = page;
  vm.createContext(page);
  for (const [, source] of INDEX_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(source!, page);

  // gtag.js adds hooks of its own, which would report the address they are given.
  const move = page.history.replaceState;
  page.history.replaceState = function (state, title, url) {
    hookedMoves.push(String(url));
    return move.call(this, state, title, url);
  };

  const fire = (type: string, target: unknown) => {
    for (const listener of [...(listeners[type] ?? [])]) listener({ target });
  };
  return {
    reloads,
    timers,
    hookedMoves,
    address: currentAddress,
    fail: (target: Record<string, unknown>) => fire("error", target),
    failEntry: (src = ENTRY) => fire("error", { tagName: "SCRIPT", type: "module", src }),
    failStyles: () => fire("error", { tagName: "LINK", rel: "stylesheet", href: STYLES }),
    failLaterFile: () => fire("vite:preloadError", page),
    load: () => fire("load", page),
    message: () => body.children[0],
    runTimers: () => {
      for (const { run } of timers.splice(0)) run();
    },
    text: () => body.all().map((element) => element.textContent).filter(Boolean),
    clickReload: () => body.all().find(({ tagName }) => tagName === "BUTTON")!.listeners.click!(),
    /** gtag.js may arrive late: it then runs everything queued so far. */
    isAnalyticsOffAfterQueue: () => {
      for (const item of page.dataLayer.splice(0)) if (typeof item === "function") item();
      return page[GA_OFF] === true;
    },
  };
}

/** Opens the page again and again without its main file, until it stops reloading by itself. */
function failUntilMessage(address: string, tab: Tab) {
  for (let opened = 1; opened <= 10; opened += 1) {
    const page = openPage(address, tab);
    page.failEntry();
    page.load();
    page.runTimers();
    if (page.reloads.length === 0) return { page, opened };
  }
  throw new Error("The page never stops reloading.");
}

describe("a page whose main file is missing", () => {
  it("reloads by itself after a short wait", () => {
    const page = openPage("/sign-in?returnUrl=%2Fquestions");
    page.failEntry();

    assert.deepEqual(page.reloads, []);
    assert.equal(page.timers.length, 1);
    page.runTimers();
    assert.deepEqual(page.reloads, ["/sign-in?returnUrl=%2Fquestions"]);
    assert.deepEqual(page.text(), []);
  });

  it("waits longer each time, then shows a reload button instead", () => {
    const tab = newTab();
    const delays: number[] = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const page = openPage("/", tab);
      page.failEntry();
      page.load();
      delays.push(page.timers[0]!.delay);
    }
    assert.ok(delays[0]! < delays[1]! && delays[1]! < delays[2]!, String(delays));
    assert.ok(delays[0]! + delays[1]! + delays[2]! <= 7000, String(delays));

    const { page, opened } = failUntilMessage("/", tab);
    assert.equal(opened, 1);
    assert.equal(page.text().at(-1), "Tải lại");
  });

  it("starts over when the button is pressed", () => {
    const tab = newTab();
    const { page } = failUntilMessage("/", tab);
    page.clickReload();

    assert.equal(page.reloads.length, 1);
    assert.equal(tab.session.has(COUNT), false);
  });

  it("starts over after a page that loads", () => {
    const tab = newTab();
    const failed = openPage("/", tab);
    failed.failEntry();
    failed.load();
    assert.equal(tab.session.get(COUNT), "1");

    openPage("/", tab).load();
    assert.equal(tab.session.has(COUNT), false);
  });

  it("shows the button at once when the browser blocks storage, as it could reload for ever", () => {
    const page = openPage("/", newTab({ isStorageBlocked: true }));
    page.failEntry();
    page.load();

    assert.equal(page.timers.length, 0);
    assert.equal(page.text().at(-1), "Tải lại");
    page.clickReload();
    assert.equal(page.reloads.length, 1);
  });

  it("does not reload on a count it cannot read", () => {
    const page = openPage("/", newTab({ session: new Map([[COUNT, "x"]]) }));
    page.failEntry();

    assert.equal(page.timers.length, 0);
    assert.equal(page.text().at(-1), "Tải lại");
  });

  it("speaks the language the learner chose", () => {
    const english = failUntilMessage("/", newTab({ local: new Map([["locale", "en"]]) })).page;
    assert.equal(english.text().at(-1), "Refresh");
    // <html lang> is Vietnamese until the app starts, so a screen reader needs to be told.
    assert.deepEqual(english.message()?.attributes, { role: "alert", lang: "en" });
    assert.equal(failUntilMessage("/", newTab()).page.message()?.attributes.lang, "vi");
  });

  it("reloads once for several failures on one page", () => {
    const page = openPage("/");
    page.failEntry();
    page.failEntry();
    page.failStyles();
    page.runTimers();
    assert.equal(page.reloads.length, 1);
  });

  it("leaves other files, and pages that have started, to the app", () => {
    const page = openPage("/");
    page.failEntry("https://www.googletagmanager.com/assets/js");
    page.fail({ tagName: "SCRIPT", type: "", src: ENTRY });
    page.fail({ tagName: "LINK", rel: "modulepreload", href: `${ORIGIN}/assets/_app-old.js` });
    page.fail({ tagName: "IMG", src: `${ORIGIN}/assets/logo.png` });
    page.fail({});
    page.load();
    page.failEntry();

    assert.equal(page.timers.length + page.reloads.length + page.text().length, 0);
  });
});

describe("a page opened with a one-time code", () => {
  for (const address of ["/reset-password?token=one-time", "/sso-callback#ott=one-time&nonce=n"]) {
    const path = address.split(/[?#]/)[0];

    it(`keeps the code of ${path} for every way to reload, and out of analytics`, () => {
      const page = openPage(address);
      assert.equal(page.address(), path);

      page.failEntry();
      // Before the wait is over, as the learner may reload by hand.
      assert.equal(page.address(), address);
      assert.deepEqual(page.hookedMoves, []);
      assert.equal(page.isAnalyticsOffAfterQueue(), true);

      page.runTimers();
      assert.deepEqual(page.reloads, [address]);

      const last = failUntilMessage(address, newTab()).page;
      last.clickReload();
      assert.deepEqual(last.reloads, [address]);
    });
  }

  it("keeps the code when the router reloads for a later file", () => {
    const page = openPage("/reset-password?token=one-time");
    page.load();
    page.failLaterFile();

    assert.equal(page.address(), "/reset-password?token=one-time");
    assert.deepEqual(page.hookedMoves, []);
    assert.equal(page.isAnalyticsOffAfterQueue(), true);
  });

  it("does not reload for missing styles, as the app may be using the code", () => {
    const page = openPage("/sso-callback#ott=one-time");
    page.failStyles();
    page.load();
    page.runTimers();

    assert.deepEqual(page.reloads, []);
    assert.equal(page.address(), "/sso-callback");
  });
});

describe("a page whose styles are missing", () => {
  it("reloads once, at once, and then stays usable without them", () => {
    const tab = newTab();
    const first = openPage("/", tab);
    first.failStyles();
    assert.equal(first.reloads.length, 1);
    first.load();

    const second = openPage("/", tab);
    second.failStyles();
    second.load();
    second.runTimers();
    assert.equal(second.reloads.length, 0);
    assert.deepEqual(second.text(), []);
  });
});
