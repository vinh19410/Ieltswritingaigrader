import type { ReactNode } from "react";
import { MonitorSmartphone, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useMediaQuery } from "../hooks/use-media-query";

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

export function ProductDeviceGuard({ children }: { children: ReactNode }) {
  const { t } = useTranslation("common");
  const isPhone = useMediaQuery("(pointer: coarse) and (max-width: 767px)");
  const isPortraitTablet = useMediaQuery(
    "(pointer: coarse) and (min-width: 768px) and (max-width: 1279px) and (orientation: portrait)",
  );

  if (isPhone) {
    return (
      <ProductDeviceNotice
        icon={<MonitorSmartphone className="size-10" aria-hidden="true" />}
        title={t("grading.deviceGuard.phoneTitle")}
        description={t("grading.deviceGuard.phoneDesc")}
      />
    );
  }

  if (isPortraitTablet) {
    return (
      <ProductDeviceNotice
        icon={<RotateCcw className="size-10" aria-hidden="true" />}
        title={t("grading.deviceGuard.rotateTitle")}
        description={t("grading.deviceGuard.rotateDesc")}
      />
    );
  }

  return children;
}

function ProductDeviceNotice({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 py-10">
      <section className="flex max-w-md flex-col items-center gap-4 text-center">
        <div className="flex size-16 items-center justify-center rounded-full border bg-muted text-muted-foreground">
          {icon}
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-normal text-foreground">{title}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </section>
    </main>
  );
}
