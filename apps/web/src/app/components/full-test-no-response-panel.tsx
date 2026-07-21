import { useTranslation } from "react-i18next";
import { FileX2, RotateCcw } from "lucide-react";
import type { QuestionSummary } from "../app-flow-store";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";

export function FullTestNoResponsePanel({
  question,
  onNewEssay,
}: {
  question?: QuestionSummary | null;
  onNewEssay: () => void;
}) {
  const { t } = useTranslation("common");

  return (
    <Card>
      <CardContent className="flex min-h-72 flex-col items-center justify-center gap-4 py-10 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-muted">
          <FileX2 className="size-7 text-muted-foreground" aria-hidden="true" />
        </div>
        <div className="max-w-xl space-y-2">
          <h2 className="text-xl font-semibold">{t("fullTest.results.noResponseTitle")}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("fullTest.results.noResponseDescription")}
          </p>
          {question ? (
            <p className="rounded-lg border bg-muted/30 px-4 py-3 text-left text-sm">
              {question.prompt}
            </p>
          ) : null}
        </div>
        <Button className="gap-2" onClick={onNewEssay}>
          <RotateCcw className="size-4" aria-hidden="true" />
          {t("fullTest.results.retry")}
        </Button>
      </CardContent>
    </Card>
  );
}
