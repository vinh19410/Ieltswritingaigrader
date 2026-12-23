import { useTranslation } from "react-i18next";
import { ESSAY_CONTENT_MAX_LENGTH } from "@writebuddy/contracts";
import { isEssayTooLong } from "../essay-length";

/** Shows how far over the limit the essay is; renders nothing while it fits. */
export function EssayLengthNotice({ content }: { content: string }) {
  const { t } = useTranslation("submission");
  if (!isEssayTooLong(content)) return null;
  return (
    <span className="text-xs font-medium tabular-nums text-destructive">
      {t("characterCount", { length: content.length, limit: ESSAY_CONTENT_MAX_LENGTH })}
    </span>
  );
}
