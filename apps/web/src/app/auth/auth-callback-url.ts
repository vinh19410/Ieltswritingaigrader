/** Pages that receive a one-time code in their URL. Keep in sync with the script in index.html. */
const AUTH_CALLBACK_PATHS = ["/reset-password", "/sso-callback"];

type AuthCallbackWindow = Window & {
  __wbAuthCallback?: { search: string; hash: string };
};

export function isAuthCallbackPath(pathname: string): boolean {
  return AUTH_CALLBACK_PATHS.includes(pathname.replace(/\/+$/, ""));
}

/**
 * Returns the query and fragment this page was opened with, once, and leaves
 * neither in the address bar. index.html has normally moved them out already,
 * before any analytics script could read them.
 */
export function takeAuthCallbackParams(): { search: URLSearchParams; hash: URLSearchParams } {
  const win = window as AuthCallbackWindow;
  const { search, hash } = win.__wbAuthCallback ?? win.location;
  delete win.__wbAuthCallback;
  if (win.location.search || win.location.hash) {
    win.history.replaceState(win.history.state, "", win.location.pathname);
  }
  return {
    search: new URLSearchParams(search),
    hash: new URLSearchParams(hash.replace(/^#/, "")),
  };
}
