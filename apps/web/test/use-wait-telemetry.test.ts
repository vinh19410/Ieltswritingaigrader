import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { readFileSync } from "node:fs";
import {
  buildWaitTelemetryBody,
  postWaitEvent,
  setTokenGetter,
} from "../src/app/api-client.ts";
import {
  resolveWaitTelemetryKind,
  type WaitSurfaceKind,
} from "../src/app/hooks/use-wait-telemetry.ts";

const originalFetch = globalThis.fetch;
const originalSendBeacon = globalThis.navigator?.sendBeacon;

afterEach(() => {
  globalThis.fetch = originalFetch;
  setTokenGetter(async () => null);
  if (globalThis.navigator) {
    Object.defineProperty(globalThis.navigator, "sendBeacon", {
      configurable: true,
      value: originalSendBeacon,
    });
  }
});

describe("resolveWaitTelemetryKind", () => {
  it("sends the surface kind on pagehide (leave), not tab-hidden", () => {
    for (const surface of ["grading", "rewrite", "full-test"] as const) {
      assert.equal(resolveWaitTelemetryKind(surface, "pagehide"), surface);
    }
  });

  it("sends tab-hidden as its own kind, not a leave", () => {
    assert.equal(resolveWaitTelemetryKind("grading", "tab-hidden"), "tab-hidden");
    assert.equal(resolveWaitTelemetryKind("rewrite", "tab-hidden"), "tab-hidden");
    assert.equal(resolveWaitTelemetryKind("full-test", "tab-hidden"), "tab-hidden");
  });
});

describe("buildWaitTelemetryBody", () => {
  it("serializes kind + elapsedMs without an event field", () => {
    const parsed = JSON.parse(buildWaitTelemetryBody({ kind: "grading", elapsedMs: 1200 }));
    assert.deepEqual(parsed, { kind: "grading", elapsedMs: 1200 });
    assert.equal("event" in parsed, false);
  });

  it("includes a 24-hex submissionId and optional phase, and drops invalid ids", () => {
    const id = "64b1c2d3e4f5060708090a0b";
    const parsed = JSON.parse(
      buildWaitTelemetryBody({
        kind: "tab-hidden",
        elapsedMs: 500,
        submissionId: id,
        phase: "rewrite",
      }),
    );
    assert.equal(parsed.submissionId, id);
    assert.equal(parsed.phase, "rewrite");

    const dropped = JSON.parse(
      buildWaitTelemetryBody({
        kind: "rewrite",
        elapsedMs: 10,
        submissionId: "not-an-object-id",
      }),
    );
    assert.equal(dropped.submissionId, undefined);
  });

  it("clamps elapsedMs to 0..600000", () => {
    assert.equal(JSON.parse(buildWaitTelemetryBody({ kind: "grading", elapsedMs: -5 })).elapsedMs, 0);
    assert.equal(
      JSON.parse(buildWaitTelemetryBody({ kind: "grading", elapsedMs: 700_000 })).elapsedMs,
      600_000,
    );
  });
});

describe("postWaitEvent", () => {
  it("posts JSON with keepalive and the Clerk bearer token", async () => {
    const calls: Array<{ url: string | URL | Request; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(null, { status: 204 });
    }) as typeof fetch;
    setTokenGetter(async () => "clerk-token");

    await postWaitEvent({ kind: "grading", elapsedMs: 2500 });

    assert.equal(calls.length, 1);
    assert.match(String(calls[0].url), /\/telemetry\/wait-event$/);
    assert.equal(calls[0].init?.method, "POST");
    assert.equal(calls[0].init?.keepalive, true);
    const headers = new Headers(calls[0].init?.headers);
    assert.equal(headers.get("Content-Type"), "application/json");
    assert.equal(headers.get("Authorization"), "Bearer clerk-token");
    assert.equal(calls[0].init?.body, JSON.stringify({ kind: "grading", elapsedMs: 2500 }));
  });

  it("falls back to sendBeacon JSON when fetch throws", async () => {
    globalThis.fetch = (async () => {
      throw new Error("network down");
    }) as typeof fetch;
    setTokenGetter(async () => "clerk-token");

    const beacons: Array<{ url: string; blob: Blob }> = [];
    Object.defineProperty(globalThis.navigator, "sendBeacon", {
      configurable: true,
      value: (url: string, data?: BodyInit | null) => {
        beacons.push({ url, blob: data as Blob });
        return true;
      },
    });

    await postWaitEvent({ kind: "full-test", elapsedMs: 800 });

    assert.equal(beacons.length, 1);
    assert.match(beacons[0].url, /\/telemetry\/wait-event$/);
    assert.equal(beacons[0].blob.type, "application/json");
    assert.equal(await beacons[0].blob.text(), JSON.stringify({ kind: "full-test", elapsedMs: 800 }));
  });
});

describe("useWaitTelemetry wiring", () => {
  it("listens for pagehide and visibilitychange, and is attached on the three wait surfaces", () => {
    const hook = readFileSync(new URL("../src/app/hooks/use-wait-telemetry.ts", import.meta.url), "utf8");
    assert.match(hook, /pagehide/);
    assert.match(hook, /visibilitychange/);
    assert.match(hook, /tab-hidden/);

    const essay = readFileSync(new URL("../src/app/components/EssaySubmission.tsx", import.meta.url), "utf8");
    const rewrite = readFileSync(
      new URL("../src/app/components/grading-full-essay-rewrite-section.tsx", import.meta.url),
      "utf8",
    );
    const fullTest = readFileSync(new URL("../src/app/components/full-test-session.tsx", import.meta.url), "utf8");
    assert.match(essay, /useWaitTelemetry\(\s*["']grading["']/);
    assert.match(rewrite, /useWaitTelemetry\(\s*["']rewrite["']/);
    assert.match(fullTest, /useWaitTelemetry\(\s*["']full-test["']/);
  });
});

export type { WaitSurfaceKind };
