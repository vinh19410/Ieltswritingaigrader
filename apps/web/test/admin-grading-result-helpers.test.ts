import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stripRewriteFieldsForAdminView } from "../src/app/components/admin-grading-result-helpers";
import type { SubmissionDetail } from "@writebuddy/contracts";

describe("stripRewriteFieldsForAdminView", () => {
  it("removes cached rewrite fields and submissionId while keeping scores", () => {
    const gradingResult = {
      overallBand: 6.5,
      taskResponse: { band: 6, feedback: "ok" },
      coherenceCohesion: { band: 6.5, feedback: "ok" },
      lexicalResource: { band: 7, feedback: "ok" },
      grammaticalRange: { band: 6.5, feedback: "ok" },
      errors: [],
      wordCount: 260,
      fullEssayRewrite: "cached rewrite text",
      improvedEssayCollocations: [{ original: "a", improved: "b" }],
      upgradedBands: { taskResponse: 7 },
      upgradedOverallBand: 7,
      submissionId: "essay_123",
    } as unknown as NonNullable<SubmissionDetail["gradingResult"]>;

    const stripped = stripRewriteFieldsForAdminView(gradingResult);

    assert.equal(stripped.overallBand, 6.5);
    assert.equal((stripped as Record<string, unknown>).fullEssayRewrite, undefined);
    assert.equal((stripped as Record<string, unknown>).improvedEssayCollocations, undefined);
    assert.equal((stripped as Record<string, unknown>).upgradedBands, undefined);
    assert.equal((stripped as Record<string, unknown>).upgradedOverallBand, undefined);
    assert.equal((stripped as Record<string, unknown>).submissionId, undefined);
  });
});
