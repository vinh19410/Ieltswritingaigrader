import type { GradingResult } from "../app-flow-store";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

type ParagraphFeedback = NonNullable<GradingResult["paragraphFeedback"]>[number];

const PARAGRAPH_LABELS: Record<string, string> = {
  introduction: "Giới thiệu",
  overview: "Tổng quan",
  body1: "Thân bài 1",
  body2: "Thân bài 2",
  conclusion: "Kết luận",
};

function ParagraphFeedbackCard({ item }: { item: ParagraphFeedback }) {
  const label = PARAGRAPH_LABELS[item.paragraph] ?? item.paragraph;

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-base">{label}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <blockquote className="border-l-4 border-primary/40 bg-muted/30 px-4 py-3 text-sm italic leading-relaxed text-muted-foreground">
          {item.quote}
        </blockquote>
        <p className="text-sm leading-relaxed">{item.comment}</p>
        <div className="rounded-md border bg-background px-4 py-3">
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Gợi ý viết lại</p>
          <p className="text-sm leading-relaxed text-foreground">{item.rewrite}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export function GradingParagraphFeedbackSection({
  feedback,
}: {
  feedback?: GradingResult["paragraphFeedback"];
}) {
  if (!feedback || feedback.length === 0) return null;

  return (
    <section className="space-y-3 lg:col-span-2">
      <CardTitle className="text-lg">Phân tích từng đoạn văn</CardTitle>
      <div className="grid gap-3 md:grid-cols-2">
        {feedback.map((item, index) => (
          <ParagraphFeedbackCard key={`${item.paragraph}-${index}`} item={item} />
        ))}
      </div>
    </section>
  );
}
