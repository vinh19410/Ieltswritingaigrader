import { isAuthCallbackPath } from "./auth/auth-callback-url";
import { hasSecretInAddress } from "./shared-analytics-hygiene";

type Fbq = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
  disablePushState?: boolean;
};

type PixelWindow = Window & { fbq?: Fbq; _fbq?: Fbq };

/**
 * Loads the Pixel and reports this page view. Facebook's script adds the address bar to
 * every event as it is, with no way to change it. So it must send nothing on its own
 * (page views on history changes, button clicks), and nothing at all from an address
 * with a secret in it.
 */
export function startFacebookPixel(pixelId: string): void {
  const win = window as PixelWindow;
  const fbq = win.fbq ?? loadPixelScript(win);
  fbq.disablePushState = true;
  fbq("set", "autoConfig", false, pixelId);
  fbq("init", pixelId);

  const { href, pathname } = win.location;
  if (!hasSecretInAddress(href) && !isAuthCallbackPath(pathname)) fbq("track", "PageView");
}

function loadPixelScript(win: PixelWindow): Fbq {
  const fbq = ((...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  }) as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  win.fbq = fbq;
  win._fbq ??= fbq;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  return fbq;
}
