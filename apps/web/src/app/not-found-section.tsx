import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { EmptyState, StatePage } from "./components/empty-state";
import { Button } from "./components/ui/button";

export function NotFoundSection() {
  const { t } = useTranslation("shell");

  return (
    <StatePage>
      <EmptyState
        headingLevel={1}
        title={t("notFound.title")}
        description={t("notFound.description")}
        action={
          <Button asChild>
            <Link to="/questions">{t("backToQuestions")}</Link>
          </Button>
        }
      />
    </StatePage>
  );
}
