import type {
  FullTestDisplayResult,
  FullTestNoResponseDisplayResult,
} from "../app-flow-store";

export function isNoResponseResult(
  result: FullTestDisplayResult | null,
): result is FullTestNoResponseDisplayResult {
  return Boolean(result && "status" in result && result.status === "no_response");
}

export function getFullTestTaskBand(result: FullTestDisplayResult | null): number | null {
  if (!result) return null;
  return isNoResponseResult(result) ? 0 : result.overallBand;
}
