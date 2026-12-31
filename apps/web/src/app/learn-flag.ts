import { redirect } from "@tanstack/react-router";

/**
 * Whether learners see the writing course. Off unless the build turns it on, so a release does not
 * open it by accident. This is a build-time option, so changing it takes a new deploy.
 */
export function isLearnEnabled(): boolean {
  return import.meta.env?.VITE_LEARN_ENABLED === "true";
}

/** For `beforeLoad`: saved links and reminder emails may still lead to the course while it is hidden. */
export function redirectWhenLearnIsHidden(): void {
  if (!isLearnEnabled()) throw redirect({ to: "/questions", replace: true });
}
