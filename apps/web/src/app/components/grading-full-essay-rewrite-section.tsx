import { useState } from "react";
import type { GradingResult } from "../app-flow-store";
import { generateFullEssayRewrite } from "../api-client";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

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

  if (!submissionId) return null;

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await generateFullEssayRewrite(submissionId);
      setRewrite(result.fullEssayRewrite);
      onRewriteGenerated?.(result.fullEssayRewrite);
    } catch {
      setError("Không thể tạo bài viết cải thiện. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-3 xl:col-span-2">
      <Card>
        {rewrite ? (
          <>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">Bài viết cải thiện</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed whitespace-pre-line">{rewrite}</p>
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Bài viết cải thiện</CardTitle>
            </CardHeader>
            <CardContent>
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
            </CardContent>
          </>
        )}
      </Card>
    </section>
  );
}
