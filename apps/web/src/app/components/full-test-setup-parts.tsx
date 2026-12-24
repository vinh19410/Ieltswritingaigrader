import type { ReactNode } from "react";
import { Clock, Coins, Maximize, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MAX_PROCTOR_WARNINGS } from "../hooks/exam-proctor-dom";
import { MeoCam } from "./meo-cam";
import type { WritingQuestion } from "./writing-questions";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader } from "./ui/card";

export function pickRandomQuestion(items: WritingQuestion[], fallback: WritingQuestion[]): WritingQuestion | null {
  const pool = items.length > 0 ? items : fallback;
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Every Full Test setup screen: the same heading, with that step's content below it. */
export function SetupShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation("common");

  return (
    <section className="space-y-5 rounded-xl border bg-card p-4 shadow-xs md:p-6">
      <div className="space-y-1.5">
        <h2 className="text-lg leading-7 font-bold">{t("fullTest.title")}</h2>
        <p className="text-sm leading-5.5 text-muted-foreground">{t("fullTest.subtitle")}</p>
        <p className="text-xs font-semibold text-brand-soft-foreground">{t("fullTest.badge")}</p>
      </div>
      {children}
    </section>
  );
}

/** What the learner agrees to before the clock starts. `gradings` is left out when they are not limited. */
export function ExamRules({ showGradingCost }: { showGradingCost: boolean }) {
  const { t } = useTranslation("questions");

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-brand-soft-border bg-brand-soft p-4 text-brand-soft-foreground sm:flex-row sm:items-center">
      <MeoCam pose="strict" size={64} className="shrink-0" />
      <div className="min-w-0 space-y-2">
        <h3 className="text-sm font-semibold">{t("fullTest.rulesTitle")}</h3>
        <ul className="space-y-1.5 text-sm leading-5.5">
          <Rule icon={Clock}>{t("fullTest.rules.time")}</Rule>
          {showGradingCost ? <Rule icon={Coins}>{t("fullTest.rules.gradings")}</Rule> : null}
          <Rule icon={Maximize}>{t("fullTest.rules.proctor", { count: MAX_PROCTOR_WARNINGS })}</Rule>
        </ul>
      </div>
    </div>
  );
}

function Rule({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <Icon className="mt-0.75 size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

export function SelectedQuestionPreview({ label, question }: {
  label: string;
  question: WritingQuestion;
}) {
  return (
    <Card>
      <CardHeader>
        <Badge variant="brand">{label}</Badge>
        <h4 lang="en" className="text-[0.9375rem] leading-5.5 font-semibold">{question.title}</h4>
      </CardHeader>
      <CardContent>
        <p lang="en" className="text-sm leading-5.5 text-muted-foreground">{question.prompt}</p>
      </CardContent>
    </Card>
  );
}
