import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { GradingResult } from "../app-flow-store";
import { generateFullEssayRewrite } from "../api-client";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./ui/collapsible";
import { cn } from "./ui/utils";

interface GradingFullEssayRewriteSectionProps {
  submissionId?: string;
  fullEssayRewrite?: string;
  onRewriteGenerated?: (rewrite: string) => void;
}

export function GradingFullEssayRewriteSection({
  submissionId,
  fullEssayRewrite: initialRewrite,
  onRewriteGenerated,
}: GradingFullEssayRewriteSectionProps) {
  const [rewrite, setRewrite] = useState(initialRewrite);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  if (!submissionId) return null;

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await generateFullEssayRewrite(submissionId);
      setRewrite(result.fullEssayRewrite);
      setOpen(true);
      onRewriteGenerated?.(result.fullEssayRewrite);
    } catch {
      setError("Không thể tạo bài viết cải thiện. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-3 xl:col-span-2">
      <CardTitle className="text-lg">Bài viết cải thiện</CardTitle>
      <Card>
        {rewrite ? (
          <Collapsible open={open} onOpenChange={setOpen}>
            <CardHeader className="pb-4">
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto justify-between px-0 text-left hover:bg-transparent"
                >
                  <span className="text-sm text-muted-foreground">
                    Xem bài viết đã được cải thiện một band
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                      open && "rotate-180"
                    )}
                  />
                </Button>
              </CollapsibleTrigger>
            </CardHeader>
            <CollapsibleContent>
              <CardContent>
                <p className="text-sm leading-relaxed whitespace-pre-line">{rewrite}</p>
              </CardContent>
            </CollapsibleContent>
          </Collapsible>
        ) : (
          <CardContent className="pt-6">
            {error && (
              <p className="mb-3 text-sm text-destructive">{error}</p>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={handleGenerate}
            >
              {loading ? "Đang tạo..." : "Tạo bài viết cải thiện"}
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              Tạo phiên bản bài viết cao hơn một band dựa trên bài của bạn.
            </p>
          </CardContent>
        )}
      </Card>
    </section>
  );
}
