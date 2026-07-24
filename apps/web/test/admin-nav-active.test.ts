import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isAdminNavItemActive } from "../src/app/admin-nav.ts";

describe("isAdminNavItemActive", () => {
  const usage = { to: "/admin" as const, exact: true };
  const feedback = { to: "/admin/feedback" as const, exact: false };

  it("marks Usage exact-only on /admin", () => {
    assert.equal(isAdminNavItemActive("/admin", usage), true);
    assert.equal(isAdminNavItemActive("/admin/", usage), false);
    assert.equal(isAdminNavItemActive("/admin/feedback", usage), false);
  });

  it("marks Feedback on prefix paths", () => {
    assert.equal(isAdminNavItemActive("/admin/feedback", feedback), true);
    assert.equal(isAdminNavItemActive("/admin/feedback/", feedback), true);
    assert.equal(isAdminNavItemActive("/admin/feedback/123", feedback), true);
    assert.equal(isAdminNavItemActive("/admin", feedback), false);
    assert.equal(isAdminNavItemActive("/admin/feedbackx", feedback), false);
  });
});
