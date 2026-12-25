import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "./ui/card";

export function shouldShowStrengthsSummary(
  strengthsSummary: string[] | undefined,
): strengthsSummary is string[] {
  return Array.isArray(strengthsSummary)
    && strengthsSummary.length >= 5
    && strengthsSummary.length <= 7
    && strengthsSummary.every((item) => item.trim().length > 0);
}

export function GradingStrengthsSummarySection({
  strengthsSummary,
}: {
  strengthsSummary: string[];
}) {
  const { t } = useTranslation("common");

  if (!shouldShowStrengthsSummary(strengthsSummary)) {
    return null;
  }

  return (
    <Card className="gap-3 px-5 py-4">
      <div className="space-y-0.5">
        <h2 className="text-base leading-6 font-semibold">{t("grading.strengthsSummary.title")}</h2>
        <p className="text-[0.8125rem] leading-5 text-muted-foreground">
          {t("grading.strengthsSummary.subtitle")}
        </p>
      </div>
      <ul className="grid gap-x-6 gap-y-2 @3xl:grid-cols-2">
        {strengthsSummary.map((item, index) => (
          <li key={`${index}-${item.slice(0, 24)}`} className="flex gap-2 text-sm leading-5.5">
            <Check
              className="mt-0.75 size-4 shrink-0 text-success-soft-foreground"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words">{item}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
