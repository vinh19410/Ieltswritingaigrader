import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, it } from "node:test";
import vm from "node:vm";
import { startFacebookPixel } from "../src/app/facebook-pixel.ts";
import { maskSharedAnalyticsPath, scrubSharedTokenFromSentryEvent } from "../src/app/shared-analytics-hygiene.ts";

const ORIGIN = "https://app.example.test";
const CODE = "s3cretShareCode";
const SHARED_RETURN = `returnUrl=%2Fshared%2F${CODE}`;
const INDEX_HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");

type GaEvent = { name: string; params: Record<string, string> };

/** Runs the inline scripts of the real index.html, then plays the part of gtag.js. */
function openPage(address: string) {
  let location = new URL(address, ORIGIN);
  const popstateListeners: Array<() => void> = [];
  const move = (_state: unknown, _title: string, url?: string | null) => {
    if (url != null) location = new URL(url, location);
  };
  const page = {
    document: { title: "WriteBuddy" },
    URL,
    URLSearchParams,
    history: { state: null, pushState: move, replaceState: move },
    addEventListener: (type: string, listener: () => void) => {
      if (type === "popstate") popstateListeners.push(listener);
    },
    get location() {
      return location;
    },
  } as Record<string, unknown> & { dataLayer: Array<ArrayLike<unknown> | (() => void)>; history: History };
  page.window = page;
  vm.createContext(page);
  for (const [, source] of INDEX_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(source!, page);

  const gaId = /gtag\/js\?id=(G-\w+)/.exec(INDEX_HTML)![1]!;
  const isOff = () => page[`ga-disable-${gaId}`] === true;
  const events: GaEvent[] = [];
  let common: Record<string, string> = {};
  /** gtag.js handles the queue in order; functions in it are called. */
  const flush = () => {
    for (const item of page.dataLayer.splice(0)) {
      if (typeof item === "function") {
        item();
        continue;
      }
      const [command, name, params] = Array.from(item) as [string, string, Record<string, string>];
      if (command === "set") common = { ...common, ...(name as unknown as Record<string, string>) };
      if (command === "event" && !isOff()) events.push({ name, params: { ...common, ...params } });
    }
  };
  flush();
  return {
    events,
    /** Whether the events that gtag.js sends on its own, with the raw address, would go out. */
    sendsOwnEvents: () => {
      flush();
      return !isOff();
    },
    push: (url: string) => {
      page.history.pushState(null, "", url);
      flush();
    },
    back: (url: string) => {
      location = new URL(url, location);
      for (const listener of popstateListeners) listener();
      flush();
    },
  };
}

describe("page address sent to Google Analytics", () => {
  for (const path of ["/sign-in", "/sign-up", "/onboarding"]) {
    it(`leaves the share code out when ${path} is opened with a return address`, () => {
      const page = openPage(`${path}?${SHARED_RETURN}`);

      assert.equal(page.events.length, 1);
      assert.equal(page.events[0]?.params.page_path, path);
      assert.equal(page.events[0]?.params.page_location, `${ORIGIN}${path}`);
      assert.equal(page.sendsOwnEvents(), false);
    });
  }

  it("keeps the other parameters", () => {
    const page = openPage("/sign-in?utm_source=mail&returnUrl=%2Fquestions&maintenance_bypass=key");

    assert.equal(page.events[0]?.params.page_path, "/sign-in?utm_source=mail");
    assert.equal(page.events[0]?.params.page_location, `${ORIGIN}/sign-in?utm_source=mail`);
  });

  it("stops the events of gtag.js as soon as the address gets a share code", () => {
    for (const address of [
      `/shared/${CODE}`,
      `/sign-in?${SHARED_RETURN}`,
      `/sign-in?returnUrl=%2Fsign-up%3FreturnUrl%3D%252Fshared%252F${CODE}`,
    ]) {
      assert.equal(openPage(address).sendsOwnEvents(), false, address);

      const page = openPage("/questions");
      assert.equal(page.sendsOwnEvents(), true);
      page.push(address);
      assert.equal(page.sendsOwnEvents(), false, address);
      page.push("/questions");
      // gtag.js would still send the previous address as the referrer.
      assert.equal(page.sendsOwnEvents(), false, address);
    }
  });

  it("reports each next page itself once those events are off", () => {
    const page = openPage(`/shared/${CODE}`);
    assert.deepEqual(page.events, []);

    page.push(`/sign-in?${SHARED_RETURN}`);
    page.push(`/shared/${CODE}`);
    page.push("/questions?tab=custom");
    page.push("/questions?tab=custom");
    page.back("/pricing");

    assert.deepEqual(page.events.map(({ params }) => [params.page_path, params.page_referrer]), [
      ["/sign-in", `${ORIGIN}/shared/:shareToken`],
      ["/questions?tab=custom", `${ORIGIN}/shared/:shareToken`],
      ["/pricing", `${ORIGIN}/questions?tab=custom`],
    ]);
    assert.equal(JSON.stringify(page.events).includes(CODE), false);
  });

  it("takes a shared page for one however its address is capitalised", () => {
    const opened = openPage(`/SHARED/${CODE}`);
    // The app reports it itself.
    assert.deepEqual(opened.events, []);
    assert.equal(opened.sendsOwnEvents(), false);
    opened.push("/pricing");
    assert.deepEqual(opened.events.map(({ params }) => [params.page_path, params.page_referrer]), [
      ["/pricing", `${ORIGIN}/SHARED/:shareToken`],
    ]);

    const moved = openPage("/questions");
    moved.push(`/Shared/${CODE}`);
    assert.deepEqual(moved.events.map(({ params }) => params.page_path), ["/questions"]);
    assert.equal(moved.sendsOwnEvents(), false);
  });

  it("leaves ordinary pages to gtag.js", () => {
    const page = openPage("/questions?tab=custom");
    page.push("/pricing");
    page.back("/questions?tab=custom");

    assert.deepEqual(page.events.map(({ params }) => params.page_path), ["/questions?tab=custom"]);
    assert.equal(page.sendsOwnEvents(), true);
  });

  it("loads gtag.js after the script that watches the address", () => {
    assert.ok(INDEX_HTML.indexOf("googletagmanager.com/gtag/js") > INDEX_HTML.indexOf("send_page_view: false"));
  });
});

describe("page address sent to Sentry", () => {
  it("masks a share code inside a return address, however often it is encoded", () => {
    const nested = `/sign-in?returnUrl=%2Fsign-up%3FreturnUrl%3D%252Fshared%252F${CODE}&x=1`;
    const event = scrubSharedTokenFromSentryEvent({
      message: `Failed at ${ORIGIN}/sign-in?${SHARED_RETURN}`,
      request: {
        url: `${ORIGIN}/sign-in?${SHARED_RETURN}`,
        headers: { Referer: `${ORIGIN}/sign-up?${SHARED_RETURN}` },
      },
      transaction: `/onboarding?${SHARED_RETURN}`,
      exception: {
        values: [{
          value: `Cannot open /shared/${CODE}`,
          stacktrace: { frames: [{ filename: `${ORIGIN}/sign-in?${SHARED_RETURN}`, lineno: 3 }] },
        }],
      },
      breadcrumbs: [
        { data: { from: `/shared/${CODE}`, to: `/sign-in?${SHARED_RETURN}` } },
        { message: nested, data: { url: nested } },
      ],
    });

    assert.equal(JSON.stringify(event).includes(CODE), false);
    assert.equal(event.breadcrumbs?.[0]?.data?.to, "/sign-in?returnUrl=%2Fshared%2F:shareToken");
    assert.equal(
      event.breadcrumbs?.[1]?.message,
      "/sign-in?returnUrl=%2Fsign-up%3FreturnUrl%3D%252Fshared%252F:shareToken&x=1",
    );
  });

  it("masks a share code however the address is capitalised", () => {
    const event = scrubSharedTokenFromSentryEvent({
      request: { url: `${ORIGIN}/SHARED/${CODE}` },
      message: `GET /api/Shared-Submissions/${CODE} failed`,
    });
    assert.equal(event.request.url, `${ORIGIN}/SHARED/:shareToken`);
    assert.equal(event.message, "GET /api/Shared-Submissions/:shareToken failed");
  });

  it("keeps an ordinary return address", () => {
    const event = scrubSharedTokenFromSentryEvent({
      breadcrumbs: [{ data: { to: "/sign-in?returnUrl=%2Fquestions" } }],
    });
    assert.equal(event.breadcrumbs?.[0]?.data?.to, "/sign-in?returnUrl=%2Fquestions");
  });
});

describe("an error sent to Sentry", () => {
  const url = `${ORIGIN}/shared/${CODE}`;
  const createEvent = () => ({
    message: `Failed at ${url}`,
    request: { url, headers: { Referer: url } },
    exception: { values: [{ value: `Cannot open ${url}`, stacktrace: { frames: [{ filename: url, lineno: 3 }] } }] },
    extra: { page: { urls: [url] } },
    tags: { page: url },
    contexts: { page: { url } },
    breadcrumbs: [{ message: url, data: { request: { url } } }],
  });

  it("is masked in a browser without structuredClone", () => {
    const { structuredClone } = globalThis;
    Reflect.deleteProperty(globalThis, "structuredClone");
    try {
      const event = scrubSharedTokenFromSentryEvent(createEvent());
      assert.equal(event.exception.values[0]?.value, `Cannot open ${ORIGIN}/shared/:shareToken`);
      assert.equal(JSON.stringify(event).includes(CODE), false);
    } finally {
      globalThis.structuredClone = structuredClone;
    }
  });

  it("is masked when it holds something that cannot be cloned", () => {
    const handler = () => {};
    const event = scrubSharedTokenFromSentryEvent({
      exception: { values: [{ value: `Cannot open ${url}`, mechanism: { data: { handler } } }] },
    });
    assert.deepEqual(event.exception.values, [
      { value: `Cannot open ${ORIGIN}/shared/:shareToken`, mechanism: { data: { handler } } },
    ]);
  });

  it("is masked when it refers to itself", () => {
    const state: Record<string, unknown> = { url };
    state.self = state;
    const { extra } = scrubSharedTokenFromSentryEvent({ extra: { state } });
    const masked = extra.state as typeof state;
    assert.equal(masked.url, `${ORIGIN}/shared/:shareToken`);
    assert.equal(masked.self, masked);
  });

  it("does not change what the app still uses", () => {
    const original = createEvent();
    assert.equal(JSON.stringify(scrubSharedTokenFromSentryEvent(original)).includes(CODE), false);
    assert.deepEqual(original, createEvent());
  });
});

describe("page address sent to Facebook", () => {
  const realWindow = globalThis.window;
  const realDocument = globalThis.document;
  afterEach(() => {
    globalThis.window = realWindow;
    globalThis.document = realDocument;
  });

  function startPixelAt(address: string) {
    const win = { location: new URL(address, ORIGIN) } as unknown as typeof window & {
      fbq: { queue: unknown[][]; disablePushState?: boolean };
    };
    globalThis.window = win;
    globalThis.document = {
      title: "WriteBuddy",
      createElement: () => ({}),
      head: { appendChild: () => {} },
    } as unknown as Document;
    startFacebookPixel("123");
    return win.fbq;
  }
  const tracked = (queue: unknown[][]) => queue.filter(([command]) => String(command).startsWith("track"));

  it("sends nothing from an address with a secret", () => {
    for (const address of [
      `/shared/${CODE}`,
      `/sign-in?${SHARED_RETURN}`,
      `/sign-up?${SHARED_RETURN}`,
      `/onboarding?${SHARED_RETURN}`,
      "/questions?maintenance_bypass=key",
      "/sso-callback",
    ]) {
      const fbq = startPixelAt(address);
      maskSharedAnalyticsPath(CODE);
      assert.deepEqual(tracked(fbq.queue), [], address);
    }
  });

  it("reports an ordinary page once and lets the script send nothing on its own", () => {
    const fbq = startPixelAt("/questions");

    assert.equal(fbq.disablePushState, true);
    assert.deepEqual(fbq.queue, [
      ["set", "autoConfig", false, "123"],
      ["init", "123"],
      ["track", "PageView"],
    ]);
  });
});
