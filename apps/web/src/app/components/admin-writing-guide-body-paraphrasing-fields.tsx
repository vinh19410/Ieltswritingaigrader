import type { GuideSection } from "@writebuddy/contracts";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Textarea } from "./ui/textarea";

type BodySection = Extract<GuideSection, { kind: "body" }>;
type ParaphrasingSection = Extract<GuideSection, { kind: "paraphrasing" }>;

/** Idea-chain field keys; labels are the capitalized keys (idea → Idea …). */
const IDEA_FIELDS = ["idea", "explain", "example", "effect"] as const;
const ideaFieldLabel = (key: (typeof IDEA_FIELDS)[number]) =>
  key.charAt(0).toUpperCase() + key.slice(1);

function FieldText({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      <Textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/**
 * Task 2 body editor: title + topic sentence + the locked 1-2 ideas (the
 * schema caps ideas at 2 — no add/remove) + the and/or connector, which only
 * joins two ideas and is therefore offered exactly when both slots are filled.
 */
export function BodyFields({
  section,
  onReplace,
}: {
  section: BodySection;
  onReplace: (next: BodySection) => void;
}) {
  const replaceIdea = (
    ideaIndex: number,
    key: (typeof IDEA_FIELDS)[number],
    value: string,
  ) => {
    onReplace({
      ...section,
      ideas: section.ideas.map((idea, i) =>
        i === ideaIndex ? { ...idea, [key]: value } : idea,
      ),
    });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label className="text-xs font-medium">Tiêu đề</Label>
        <Input
          value={section.title}
          onChange={(e) => onReplace({ ...section, title: e.target.value })}
        />
      </div>
      <FieldText
        label="Topic sentence"
        value={section.topicSentence}
        onChange={(topicSentence) => onReplace({ ...section, topicSentence })}
      />
      {section.ideas.map((idea, ideaIndex) => (
        <div key={ideaIndex} className="space-y-3 rounded-md border bg-muted/20 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Ý {ideaIndex + 1}
          </p>
          {IDEA_FIELDS.map((key) => (
            <FieldText
              key={key}
              label={ideaFieldLabel(key)}
              value={idea[key]}
              onChange={(value) => replaceIdea(ideaIndex, key, value)}
            />
          ))}
        </div>
      ))}
      {section.ideas.length === 2 && (
        <div className="space-y-1.5">
          <Label className="text-xs font-medium">Connector</Label>
          <Select
            value={section.connector ?? "and"}
            onValueChange={(connector) =>
              onReplace({ ...section, connector: connector as "and" | "or" })
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="and">AND</SelectItem>
              <SelectItem value="or">OR</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
}

/**
 * Paraphrasing editor: free-form chain/step editing — steps are add/removeable
 * within a chain (min 2) and chains are add/removeable (min 1). The section
 * itself stays locked in the scaffold.
 */
export function ParaphrasingFields({
  section,
  onReplace,
}: {
  section: ParaphrasingSection;
  onReplace: (next: ParaphrasingSection) => void;
}) {
  const replaceChain = (chainIndex: number, chain: string[]) => {
    onReplace({
      ...section,
      chains: section.chains.map((existing, i) => (i === chainIndex ? chain : existing)),
    });
  };

  return (
    <div className="space-y-3">
      {section.chains.map((chain, chainIndex) => (
        <div key={chainIndex} className="space-y-2 rounded-md border bg-muted/20 p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Chuỗi {chainIndex + 1}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={section.chains.length <= 1}
              onClick={() =>
                onReplace({
                  ...section,
                  chains: section.chains.filter((_, i) => i !== chainIndex),
                })
              }
            >
              Xóa chuỗi
            </Button>
          </div>
          {chain.map((step, stepIndex) => (
            <div key={stepIndex} className="flex items-center gap-2">
              <Input
                value={step}
                onChange={(e) =>
                  replaceChain(
                    chainIndex,
                    chain.map((existing, i) => (i === stepIndex ? e.target.value : existing)),
                  )
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={chain.length <= 2}
                onClick={() => replaceChain(chainIndex, chain.filter((_, i) => i !== stepIndex))}
              >
                Bỏ bước
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => replaceChain(chainIndex, [...chain, ""])}
          >
            Thêm bước
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onReplace({ ...section, chains: [...section.chains, ["", ""]] })}
      >
        Thêm chuỗi
      </Button>
    </div>
  );
}
