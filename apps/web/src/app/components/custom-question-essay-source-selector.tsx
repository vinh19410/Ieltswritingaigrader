import { FileImage, FileText, Keyboard } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "./ui/badge";

const ESSAY_SOURCES = [
  { value: "text", icon: Keyboard, labelKey: "customQuestion.sourceText", enabled: true },
  { value: "handwriting", icon: FileImage, labelKey: "customQuestion.sourceHandwriting", enabled: false },
  { value: "document", icon: FileText, labelKey: "customQuestion.sourceDocument", enabled: false },
] as const;

export type CustomQuestionEssaySource = (typeof ESSAY_SOURCES)[number]["value"];

interface CustomQuestionEssaySourceSelectorProps {
  value: CustomQuestionEssaySource;
  onChange: (source: CustomQuestionEssaySource) => void;
  disabled?: boolean;
}

export function CustomQuestionEssaySourceSelector({
  value,
  onChange,
  disabled = false,
}: CustomQuestionEssaySourceSelectorProps) {
  const { t } = useTranslation("common");

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t("customQuestion.sourceLabel")}</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {ESSAY_SOURCES.map((source) => {
          const Icon = source.icon;
          const selected = value === source.value;

          return (
            <button
              key={source.value}
              type="button"
              disabled={disabled || !source.enabled}
              onClick={() => onChange(source.value)}
              className={`flex min-h-24 flex-col items-start justify-between rounded-lg border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${selected ? "border-primary bg-primary/5" : "hover:border-primary/50"}`}
            >
              <span className="flex w-full items-start justify-between gap-2">
                <Icon className="size-5 text-primary" />
                {!source.enabled && (
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {t("customQuestion.sourceUnavailable")}
                  </Badge>
                )}
              </span>
              <span className="text-sm font-medium">{t(source.labelKey)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
