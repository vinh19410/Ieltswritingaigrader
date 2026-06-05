import type { VocabularyResult } from "@writebuddy/contracts";
import { Badge } from "../ui/badge";

interface VocabularyResultDisplayProps {
  result: VocabularyResult;
}

export function VocabularyResultDisplay({ result }: VocabularyResultDisplayProps) {
  return (
    <div className="flex flex-col gap-3 overflow-y-auto text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-sm">{result.word}</span>
        <span className="text-muted-foreground">{result.ipa}</span>
        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
          {result.partOfSpeech}
        </Badge>
        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
          {result.bandLevel}
        </Badge>
      </div>

      {/* Definition */}
      <div>
        <p className="font-medium text-muted-foreground mb-0.5">Định nghĩa</p>
        <p>{result.definition}</p>
      </div>

      {/* Examples */}
      <div>
        <p className="font-medium text-muted-foreground mb-0.5">Ví dụ</p>
        <ol className="list-decimal list-inside space-y-0.5">
          {result.examples.map((ex, i) => (
            <li key={i} className="text-[11px]">{ex}</li>
          ))}
        </ol>
      </div>

      {/* Collocations */}
      <div>
        <p className="font-medium text-muted-foreground mb-0.5">Collocation</p>
        <div className="flex flex-wrap gap-1">
          {result.collocations.map((col, i) => (
            <Badge key={i} variant="secondary" className="text-[10px] font-normal">
              {col}
            </Badge>
          ))}
        </div>
      </div>

      {/* Writing Tips */}
      <div>
        <p className="font-medium text-muted-foreground mb-0.5">Mẹo viết IELTS</p>
        <p className="text-[11px]">{result.writingTips}</p>
      </div>

      {/* Common Mistakes */}
      <div>
        <p className="font-medium text-muted-foreground mb-0.5">Lỗi thường gặp</p>
        <p className="text-[11px] text-orange-600 dark:text-orange-400">{result.commonMistakes}</p>
      </div>

      {/* Synonyms */}
      <div>
        <p className="font-medium text-muted-foreground mb-0.5">Từ đồng nghĩa</p>
        <div className="flex flex-wrap gap-1">
          {result.synonyms.map((syn, i) => (
            <Badge key={i} variant="outline" className="text-[10px] font-normal">
              {syn}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  );
}
