import { useTranslation } from "react-i18next";
import type { GradingResult } from "../app-flow-store";
import { CardTitle } from "./ui/card";

type VocabularyEnhancement = NonNullable<GradingResult["vocabularyEnhancements"]>[number];

function VocabularyCard({ item }: { item: VocabularyEnhancement }) {
  return (
    <div className="rounded-lg border bg-card p-4 space-y-2">
      <div className="flex items-baseline gap-2 flex-wrap">
        <span className="font-semibold text-primary">{item.word}</span>
        <span className="text-sm text-muted-foreground">— {item.meaningVi}</span>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground italic">
        {item.exampleSentenceWithBlank}
      </p>
    </div>
  );
}

export function GradingVocabularyEnhancementsSection({
  enhancements,
}: {
  enhancements?: GradingResult["vocabularyEnhancements"];
}) {
  const { t } = useTranslation("results");
  if (!enhancements || enhancements.length === 0) return null;

  return (
    <section className="space-y-3 xl:col-span-2">
      <CardTitle className="text-lg">{t("vocabulary.title")}</CardTitle>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {enhancements.map((item, index) => (
          <VocabularyCard key={`${item.word}-${index}`} item={item} />
        ))}
      </div>
    </section>
  );
}
