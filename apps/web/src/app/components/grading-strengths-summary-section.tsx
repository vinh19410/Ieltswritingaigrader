import { Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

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
    <Card className="lg:col-span-2">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="size-4 text-primary" aria-hidden="true" />
          {t("grading.strengthsSummary.title")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("grading.strengthsSummary.subtitle")}
        </p>
      </CardHeader>
      <CardContent>
        <ul className="list-disc space-y-2 pl-5">
          {strengthsSummary.map((item, index) => (
            <li key={`${index}-${item.slice(0, 24)}`} className="text-sm leading-relaxed text-foreground">
              {item}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
