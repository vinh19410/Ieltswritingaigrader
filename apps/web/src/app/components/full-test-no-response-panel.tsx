import { useTranslation } from "react-i18next";
import { FileX2, RotateCcw } from "lucide-react";
import type { QuestionSummary } from "../app-flow-store";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { StateIcon, StatePanel } from "./empty-state";

export function FullTestNoResponsePanel({
  question,
  onNewEssay,
}: {
  question?: QuestionSummary | null;
  onNewEssay: () => void;
}) {
  const { t } = useTranslation("common");

  return (
    <Card className="h-fit">
      <StatePanel
        className="max-w-xl"
        visual={
          <StateIcon>
            <FileX2 />
          </StateIcon>
        }
        title={t("fullTest.results.noResponseTitle")}
        description={t("fullTest.results.noResponseDescription")}
        action={
          <>
            {question ? (
              <p
                lang="en"
                className="w-full rounded-lg border bg-muted px-4 py-3 text-left text-sm leading-5.5 whitespace-pre-wrap"
              >
                {question.prompt}
              </p>
            ) : null}
            <Button onClick={onNewEssay}>
              <RotateCcw aria-hidden="true" />
              {t("fullTest.results.retry")}
            </Button>
          </>
        }
      />
    </Card>
  );
}
