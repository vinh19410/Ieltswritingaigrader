import { useState } from "react";
import { Textarea } from "../ui/textarea";
import { Label } from "../ui/label";

interface StructuredEssayFormProps {
  taskType: "task1" | "task2";
  sections: EssaySection[];
  onChange: (sections: EssaySection[]) => void;
}

export interface EssaySection {
  id: string;
  label: string;
  placeholder: string;
  content: string;
}

export function getDefaultSections(taskType: "task1" | "task2"): EssaySection[] {
  if (taskType === "task1") {
    return [
      { id: "introduction", label: "Introduction", placeholder: "Paraphrase đề bài và giới thiệu tổng quan...", content: "" },
      { id: "overview", label: "Overview", placeholder: "Nêu 2-3 xu hướng/đặc điểm nổi bật nhất...", content: "" },
      { id: "body1", label: "Body 1", placeholder: "Mô tả chi tiết nhóm dữ liệu thứ nhất...", content: "" },
      { id: "body2", label: "Body 2", placeholder: "Mô tả chi tiết nhóm dữ liệu thứ hai...", content: "" },
    ];
  }
  return [
    { id: "introduction", label: "Introduction", placeholder: "Paraphrase đề bài và nêu quan điểm...", content: "" },
    { id: "body1", label: "Body 1", placeholder: "Luận điểm chính + ví dụ...", content: "" },
    { id: "body2", label: "Body 2", placeholder: "Luận điểm phụ hoặc phản biện + ví dụ...", content: "" },
    { id: "conclusion", label: "Conclusion", placeholder: "Tóm tắt và nhấn mạnh quan điểm...", content: "" },
  ];
}

export function StructuredEssayForm({ sections, onChange }: StructuredEssayFormProps) {
  const [focusedSection, setFocusedSection] = useState<string | null>(null);

  const handleSectionChange = (id: string, value: string) => {
    onChange(sections.map((s) => (s.id === id ? { ...s, content: value } : s)));
  };

  const totalWords = sections.reduce((sum, s) => {
    return sum + s.content.split(/\s+/).filter((w) => w.length > 0).length;
  }, 0);

  return (
    <div className="space-y-4">
      {sections.map((section) => (
        <div key={section.id} className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label
              htmlFor={section.id}
              className={`text-sm font-medium transition-colors ${
                focusedSection === section.id ? "text-primary" : ""
              }`}
            >
              {section.label}
            </Label>
            <span className="text-xs text-muted-foreground">
              {section.content.split(/\s+/).filter((w) => w.length > 0).length} từ
            </span>
          </div>
          <Textarea
            id={section.id}
            placeholder={section.placeholder}
            value={section.content}
            onChange={(e) => handleSectionChange(section.id, e.target.value)}
            onFocus={() => setFocusedSection(section.id)}
            onBlur={() => setFocusedSection(null)}
            className="min-h-[100px] max-h-[300px] resize-y overflow-y-auto text-sm"
          />
        </div>
      ))}

      <div className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2">
        <span className="text-xs font-medium text-muted-foreground">Tổng số từ</span>
        <span className={`text-sm font-semibold tabular-nums ${
          totalWords < 150 ? "text-orange-600" : totalWords >= 250 ? "text-emerald-600" : ""
        }`}>
          {totalWords}
        </span>
      </div>
    </div>
  );
}
