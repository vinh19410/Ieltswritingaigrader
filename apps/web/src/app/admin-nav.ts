export type AdminNavItem = {
  to: "/admin" | "/admin/feedback" | "/admin/users" | "/admin/questions";
  label: string;
  exact: boolean;
};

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
