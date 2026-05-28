import { createFileRoute } from "@tanstack/react-router";
import { ErrorTracking } from "../../app/components/ErrorTracking";

export const Route = createFileRoute("/_app/tracking")({
  component: ErrorTracking,
});
