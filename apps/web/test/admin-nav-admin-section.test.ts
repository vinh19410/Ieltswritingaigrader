import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isAdminSectionAllowed,
  resolveAdminRole,
} from "../src/app/admin-nav.ts";

describe("resolveAdminRole", () => {
  it("keeps known roles", () => {
    assert.equal(resolveAdminRole("admin"), "admin");
    assert.equal(resolveAdminRole("content-editor"), "content-editor");
  });

  it("falls back to admin for missing or unknown values (backward compat)", () => {
    assert.equal(resolveAdminRole(undefined), "admin");
    assert.equal(resolveAdminRole(null), "admin");
    assert.equal(resolveAdminRole(""), "admin");
    assert.equal(resolveAdminRole("superadmin"), "admin");
  });
});

describe("isAdminSectionAllowed", () => {
  it("allows admins everywhere in the console", () => {
    for (const pathname of [
      "/admin",
      "/admin/feedback",
      "/admin/users/user_1",
      "/admin/questions",
      "/admin/questions/abc",
    ]) {
      assert.equal(isAdminSectionAllowed(pathname, "admin"), true, pathname);
    }
  });

  it("restricts content editors to the questions section", () => {
    assert.equal(isAdminSectionAllowed("/admin/questions", "content-editor"), true);
    assert.equal(
      isAdminSectionAllowed("/admin/questions/abc", "content-editor"),
      true,
    );
    assert.equal(
      isAdminSectionAllowed("/admin/questions/abc/sub", "content-editor"),
      true,
    );
  });

  it("blocks content editors from other admin sections", () => {
    assert.equal(isAdminSectionAllowed("/admin", "content-editor"), false);
    assert.equal(isAdminSectionAllowed("/admin/feedback", "content-editor"), false);
    assert.equal(isAdminSectionAllowed("/admin/users", "content-editor"), false);
    assert.equal(
      isAdminSectionAllowed("/admin/users/user_1", "content-editor"),
      false,
    );
  });

  it("does not match questions lookalike prefixes", () => {
    assert.equal(
      isAdminSectionAllowed("/admin/questionsx", "content-editor"),
      false,
    );
  });
});
