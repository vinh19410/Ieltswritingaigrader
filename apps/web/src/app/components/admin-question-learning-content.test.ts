import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GuideSection } from "@writebuddy/contracts";
import { ApiHttpError } from "../api-client";
import { resolveAdminSurfaceData } from "../server-state-query-options";
import {
  assertLockedGuideShape,
  toGuidePatchSections,
} from "./admin-writing-guide-editor";
import { surfaceBannerKind } from "./admin-question-learning-surface-shared";
import { orderSampleEssaySections } from "./admin-sample-essay-editor";
import { validateCollocationGroups } from "./admin-collocation-editor";

const t2Sections: GuideSection[] = [
  { kind: "intro", paraphraseHint: "paraphrase", thesisHint: "thesis" },
  {
    kind: "body",
    title: "Body 1",
    topicSentence: "topic 1",
    ideas: [{ idea: "i1", explain: "e1", example: "x1", effect: "f1" }],
    connector: "and",
    collocations: [{ phrase: "legacy phrase", meaning: "nghĩa" }],
  },
  {
    kind: "body",
    title: "Body 2",
    topicSentence: "topic 2",
    ideas: [{ idea: "i2", explain: "e2", example: "x2", effect: "f2" }],
    collocations: [],
  },
  { kind: "conclusion", summary: "summary", restate: "restate" },
  { kind: "paraphrasing", chains: [["step a", "step b"]] },
];

const t1Sections: GuideSection[] = [
  { kind: "t1-introduction", paraphraseHint: "paraphrase" },
  { kind: "t1-overview", visualType: "changes-over-time", overviewHint: "hint" },
  { kind: "t1-body", title: "Body 1", dataGrouping: "grouping 1", comparisonFocus: "focus 1" },
  { kind: "t1-body", title: "Body 2", dataGrouping: "grouping 2", comparisonFocus: "focus 2" },
];

describe("assertLockedGuideShape", () => {
  it("accepts an unchanged Task 2 draft", () => {
    assert.doesNotThrow(() => assertLockedGuideShape("task2", t2Sections, t2Sections));
  });

  it("accepts field edits that keep the scaffold identical", () => {
    const draft = t2Sections.map((section) =>
      section.kind === "intro" ? { ...section, thesisHint: "new thesis" } : section,
    );
    assert.doesNotThrow(() => assertLockedGuideShape("task2", t2Sections, draft));
  });

  it("accepts paraphrasing step/chain edits inside the section", () => {
    const draft = t2Sections.map((section) =>
      section.kind === "paraphrasing"
        ? { ...section, chains: [["a", "b", "c"], ["d", "e"]] }
        : section,
    );
    assert.doesNotThrow(() => assertLockedGuideShape("task2", t2Sections, draft));
  });

  it("rejects an added section", () => {
    const extra: GuideSection = { kind: "paraphrasing", chains: [["a", "b"]] };
    const draft = [...t2Sections, extra];
    assert.throws(() => assertLockedGuideShape("task2", t2Sections, draft), /không thêm\/bớt/);
  });

  it("rejects a removed section", () => {
    const draft = t2Sections.slice(0, 4);
    assert.throws(() => assertLockedGuideShape("task2", t2Sections, draft), /không thêm\/bớt/);
  });

  it("rejects a reordered Task 2 body pair (titles swap positions)", () => {
    const draft = [t2Sections[0], t2Sections[2], t2Sections[1], t2Sections[3], t2Sections[4]];
    assert.throws(() => assertLockedGuideShape("task2", t2Sections, draft), /Tiêu đề section 2/);
  });

  it("rejects a kind change at an index", () => {
    const draft = [...t2Sections];
    draft[3] = { kind: "paraphrasing", chains: [["a", "b"]] };
    assert.throws(() => assertLockedGuideShape("task2", t2Sections, draft), /Thứ tự section/);
  });

  it("accepts an unchanged Task 1 draft", () => {
    assert.doesNotThrow(() => assertLockedGuideShape("task1", t1Sections, t1Sections));
  });

  it("rejects a Task 1 body title edit", () => {
    const draft = t1Sections.map((section, i) =>
      i === 2 && section.kind === "t1-body" ? { ...section, title: "Body X" } : section,
    );
    assert.throws(() => assertLockedGuideShape("task1", t1Sections, draft), /Tiêu đề section 3/);
  });

  it("rejects a Task 1 scaffold shorter than the locked four sections", () => {
    const draft = t1Sections.slice(0, 3);
    assert.throws(() => assertLockedGuideShape("task1", t1Sections, draft), /không thêm\/bớt/);
  });
});

describe("toGuidePatchSections", () => {
  it("sends body sections with empty collocations (legacy chips never persisted back)", () => {
    const patch = toGuidePatchSections(t2Sections);
    const bodySections = patch.filter((section) => section.kind === "body");
    assert.equal(bodySections.length, 2);
    for (const section of bodySections) {
      assert.ok(section.kind === "body");
      assert.deepEqual(section.collocations, []);
    }
  });

  it("leaves non-body sections untouched", () => {
    const patch = toGuidePatchSections(t1Sections);
    assert.deepEqual(patch, t1Sections);
  });
});

describe("resolveAdminSurfaceData (404 → empty state)", () => {
  it("passes a successful fetch through", async () => {
    const result = await resolveAdminSurfaceData(async () => ({ sections: [1] }), {});
    assert.deepEqual(result, { sections: [1] });
  });

  it("maps an HTTP 404 to null (absent or unparseable cache)", async () => {
    const result = await resolveAdminSurfaceData(
      () => {
        throw new ApiHttpError(404, "not found");
      },
      {},
    );
    assert.equal(result, null);
  });

  it("rethrows any other HTTP error", async () => {
    await assert.rejects(
      () =>
        resolveAdminSurfaceData(
          () => {
            throw new ApiHttpError(500, "boom");
          },
          {},
        ),
      ApiHttpError,
    );
  });
});

describe("surfaceBannerKind (validity → banner)", () => {
  it("maps current to no banner", () => {
    assert.equal(surfaceBannerKind("current"), "none");
  });

  it("maps stale to the yellow stale banner", () => {
    assert.equal(surfaceBannerKind("stale"), "stale");
  });

  it("maps legacy to the view-only legacy banner", () => {
    assert.equal(surfaceBannerKind("legacy"), "legacy");
  });
});

describe("orderSampleEssaySections (fixed scaffold ids)", () => {
  it("renders Task 1 in the introduction/overview/body1/body2 order", () => {
    const shuffled = [
      { id: "body2", content: "b2" },
      { id: "introduction", content: "i" },
      { id: "body1", content: "b1" },
      { id: "overview", content: "o" },
    ];
    assert.deepEqual(orderSampleEssaySections("task1", shuffled), [
      { id: "introduction", content: "i" },
      { id: "overview", content: "o" },
      { id: "body1", content: "b1" },
      { id: "body2", content: "b2" },
    ]);
  });

  it("renders Task 2 in the introduction/body1/body2/conclusion order", () => {
    const sections = [
      { id: "introduction", content: "i" },
      { id: "body1", content: "b1" },
      { id: "body2", content: "b2" },
      { id: "conclusion", content: "c" },
    ];
    assert.deepEqual(orderSampleEssaySections("task2", sections), sections);
  });
});

describe("validateCollocationGroups", () => {
  it("accepts a well-formed draft", () => {
    const groups = [{ category: "Nêu quan điểm", items: [{ phrase: "in my opinion", meaning: "theo tôi" }] }];
    assert.equal(validateCollocationGroups(groups), null);
  });

  it("rejects blank category, phrase, or meaning", () => {
    assert.match(
      validateCollocationGroups([{ category: "  ", items: [{ phrase: "p", meaning: "m" }] }]) ?? "",
      /category/,
    );
    assert.match(
      validateCollocationGroups([{ category: "c", items: [{ phrase: "", meaning: "m" }] }]) ?? "",
      /phrase/,
    );
    assert.match(
      validateCollocationGroups([{ category: "c", items: [{ phrase: "p", meaning: "" }] }]) ?? "",
      /meaning/,
    );
  });

  it("rejects an empty items list", () => {
    assert.match(
      validateCollocationGroups([{ category: "c", items: [] }]) ?? "",
      /ít nhất 1 collocation/,
    );
  });
});
