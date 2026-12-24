
import './i18n'
import * as Sentry from "@sentry/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { setTokenGetter } from "./app/api-client";
import { isAuthCallbackPath } from "./app/auth/auth-callback-url";
import { AuthProvider } from "./app/auth/auth-context";
import { authTokenStore } from "./app/auth/auth-token-store";
import { queryClient } from "./app/query-client";
import { scrubSharedTokenFromSentryEvent } from "./app/shared-analytics-hygiene";
import { router } from "./router";
import "./styles/index.css";

setTokenGetter(() => Promise.resolve(authTokenStore.get()));

const sentryDsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.1,
    beforeSend(event) {
      return scrubSharedTokenFromSentryEvent(event);
    },
  });
}

const fbPixelId = import.meta.env.VITE_FB_PIXEL_ID as string | undefined;
if (fbPixelId) {
  // Facebook Pixel initialization
  const f = window as any;
  if (!f.fbq) {
    const n: any = f.fbq = function() { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) };
    if (!f._fbq) f._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    const t = document.createElement('script'); t.async = true;
    t.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(t);
  }
  f.fbq('init', fbPixelId);
  // Skip automatic PageView on /shared/*, on auth callbacks or when maintenance_bypass is present so tokens never hit FB.
  const hasBypassParam = new URLSearchParams(window.location.search).has('maintenance_bypass');
  const { pathname } = window.location;
  if (!pathname.startsWith('/shared/') && !isAuthCallbackPath(pathname) && !hasBypassParam) {
    f.fbq('track', 'PageView');
  }
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </QueryClientProvider>,
);
