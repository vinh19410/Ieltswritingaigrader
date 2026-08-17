import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isAdminNavItemActive } from "../src/app/admin-nav.ts";

describe("isAdminNavItemActive", () => {
  const usage = { to: "/admin" as const, exact: true };
  const feedback = { to: "/admin/feedback" as const, exact: false };
  const users = { to: "/admin/users" as const, exact: false };
  const questions = { to: "/admin/questions" as const, exact: false };

  it("marks Usage exact-only on /admin", () => {
    assert.equal(isAdminNavItemActive("/admin", usage), true);
    assert.equal(isAdminNavItemActive("/admin/", usage), false);
    assert.equal(isAdminNavItemActive("/admin/feedback", usage), false);
    assert.equal(isAdminNavItemActive("/admin/users", usage), false);
  });

  it("marks Questions on prefix paths", () => {
    assert.equal(isAdminNavItemActive("/admin/questions", questions), true);
    assert.equal(isAdminNavItemActive("/admin/questions/", questions), true);
    assert.equal(isAdminNavItemActive("/admin/questions/abc", questions), true);
    assert.equal(isAdminNavItemActive("/admin", questions), false);
    assert.equal(isAdminNavItemActive("/admin/questionsx", questions), false);
  });

  it("marks Feedback on prefix paths", () => {
    assert.equal(isAdminNavItemActive("/admin/feedback", feedback), true);
    assert.equal(isAdminNavItemActive("/admin/feedback/", feedback), true);
    assert.equal(isAdminNavItemActive("/admin/feedback/123", feedback), true);
    assert.equal(isAdminNavItemActive("/admin", feedback), false);
    assert.equal(isAdminNavItemActive("/admin/feedbackx", feedback), false);
  });

  it("marks Users on prefix paths", () => {
    assert.equal(isAdminNavItemActive("/admin/users", users), true);
    assert.equal(isAdminNavItemActive("/admin/users/", users), true);
    assert.equal(isAdminNavItemActive("/admin/users/abc", users), true);
    assert.equal(isAdminNavItemActive("/admin", users), false);
    assert.equal(isAdminNavItemActive("/admin/usersx", users), false);
  });

  it("marks Users active on nested user detail and submission detail paths", () => {
    assert.equal(isAdminNavItemActive("/admin/users/user_123", users), true);
    assert.equal(
      isAdminNavItemActive("/admin/users/user_123/submissions/sub_456", users),
      true,
    );
  });
});
