import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getSeverityBadgeClass,
  getSeverityRank,
  getSeverityBadgeLabel,
  parseErrorSeverity,
  shouldShowSeverityBadge,
  sortBySeverity,
} from "./grading-error-severity";

describe("parseErrorSeverity", () => {
  it("accepts known severities", () => {
    assert.equal(parseErrorSeverity("critical"), "critical");
    assert.equal(parseErrorSeverity("major"), "major");
    assert.equal(parseErrorSeverity("minor"), "minor");
    assert.equal(parseErrorSeverity("low"), "low");
  });

  it("returns undefined for legacy/missing/invalid values", () => {
    assert.equal(parseErrorSeverity(undefined), undefined);
    assert.equal(parseErrorSeverity(null), undefined);
    assert.equal(parseErrorSeverity(""), undefined);
    assert.equal(parseErrorSeverity("CRITICAL"), undefined);
    assert.equal(parseErrorSeverity(1), undefined);
  });
});

describe("sortBySeverity", () => {
  it("orders critical → major → minor → low", () => {
    const sorted = sortBySeverity([
      { id: "low", severity: "low" as const },
      { id: "critical", severity: "critical" as const },
      { id: "minor", severity: "minor" as const },
      { id: "major", severity: "major" as const },
    ]);
    assert.deepEqual(
      sorted.map((item) => item.id),
      ["critical", "major", "minor", "low"]
    );
  });

  it("treats missing severity as low and keeps relative order for ties", () => {
    const sorted = sortBySeverity([
      { id: "legacy-a" },
      { id: "major", severity: "major" as const },
      { id: "legacy-b" },
      { id: "low", severity: "low" as const },
    ]);
    assert.deepEqual(
      sorted.map((item) => item.id),
      ["major", "legacy-a", "legacy-b", "low"]
    );
  });

  it("handles empty, single, and uniform severity lists", () => {
    assert.deepEqual(sortBySeverity([]), []);
    assert.deepEqual(sortBySeverity([{ id: "only", severity: "critical" as const }]), [
      { id: "only", severity: "critical" },
    ]);
    const uniform = sortBySeverity([
      { id: "a", severity: "minor" as const },
      { id: "b", severity: "minor" as const },
    ]);
    assert.deepEqual(
      uniform.map((item) => item.id),
      ["a", "b"]
    );
  });
});

describe("severity badge helpers", () => {
  it("ranks missing severity like low", () => {
    assert.equal(getSeverityRank(undefined), getSeverityRank("low"));
    assert.equal(getSeverityRank("critical"), 0);
  });

  it("shows badge for all present severities including low; hides only missing", () => {
    assert.equal(shouldShowSeverityBadge(undefined), false);
    assert.equal(shouldShowSeverityBadge("low"), true);
    assert.equal(shouldShowSeverityBadge("critical"), true);
    assert.equal(shouldShowSeverityBadge("major"), true);
    assert.equal(shouldShowSeverityBadge("minor"), true);
  });

  it("returns badge class and label for visible severities", () => {
    assert.equal(getSeverityBadgeClass(undefined), undefined);
    assert.match(getSeverityBadgeClass("low") ?? "", /bg-muted/);
    assert.match(getSeverityBadgeClass("critical") ?? "", /bg-destructive/);
    assert.match(getSeverityBadgeClass("major") ?? "", /bg-danger-soft/);
    assert.match(getSeverityBadgeClass("minor") ?? "", /bg-warning-soft/);
    assert.equal(getSeverityBadgeLabel(undefined), undefined);
    assert.equal(getSeverityBadgeLabel("critical"), "critical");
    assert.equal(getSeverityBadgeLabel("low"), "low");
  });
});
