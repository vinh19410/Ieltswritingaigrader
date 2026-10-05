import type { AdminRole } from "@writebuddy/contracts";

export type AdminNavItem = {
  to: "/admin" | "/admin/feedback" | "/admin/users" | "/admin/questions";
  label: string;
  exact: boolean;
  roles: AdminRole[];
};

/**
 * Single source of admin console navigation. `roles` gates visibility:
 * content editors only see the questions section.
 */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { to: "/admin", label: "Usage / Cost", exact: true, roles: ["admin"] },
  { to: "/admin/feedback", label: "Feedback inbox", exact: false, roles: ["admin"] },
  { to: "/admin/users", label: "Users", exact: false, roles: ["admin"] },
  {
    to: "/admin/questions",
    label: "Questions",
    exact: false,
    roles: ["admin", "content-editor"],
  },
];

/** Matches AdminShell nav active rules: exact path or prefix for nested routes. */
export function isAdminNavItemActive(
  pathname: string,
  item: Pick<AdminNavItem, "to" | "exact">,
): boolean {
  if (item.exact) {
    return pathname === item.to;
  }
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

/**
 * Normalize the raw /admin/me role into an AdminRole. Missing or unknown
 * values resolve to "admin" for backward compatibility: web and API deploy
 * independently, so an older API response without `role` must not lock
 * existing admins out. The API guard remains the real security boundary.
 */
export function resolveAdminRole(role: unknown): AdminRole {
  return role === "content-editor" ? "content-editor" : "admin";
}

/**
 * Section allowlist per role. Content editors may only enter the questions
 * section; admins keep full console access.
 */
export function isAdminSectionAllowed(
  pathname: string,
  role: AdminRole,
): boolean {
  if (role === "admin") {
    return true;
  }
  return (
    pathname === "/admin/questions" ||
    pathname.startsWith("/admin/questions/")
  );
}

/**
 * Nav entries visible for a role. `null` (role not resolved yet) yields an
 * empty list so the sidebar renders nothing instead of flashing full access.
 */
export function adminNavItemsForRole<T extends AdminNavItem>(
  role: AdminRole | null,
  items: readonly T[],
): T[] {
  if (role === null) {
    return [];
  }
  return items.filter((item) => item.roles.includes(role));
}
