import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ADMIN_NAV_ITEMS,
  adminNavItemsForRole,
  type AdminNavItem,
} from "../src/app/admin-nav.ts";

describe("ADMIN_NAV_ITEMS roles config", () => {
  it("grants admins all four console entries", () => {
    assert.equal(ADMIN_NAV_ITEMS.length, 4);
    assert.deepEqual(
      adminNavItemsForRole("admin", ADMIN_NAV_ITEMS).map((item) => item.to),
      ["/admin", "/admin/feedback", "/admin/users", "/admin/questions"],
    );
  });

  it("grants content editors only the questions entry", () => {
    assert.deepEqual(
      adminNavItemsForRole("content-editor", ADMIN_NAV_ITEMS).map(
        (item) => item.to,
      ),
      ["/admin/questions"],
    );
  });
});

describe("adminNavItemsForRole", () => {
  const fixtures: AdminNavItem[] = [
    { to: "/admin", label: "A", exact: true, roles: ["admin"] },
    {
      to: "/admin/questions",
      label: "Q",
      exact: false,
      roles: ["admin", "content-editor"],
    },
  ];

  it("returns an empty list while the role is unresolved", () => {
    assert.deepEqual(adminNavItemsForRole(null, fixtures), []);
  });

  it("filters items by role membership", () => {
    assert.deepEqual(
      adminNavItemsForRole("content-editor", fixtures).map((i) => i.to),
      ["/admin/questions"],
    );
    assert.deepEqual(
      adminNavItemsForRole("admin", fixtures).map((i) => i.to),
      ["/admin", "/admin/questions"],
    );
  });
});
