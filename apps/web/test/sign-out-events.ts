import { mock } from "node:test";
import { signOut } from "../src/app/auth/auth-client.ts";
import { authTokenStore } from "../src/app/auth/auth-token-store.ts";

/** The storage events the other tabs get, in order, when one tab signs out. Mocks `fetch`. */
export async function recordSignOut(): Promise<Array<{ key: string; newValue: string | null }>> {
  const events: Array<{ key: string; newValue: string | null }> = [];
  authTokenStore.set("token");
  mock.method(globalThis, "fetch", async () => Response.json({ success: true }));
  Object.assign(window.location, { assign: () => {} });
  const { setItem, removeItem } = window.localStorage;
  window.localStorage.setItem = (key, newValue) => { events.push({ key, newValue }); setItem(key, newValue); };
  window.localStorage.removeItem = (key) => { events.push({ key, newValue: null }); removeItem(key); };
  await signOut();
  Object.assign(window.localStorage, { setItem, removeItem });
  return events;
}
