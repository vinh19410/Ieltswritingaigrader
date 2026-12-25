import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslation } from "react-i18next";
import { THEME_TOGGLE_ENABLED } from "../theme-config";
import { Button } from "./ui/button";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "./ui/dropdown-menu";

const THEME_CHOICES = ["light", "dark", "system"] as const;

/** Light, dark or system, as a radio group inside an open dropdown menu. */
export function ThemeMenuItems() {
  return THEME_TOGGLE_ENABLED ? <ThemeRadioGroup /> : null;
}

/** Icon button that switches between light and dark, for pages without an account menu. */
export function ThemeToggleButton({ className }: { className?: string }) {
  return THEME_TOGGLE_ENABLED ? <ThemeButton className={className} /> : null;
}

function ThemeRadioGroup() {
  const { t } = useTranslation("shell");
  const { theme, setTheme } = useTheme();

  return (
    <>
      <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
        {t("theme.label")}
      </DropdownMenuLabel>
      <DropdownMenuRadioGroup value={theme} onValueChange={setTheme} aria-label={t("theme.label")}>
        {THEME_CHOICES.map((choice) => (
          <DropdownMenuRadioItem key={choice} value={choice} className="min-h-11">
            {t(`theme.${choice}`)}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}

function ThemeButton({ className }: { className?: string }) {
  const { t } = useTranslation("shell");
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={className}
      aria-label={isDark ? t("theme.switchToLight") : t("theme.switchToDark")}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  );
}
