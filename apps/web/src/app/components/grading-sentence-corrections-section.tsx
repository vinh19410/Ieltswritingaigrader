import { useTranslation } from "react-i18next";
import { ArrowDown } from "lucide-react";
import type { InlineErrorCriterion } from "@writebuddy/contracts";
import type { GradingResult } from "../app-flow-store";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardTitle } from "./ui/card";

type SentenceCorrection = NonNullable<GradingResult["sentenceCorrections"]>[number];

/** Standard IELTS criterion short codes — presentation only, kept local to this table. */
const CRITERION_SHORT_CODE: Record<InlineErrorCriterion, string> = {
  taskResponse: "TR",
  coherenceCohesion: "CC",
  lexicalResource: "LR",
  grammaticalRange: "GRA",
};

/**
 * Task 2 sentence-rewrite table (examiner "Original → Problem(Criterion) → Rewrite").
 * Sits next to the annotated essay: it rewrites whole sentences, distinct from the
 * span-level inline errors. Renders nothing when the field is absent.
 */
function SentenceCorrectionCard({ item }: { item: SentenceCorrection }) {
  const { t } = useTranslation("common");

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm italic leading-relaxed text-muted-foreground line-through decoration-destructive/40">
            {item.original}
          </p>
          <Badge variant="outline" className="shrink-0">
            {CRITERION_SHORT_CODE[item.criterion] ?? item.criterion}
          </Badge>
        </div>
        <p className="text-sm leading-relaxed text-foreground">{item.problem}</p>
        <div className="rounded-md border-l-4 border-primary/50 bg-primary/5 px-3 py-2">
          <p className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-primary">
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            {t("grading.sentenceCorrections.rewriteLabel")}
          </p>
          <p className="text-sm font-medium leading-relaxed text-foreground">{item.rewrite}</p>
        </div>
      </CardContent>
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
    <section className="space-y-3 lg:col-span-2">
      <CardTitle className="text-lg">{t("grading.sentenceCorrections.title")}</CardTitle>
      <div className="grid gap-3 md:grid-cols-2">
        {sentenceCorrections.map((item, index) => (
          <SentenceCorrectionCard key={`sentence-${index}`} item={item} />
        ))}
      </div>
    </section>
  );
}
