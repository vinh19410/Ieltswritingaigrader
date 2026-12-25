"use client";

import { useSyncExternalStore } from "react";
import { Toaster as Sonner, ToasterProps } from "sonner";

function subscribeToRootClass(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

export function readRootTheme(root: Pick<Element, "classList">): "light" | "dark" {
  return root.classList.contains("dark") ? "dark" : "light";
}

/**
 * Border and icon colour per toast type. Setting the variable on the toast beats
 * the one on the list; Sonner's own stylesheet is unlayered, so a plain border
 * utility would lose to it.
 */
const TOAST_CLASS_NAMES = {
  success:
    "[--normal-border:var(--success-soft-border)] [&_[data-icon]]:text-success-soft-foreground",
  info: "[--normal-border:var(--brand-soft-border)] [&_[data-icon]]:text-brand-soft-foreground",
  warning:
    "[--normal-border:var(--warning-soft-border)] [&_[data-icon]]:text-warning-soft-foreground",
  error:
    "[--normal-border:var(--danger-soft-border)] [&_[data-icon]]:text-danger-soft-foreground",
};

/**
 * The app's colours switch on the `.dark` class (see styles/theme.css), not on
 * the OS preference, so toasts must follow the same signal to stay readable.
 */
function useAppTheme(): "light" | "dark" {
  return useSyncExternalStore(
    subscribeToRootClass,
    () => readRootTheme(document.documentElement),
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
      toastOptions={{ classNames: TOAST_CLASS_NAMES }}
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
