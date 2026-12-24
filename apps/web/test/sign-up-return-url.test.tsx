import assert from "node:assert/strict";
import { register } from "node:module";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { findNode, installClientDom, propsOf, textOf } from "./client-dom.ts";
import { settle } from "./settle.ts";

installClientDom("https://app.example.test/");
// The Google button is a build-time option; Node has no `import.meta.env` to switch it on.
register(`data:text/javascript,${encodeURIComponent(`
  export async function load(url, context, nextLoad) {
    const result = await nextLoad(url, context);
    if (!url.includes("/auth/google-sign-in.ts")) return result;
    return { ...result, source: result.source.toString().replace("import.meta.env?.VITE_GOOGLE_SIGN_IN_ENABLED", '"true"') };
  }
`)}`);

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } = await import(
  "@tanstack/react-router"
);
const { I18nextProvider } = await import("react-i18next");
const { AuthProvider } = await import("../src/app/auth/auth-context.tsx");
const { authTokenStore } = await import("../src/app/auth/auth-token-store.ts");
const { OnboardingGuard } = await import("../src/app/components/onboarding-guard.tsx");
const { Route: AuthRoute } = await import("../src/routes/_auth.tsx");
const { Route: SignInRoute } = await import("../src/routes/_auth/sign-in.tsx");
const { Route: SignUpRoute } = await import("../src/routes/_auth/sign-up.tsx");
const { Route: OnboardingRoute } = await import("../src/routes/onboarding.tsx");
const { Route: OnboardingPageRoute } = await import("../src/routes/onboarding/index.tsx");
const { default: auth } = await import("../src/i18n/locales/en/auth.json", { with: { type: "json" } });
const { default: onboarding } = await import("../src/i18n/locales/en/onboarding.json", { with: { type: "json" } });
const { createTestI18n } = await import("./render-under-root.tsx");

const i18n = await createTestI18n("en");
i18n.addResourceBundle("en", "onboarding", onboarding);

const PAGE = "/submissions?page=2&task=task1";
const USER = { id: "u1", email: "lan@example.test", name: "Lan" };
const withReturnUrl = (path: string, returnUrl = PAGE) => `${path}?returnUrl=${encodeURIComponent(returnUrl)}`;

let unmount = () => {};
let isOnboarded = false;
let signUpBody: { callbackURL?: string } | undefined;
let signUpToken: string | null = null;

/** The app's real sign-in, sign-up and onboarding pages, with empty pages behind the onboarding guard. */
async function openApp(url: string, token?: string) {
  const root = createRootRoute();
  const link = (route: unknown, options: object) => (route as { update(options: object): never }).update(options);
  const authLayout = link(AuthRoute, { id: "/_auth", getParentRoute: () => root });
  const onboardingLayout = link(OnboardingRoute, { id: "/onboarding", path: "/onboarding", getParentRoute: () => root });
  const app = createRoute({ getParentRoute: () => root, id: "_app", component: () => <><OnboardingGuard /><Outlet /></> });
  const routeTree = root.addChildren([
    (authLayout as typeof app).addChildren([
      link(SignInRoute, { id: "/sign-in", path: "/sign-in", getParentRoute: () => authLayout }),
      link(SignUpRoute, { id: "/sign-up", path: "/sign-up", getParentRoute: () => authLayout }),
    ]),
    (onboardingLayout as typeof app).addChildren([
      link(OnboardingPageRoute, { id: "/", path: "/", getParentRoute: () => onboardingLayout }),
    ]),
    app.addChildren(["/questions", "/submissions"].map((path) =>
      createRoute({ getParentRoute: () => app, path, component: () => null }))),
  ]);
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [url] }) });
  const visited: string[] = [];
  router.history.subscribe(({ location }) => void visited.push(location.href));
  const container = document.createElement("div");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  const reactRoot = createRoot(container);
  unmount = () => {
    reactRoot.unmount();
    queryClient.clear();
  };
  const render = (page: React.ReactNode) => reactRoot.render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{page}</AuthProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  render(null);
  await settle();
  if (token) authTokenStore.set(token);
  render(<RouterProvider router={router as never} />);
  await settle();

  const click = async (text: string) => {
    const button = findNode(container, (node) => node.nodeName === "BUTTON" && textOf(node) === text);
    assert.ok(button, `no "${text}" button in: ${textOf(container)}`);
    propsOf(button).onClick({ preventDefault() {}, isPropagationStopped: () => true });
    await settle();
  };
  const choose = async (value: string) => {
    const radio = findNode(container, (node) => propsOf(node)?.role === "radio" && propsOf(node)?.value === value);
    assert.ok(radio, `no "${value}" choice in: ${textOf(container)}`);
    propsOf(radio).onClick({ isPropagationStopped: () => true });
    await settle();
  };
  const fill = async (id: string, value: string) => {
    const input = findNode(container, (node) => propsOf(node)?.id === id);
    assert.ok(input, `no #${id} input`);
    propsOf(input).onChange({ target: { value } });
    await settle();
  };
  const signUp = async () => {
    await fill("signup-name", "Lan");
    await fill("signup-email", "lan@example.test");
    await fill("signup-password", "correct-horse");
    await fill("confirm-password", "correct-horse");
    const terms = findNode(container, (node) => propsOf(node)?.id === "terms");
    propsOf(terms!).onClick({ isPropagationStopped: () => true });
    await settle();
    propsOf(findNode(container, (node) => node.nodeName === "FORM")!).onSubmit({ preventDefault() {} });
    await settle();
  };
  return { visited, click, choose, signUp, address: () => router.state.location.href };
}

describe("the page asked for before signing up", () => {
  beforeEach(() => {
    isOnboarded = false;
    signUpBody = undefined;
    signUpToken = "new-token";
    mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith("/onboarding/status")) return Response.json({ completed: isOnboarded });
      if (url.endsWith("/onboarding/skip") || url.endsWith("/onboarding/complete")) {
        isOnboarded = true;
        return Response.json({ success: true });
      }
      if (url.endsWith("/sign-up/email")) {
        signUpBody = JSON.parse(String(init?.body));
        return Response.json(
          { token: signUpToken, user: USER },
          { headers: signUpToken ? { "set-auth-token": signUpToken } : {} },
        );
      }
      if (url.endsWith("/get-session")) return Response.json({ user: USER, session: { id: "s1" } });
      throw new Error(`unexpected request: ${url}`);
    });
  });

  afterEach(() => {
    unmount();
    authTokenStore.clear();
    mock.restoreAll();
  });

  it("survives going to the sign-up page and back", async () => {
    const { click, address } = await openApp(withReturnUrl("/sign-in"));
    await click(auth.signIn.signUpLink);
    assert.equal(address(), withReturnUrl("/sign-up"));
    await click(auth.signUp.signInLink);
    assert.equal(address(), withReturnUrl("/sign-in"));
  });

  it("adds nothing to the address when no page was asked for", async () => {
    const { click, address } = await openApp("/sign-in");
    await click(auth.signIn.signUpLink);
    assert.equal(address(), "/sign-up");
    await click(auth.signUp.signInLink);
    assert.equal(address(), "/sign-in");
  });

  it("opens after a password sign-up and a skipped onboarding", async () => {
    const { visited, signUp, click, address } = await openApp(withReturnUrl("/sign-up"));
    await signUp();
    assert.equal(address(), withReturnUrl("/onboarding"));
    await click(onboarding.wizard.skip);
    assert.deepEqual(visited, [PAGE, withReturnUrl("/onboarding"), PAGE]);
  });

  it("opens after a completed onboarding", async () => {
    const { visited, click, choose } = await openApp(PAGE, "token");
    await choose("selfSelect");
    await click(onboarding.choosePath.selfSelect.cta);
    await choose("5");
    await click(onboarding.wizard.next);
    await choose("7");
    await click(onboarding.wizard.next);
    await click(onboarding.completion.cta);
    assert.deepEqual(visited, [withReturnUrl("/onboarding"), PAGE]);
  });

  it("is in the verification email's link, and behind the button back to sign-in", async () => {
    signUpToken = null;
    const { signUp, click, address } = await openApp(withReturnUrl("/sign-up"));
    await signUp();
    assert.equal(signUpBody?.callbackURL, `https://app.example.test${withReturnUrl("/sign-in")}`);
    await click(auth.checkEmail.backToSignIn);
    assert.equal(address(), withReturnUrl("/sign-in"));
  });

  for (const [returnUrl, expected] of [[PAGE, PAGE], ["https://evil.example/", "/questions"]] as const) {
    it(`goes along with a Google sign-up: ${returnUrl}`, async () => {
      Object.assign(window.location, { assign: () => {} });
      const { click } = await openApp(withReturnUrl("/sign-up", returnUrl));
      await click(auth.signUp.continueWithGoogle);
      const pending = JSON.parse(window.sessionStorage.getItem("wb_google_sign_in") ?? "null");
      assert.equal(pending?.returnUrl, expected);
    });
  }

  it("never leaves the app", async () => {
    const outside = "https://evil.example/";
    const { click, address } = await openApp(withReturnUrl("/sign-in", outside));
    await click(auth.signIn.signUpLink);
    assert.equal(address(), withReturnUrl("/sign-up", "/questions"));
    unmount();

    isOnboarded = true;
    const signUpPage = await openApp(withReturnUrl("/sign-up", outside));
    await signUpPage.signUp();
    assert.equal(signUpBody?.callbackURL, `https://app.example.test${withReturnUrl("/sign-in", "/questions")}`);
    assert.equal(signUpPage.address(), "/questions");
  });

  for (const returnUrl of ["/onboarding", withReturnUrl("/onboarding", "/onboarding"), "//evil.example", "https://evil.example/"]) {
    it(`opens /questions once when onboarding was given ${returnUrl}`, async () => {
      const { visited, click } = await openApp(withReturnUrl("/onboarding", returnUrl), "token");
      await click(onboarding.wizard.skip);
      assert.deepEqual(visited, ["/questions"]);
    });
  }
});
