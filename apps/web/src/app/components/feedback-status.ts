import type { FeedbackStatus } from "@writebuddy/contracts";

/**
 * Single normalization point for feedback triage status on the admin UI.
 * `undefined` means the web bundle is deployed ahead of the API (item lacks the
 * field) — it must read as "pending" everywhere, never crash the render.
 */
export function normalizeFeedbackStatus(status: FeedbackStatus | undefined): FeedbackStatus {
  return status ?? "pending";
}

export function feedbackStatusLabel(status: FeedbackStatus | undefined): string {
  return status === "processed" ? "Đã xử lý" : "Chưa xử lý";
}

export function feedbackStatusBadgeVariant(
  status: FeedbackStatus | undefined,
): "outline" | "default" {
  return status === "processed" ? "default" : "outline";
}
