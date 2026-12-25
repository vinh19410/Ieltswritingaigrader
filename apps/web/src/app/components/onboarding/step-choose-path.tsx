import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { RadioGroup } from "../ui/radio-group";
import { RadioCard, StepActions, StepHeading } from "./onboarding-step-parts";

type Path = "entryTest" | "selfSelect";

interface StepChoosePathProps {
  onChooseEntryTest: () => void;
  onChooseSelfSelect: () => void;
}

export function StepChoosePath({ onChooseEntryTest, onChooseSelfSelect }: StepChoosePathProps) {
  const { t } = useTranslation("onboarding");
  const [path, setPath] = useState<Path>("entryTest");
  const headingId = useId();

  return (
    <div className="space-y-6">
      <StepHeading
        id={headingId}
        title={t("choosePath.title")}
        description={t("choosePath.subtitle")}
      />

      <RadioGroup
        aria-labelledby={headingId}
        value={path}
        onValueChange={(value) => setPath(value as Path)}
      >
        <RadioCard value="entryTest" className="items-start">
          <PathText title={t("choosePath.entryTest.title")} description={t("choosePath.entryTest.desc")}>
            <Badge variant="brand">{t("choosePath.entryTest.badge")}</Badge>
          </PathText>
        </RadioCard>
        <RadioCard value="selfSelect" className="items-start">
          <PathText
            title={t("choosePath.selfSelect.title")}
            description={t("choosePath.selfSelect.desc")}
          />
        </RadioCard>
      </RadioGroup>

      <StepActions>
        <Button
          type="button"
          size="lg"
          className="flex-1"
          onClick={path === "entryTest" ? onChooseEntryTest : onChooseSelfSelect}
        >
          {t(`choosePath.${path}.cta`)}
        </Button>
      </StepActions>
    </div>
  );
}

function PathText({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <span className="min-w-0 flex-1 space-y-1">
      <span className="flex flex-wrap items-center gap-2 text-[0.9375rem] leading-5 font-semibold">
        {title}
        {children}
      </span>
      <span className="block text-sm leading-5.5 text-muted-foreground">{description}</span>
    </span>
  );
}
