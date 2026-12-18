
import './i18n'
import * as Sentry from "@sentry/react";
import { ClerkProvider } from "@clerk/clerk-react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { queryClient } from "./app/query-client";
import { scrubSharedTokenFromSentryEvent } from "./app/shared-analytics-hygiene";
import { router } from "./router";
import "./styles/index.css";

const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string;

if (!CLERK_PUBLISHABLE_KEY) {
  throw new Error('VITE_CLERK_PUBLISHABLE_KEY environment variable is required');
}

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
  // Skip automatic PageView on /shared/* or when maintenance_bypass is present so tokens never hit FB.
  const hasBypassParam = new URLSearchParams(window.location.search).has('maintenance_bypass');
  if (!window.location.pathname.startsWith('/shared/') && !hasBypassParam) {
    f.fbq('track', 'PageView');
  }
}

createRoot(document.getElementById("root")!).render(
  <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY}>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </ClerkProvider>,
);
