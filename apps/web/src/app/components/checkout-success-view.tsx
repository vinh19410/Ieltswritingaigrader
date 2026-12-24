import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { EmptyState } from "./empty-state";
import { Button } from "./ui/button";

export function CheckoutSuccessView() {
  const { t } = useTranslation("billing");

  return (
    <div role="status" className="flex flex-1 items-center justify-center">
      <EmptyState
        pose="cheer"
        headingLevel={1}
        title={t("checkout.success.title")}
        description={t("checkout.success.description")}
        action={
          <Button asChild size="lg">
            <Link to="/">{t("checkout.success.home")}</Link>
          </Button>
        }
      />
    </div>
  );
}
