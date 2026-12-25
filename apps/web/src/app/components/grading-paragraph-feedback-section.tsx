import { useTranslation } from "react-i18next";
import type { GradingResult } from "../app-flow-store";
import { Card } from "./ui/card";
import { cn } from "./ui/utils";

type ParagraphFeedback = NonNullable<GradingResult["paragraphFeedback"]>[number];

function ParagraphFeedbackCard({ item }: { item: ParagraphFeedback }) {
  const { t } = useTranslation("results");

  return (
    <Card className="h-full gap-3 px-5 py-4">
      <h3 className="text-sm leading-5.5 font-semibold">
        {t(`paragraphs.names.${item.paragraph}`, { defaultValue: item.paragraph })}
      </h3>
      <blockquote
        lang="en"
        className="border-l-2 border-border-strong pl-3 font-serif text-sm leading-5.5 break-words text-muted-foreground"
      >
        {item.quote}
      </blockquote>
      <p className="text-sm leading-5.5 break-words">{item.comment}</p>
      <div className="mt-auto rounded-lg border border-success-soft-border bg-success-soft px-3.5 py-2.5">
        <p className="text-xs leading-4.5 font-semibold text-success-soft-foreground">
          {t("paragraphs.rewriteLabel", { defaultValue: "Gợi ý viết lại" })}
        </p>
        <p lang="en" className="mt-1 text-sm leading-5.5 break-words">
          {item.rewrite}
        </p>
      </div>
    </Card>
  );
}

export function GradingParagraphFeedbackSection({
  feedback,
}: {
  feedback?: GradingResult["paragraphFeedback"];
}) {
  const { t } = useTranslation("results");

  if (!feedback || feedback.length === 0) return null;

  return (
    <section className="space-y-3">
      <h2 className="text-base leading-6 font-semibold">
        {t("paragraphs.title", { defaultValue: "Phân tích từng đoạn văn" })}
      </h2>
      <ul className={cn("grid gap-3", feedback.length > 1 && "@3xl:grid-cols-2")}>
        {feedback.map((item, index) => (
          <li key={`${item.paragraph}-${index}`} className="min-w-0">
            <ParagraphFeedbackCard item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
