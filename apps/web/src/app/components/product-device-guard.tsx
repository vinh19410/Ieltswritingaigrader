import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { MonitorSmartphone, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useMediaQuery } from "../hooks/use-media-query";
import { StateIcon, StatePage, StatePanel } from "./empty-state";
import { Button } from "./ui/button";

export type ProductDeviceGuardState = "supported" | "unsupported-phone" | "rotate-tablet";

export function getProductDeviceGuardState({
  coarsePointer,
  width,
  orientation,
}: {
  coarsePointer: boolean;
  width: number;
  orientation: "portrait" | "landscape";
}): ProductDeviceGuardState {
  if (!coarsePointer) return "supported";
  if (width < 768) return "unsupported-phone";
  if (width < 1280 && orientation === "portrait") return "rotate-tablet";
  return "supported";
}

/** The two places where an essay gets written. Everything else opens on any screen. */
export function requiresWritingDevice(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "");
  return path === "/full-test" || path.startsWith("/submit/");
}

/** What this screen can do in the writing room, kept up to date as it rotates or resizes. */
export function useProductDeviceState(): ProductDeviceGuardState {
  const isPhone = useMediaQuery("(pointer: coarse) and (max-width: 767px)");
  const isPortraitTablet = useMediaQuery(
    "(pointer: coarse) and (min-width: 768px) and (max-width: 1279px) and (orientation: portrait)",
  );

  if (isPhone) return "unsupported-phone";
  if (isPortraitTablet) return "rotate-tablet";
  return "supported";
}

/**
 * Replaces `children` with a notice on screens too small to write on. Keep one
 * guard mounted and switch `enabled` per route: swapping the guard itself would
 * remount the page and drop its state.
 */
export function ProductDeviceGuard({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation("shell");
  const state = useProductDeviceState();

  if (!enabled || state === "supported") return children;

  const isPhone = state === "unsupported-phone";

  return (
    <StatePage>
      <StatePanel
        headingLevel={1}
        visual={<StateIcon>{isPhone ? <MonitorSmartphone /> : <RotateCcw />}</StateIcon>}
        title={isPhone ? t("deviceGuard.phoneTitle") : t("deviceGuard.rotateTitle")}
        description={isPhone ? t("deviceGuard.phoneDesc") : t("deviceGuard.rotateDesc")}
        action={
          <Button asChild>
            <Link to="/questions">{t("backToQuestions")}</Link>
          </Button>
        }
      />
    </StatePage>
  );
}
