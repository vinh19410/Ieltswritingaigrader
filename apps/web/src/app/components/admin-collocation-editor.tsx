import type { CollocationGroup } from "@writebuddy/contracts";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

/**
 * Client-side mirror of the API parser's group invariants: at least one group,
 * every group has at least one item, and category/phrase/meaning are required
 * after trim. Returns a Vietnamese error for the save footer, or null when the
 * draft is submittable.
 */
export function validateCollocationGroups(groups: CollocationGroup[]): string | null {
  if (groups.length < 1) return "Phải có ít nhất 1 nhóm collocation.";
  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i];
    if (!group.category.trim()) return `Nhóm ${i + 1}: category không được để trống.`;
    if (group.items.length < 1) return `Nhóm ${i + 1}: phải có ít nhất 1 collocation.`;
    for (let j = 0; j < group.items.length; j += 1) {
      const item = group.items[j];
      if (!item.phrase.trim()) return `Nhóm ${i + 1}, mục ${j + 1}: phrase không được để trống.`;
      if (!item.meaning.trim()) return `Nhóm ${i + 1}, mục ${j + 1}: meaning không được để trống.`;
    }
  }
  return null;
}

/**
 * Structured editor for cached collocation groups. Fully controlled: emits the
 * next full groups array. Groups and items are add/remove-able within the
 * parser's minimums (>=1 group, >=1 item per group) — those buttons disable at
 * the floor instead of letting a save 400.
 */
export function AdminCollocationEditor({
  groups,
  onChange,
}: {
  groups: CollocationGroup[];
  onChange: (next: CollocationGroup[]) => void;
}) {
  const replaceGroup = (index: number, next: CollocationGroup) => {
    onChange(groups.map((group, i) => (i === index ? next : group)));
  };

  return (
    <div className="space-y-4">
      {groups.map((group, groupIndex) => (
        <div key={groupIndex} className="space-y-3 rounded-md border p-3">
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <Label className="text-xs font-medium">Nhóm {groupIndex + 1} — category</Label>
              <Input
                value={group.category}
                onChange={(e) => replaceGroup(groupIndex, { ...group, category: e.target.value })}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={groups.length <= 1}
              onClick={() => onChange(groups.filter((_, i) => i !== groupIndex))}
            >
              Xóa nhóm
            </Button>
          </div>

          {group.items.map((item, itemIndex) => (
            <div key={itemIndex} className="flex items-end gap-2">
              <div className="flex-1 space-y-1.5">
                <Label className="text-xs font-medium">Phrase</Label>
                <Input
                  value={item.phrase}
                  onChange={(e) =>
                    replaceGroup(groupIndex, {
                      ...group,
                      items: group.items.map((existing, i) =>
                        i === itemIndex ? { ...existing, phrase: e.target.value } : existing,
                      ),
                    })
                  }
                />
              </div>
              <div className="flex-1 space-y-1.5">
                <Label className="text-xs font-medium">Meaning</Label>
                <Input
                  value={item.meaning}
                  onChange={(e) =>
                    replaceGroup(groupIndex, {
                      ...group,
                      items: group.items.map((existing, i) =>
                        i === itemIndex ? { ...existing, meaning: e.target.value } : existing,
                      ),
                    })
                  }
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={group.items.length <= 1}
                onClick={() =>
                  replaceGroup(groupIndex, {
                    ...group,
                    items: group.items.filter((_, i) => i !== itemIndex),
                  })
                }
              >
                Xóa
              </Button>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              replaceGroup(groupIndex, {
                ...group,
                items: [...group.items, { phrase: "", meaning: "" }],
              })
            }
          >
            Thêm collocation
          </Button>
        </div>
      ))}

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange([...groups, { category: "", items: [{ phrase: "", meaning: "" }] }])}
      >
        Thêm nhóm
      </Button>
    </div>
  );
}
