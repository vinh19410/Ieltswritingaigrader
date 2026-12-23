import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { CollocationGroup } from "@writebuddy/contracts";
import { Badge } from "../ui/badge";

/**
 * Props-only renderer for cached collocation groups (no fetch, no static
 * fallback): the student panel keeps its own public fetch + fallback decision,
 * the admin console renders its admin-API cache through the same view.
 */
export function CollocationGroupsView({ groups }: { groups: CollocationGroup[] }) {
  return (
    <div className="space-y-4">
      {groups.map((group, i) => (
        <CollocationGroupSection key={i} group={group} />
      ))}
    </div>
  );
}

function CollocationGroupSection({ group }: { group: CollocationGroup }) {
  const { t } = useTranslation("submission");
  const handleCopy = (phrase: string) => {
    navigator.clipboard
      .writeText(phrase)
      .then(() => toast(t("toast.copied")))
      .catch(() => toast.error(t("toast.copyFailed")));
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{group.category}</p>
      <div className="flex flex-wrap gap-1.5">
        {group.items.map((item, j) => (
          <Badge
            key={j}
            asChild
            variant="secondary"
            className="w-auto max-w-full min-w-0 shrink cursor-pointer flex-col items-start justify-start gap-0.5 overflow-visible whitespace-normal break-words py-1 text-left text-xs leading-tight [overflow-wrap:anywhere] hover:bg-primary hover:text-primary-foreground transition-colors"
          >
            <button type="button" onClick={() => handleCopy(item.phrase)}>
              <span>{item.phrase}</span>
              <span className="text-[10px] font-normal opacity-70">{item.meaning}</span>
            </button>
          </Badge>
        ))}
      </div>
    </div>
  );
}
