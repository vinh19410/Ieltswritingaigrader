import { useTranslation } from "react-i18next";
import type { InlineErrorCriterion } from "@writebuddy/contracts";
import type { GradingResult } from "../app-flow-store";
import { LabelledText } from "./grading-criteria-inline-errors";
import { CRITERION_STYLES } from "./grading-inline-error-criterion-styles";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";
import { cn } from "./ui/utils";

type SentenceCorrection = NonNullable<GradingResult["sentenceCorrections"]>[number];

/** Standard IELTS criterion short codes — presentation only, kept local to this table. */
const CRITERION_SHORT_CODE: Record<InlineErrorCriterion, string> = {
  taskResponse: "TR",
  coherenceCohesion: "CC",
  lexicalResource: "LR",
  grammaticalRange: "GRA",
};

/**
 * Whole sentences rewritten, distinct from the span-level inline errors.
 * Renders nothing when the field is absent.
 */
function SentenceCorrectionCard({ item }: { item: SentenceCorrection }) {
  const { t } = useTranslation(["common", "results"]);

  return (
    <Card className="h-full gap-2 px-4 py-3.5">
      <Badge
        className={cn("self-start", (CRITERION_STYLES[item.criterion] ?? CRITERION_STYLES.uncategorized).badgeClass)}
      >
        {CRITERION_SHORT_CODE[item.criterion] ?? item.criterion}
      </Badge>
      <LabelledText label={t("results:errors.original")} className="text-danger-soft-foreground line-through">
        {item.original}
      </LabelledText>
      <LabelledText label={t("results:errors.fix")} className="font-semibold text-success-soft-foreground">
        {item.rewrite}
      </LabelledText>
      <p className="text-[0.8125rem] leading-5 break-words text-muted-foreground">{item.problem}</p>
    </Card>
  );
}

export function GradingSentenceCorrectionsSection({
  sentenceCorrections,
}: {
  sentenceCorrections?: GradingResult["sentenceCorrections"];
}) {
  const { t } = useTranslation("common");

  if (!sentenceCorrections || sentenceCorrections.length === 0) return null;

  return (
    <section className="space-y-3">
      <h2 className="text-base leading-6 font-semibold">{t("grading.sentenceCorrections.title")}</h2>
      <ul className={cn("grid gap-3", sentenceCorrections.length > 1 && "@3xl:grid-cols-2")}>
        {sentenceCorrections.map((item, index) => (
          <li key={`sentence-${index}`} className="min-w-0">
            <SentenceCorrectionCard item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
