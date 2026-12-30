import { Rows3, Text } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { EssayViewMode } from "../../essay-view-mode";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";

const OPTIONS = [
  { mode: "sections", Icon: Rows3 },
  { mode: "free", Icon: Text },
] as const;

interface EssayViewModeToggleProps {
  value: EssayViewMode;
  onChange: (mode: EssayViewMode) => void;
  disabled?: boolean;
}

export function EssayViewModeToggle({ value, onChange, disabled }: EssayViewModeToggleProps) {
  const { t } = useTranslation("submission");

  return (
    <ToggleGroup
      type="single"
      role="radiogroup"
      variant="outline"
      value={value}
      // Pressing the current choice sends an empty value; one of the two always stays on.
      onValueChange={(next) => next && onChange(next as EssayViewMode)}
      disabled={disabled}
      aria-label={t("viewMode.label")}
    >
      {OPTIONS.map(({ mode, Icon }) => (
        <ToggleGroupItem
          key={mode}
          value={mode}
          className="flex-none px-3 text-xs data-[state=on]:bg-brand-soft data-[state=on]:text-brand-soft-foreground"
        >
          <Icon aria-hidden="true" />
          {t(`viewMode.${mode}`)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
