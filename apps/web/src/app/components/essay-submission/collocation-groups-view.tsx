import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { CollocationGroup } from "@writebuddy/contracts";

/**
 * Props-only renderer for cached collocation groups (no fetch, no static
 * fallback): the student panel keeps its own public fetch + fallback decision,
 * the admin console renders its admin-API cache through the same view.
 */
export function CollocationGroupsView({ groups }: { groups: CollocationGroup[] }) {
  return (
    <div className="space-y-5">
      {groups.map((group, i) => (
        <CollocationGroupSection key={i} group={group} />
      ))}
    </div>
  );
}

function CollocationGroupSection({ group }: { group: CollocationGroup }) {
  const { t } = useTranslation("studio");
  const handleCopy = async (phrase: string) => {
    try {
      await navigator.clipboard.writeText(phrase);
      toast.success(t("collocations.copied"));
    } catch {
      toast.error(t("submission:toast.copyFailed"));
    }
  };

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-foreground">{group.category}</p>
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {group.items.map((item, j) => (
          <li key={j}>
            <button
              type="button"
              onClick={() => void handleCopy(item.phrase)}
              className="group flex w-full cursor-pointer items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-brand-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring pointer-coarse:min-h-11"
            >
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span lang="en" className="block text-sm leading-5 font-medium text-foreground">{item.phrase}</span>
                <span className="block text-xs leading-4.5 text-muted-foreground">{item.meaning}</span>
              </span>
              <span className="sr-only">{t("collocations.copyAction")}</span>
              <Copy
                className="mt-0.5 size-3.5 shrink-0 text-muted-foreground group-hover:text-brand-soft-foreground"
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
