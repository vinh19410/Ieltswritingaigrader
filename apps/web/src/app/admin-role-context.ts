import { createContext, useContext } from "react";
import type { AdminRole } from "@writebuddy/contracts";

/**
 * Role resolved by the API for the signed-in admin console user.
 * `null` until AdminGate resolves /admin/me — consumers must render
 * accordingly instead of assuming a role.
 */
export const AdminRoleContext = createContext<AdminRole | null>(null);

export function useAdminRole(): AdminRole | null {
  return useContext(AdminRoleContext);
}
