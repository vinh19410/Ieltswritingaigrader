"use client";

import { useSyncExternalStore } from "react";
import { Toaster as Sonner, ToasterProps } from "sonner";

function subscribeToRootClass(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/**
 * The app's colours switch on the `.dark` class (see styles/theme.css), not on
 * the OS preference, so toasts must follow the same signal to stay readable.
 */
function useAppTheme(): "light" | "dark" {
  return useSyncExternalStore(
    subscribeToRootClass,
    () => (document.documentElement.classList.contains("dark") ? "dark" : "light"),
    () => "light",
  );
}

const Toaster = ({ ...props }: ToasterProps) => {
  const theme = useAppTheme();

  return (
    <Sonner
      theme={theme}
      // Bottom right belongs to the feedback button, bottom left to submit actions.
      position="top-center"
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
