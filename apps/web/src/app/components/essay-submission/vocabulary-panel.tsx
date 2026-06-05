import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Search, Loader2, RotateCcw } from "lucide-react";
import { lookupVocabulary } from "../../api-client";
import type { VocabularyDirection, VocabularyLookupResponse } from "@writebuddy/contracts";
import { VocabularyResultDisplay } from "./vocabulary-result-display";

export function VocabularyPanel() {
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState<VocabularyDirection>("vi-en");
  const [result, setResult] = useState<VocabularyLookupResponse | null>(null);

  const mutation = useMutation({
    mutationFn: (params: { word: string; direction: VocabularyDirection }) =>
      lookupVocabulary(params),
    onSuccess: (data) => setResult(data),
  });

  const handleLookup = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    mutation.mutate({ word: trimmed, direction });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleLookup();
  };

  const handleDirectionChange = (v: string) => {
    setDirection(v as VocabularyDirection);
    setResult(null);
    mutation.reset();
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center gap-2">
        <Search className="size-4 text-muted-foreground" />
        <span className="text-sm font-medium">Tra từ vựng</span>
      </div>

      <Tabs value={direction} onValueChange={handleDirectionChange}>
        <TabsList className="w-full">
          <TabsTrigger value="vi-en" className="flex-1 text-xs">
            Việt-Anh
          </TabsTrigger>
          <TabsTrigger value="en-vi" className="flex-1 text-xs">
            Anh-Việt
          </TabsTrigger>
        </TabsList>

        <TabsContent value="vi-en" className="mt-3">
          <Input
            placeholder="Nhập từ tiếng Việt cần tra"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className="text-sm"
            maxLength={50}
          />
        </TabsContent>
        <TabsContent value="en-vi" className="mt-3">
          <Input
            placeholder="Enter English word to look up"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className="text-sm"
            maxLength={50}
          />
        </TabsContent>
      </Tabs>

      <div className="text-xs text-muted-foreground text-right">
        {query.length}/50 ký tự
      </div>

      <Button
        size="sm"
        className="w-full"
        disabled={!query.trim() || mutation.isPending}
        onClick={handleLookup}
      >
        {mutation.isPending ? (
          <>
            <Loader2 className="size-3 animate-spin mr-1" />
            Đang tra cứu...
          </>
        ) : (
          "Tra cứu"
        )}
      </Button>

      <div className="mt-2 flex-1 overflow-y-auto rounded-md border p-3">
        {mutation.isPending && <LoadingSkeleton />}
        {mutation.isError && (
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="text-xs text-destructive">
              {mutation.error?.message ?? "Đã xảy ra lỗi"}
            </p>
            <Button variant="ghost" size="sm" onClick={handleLookup}>
              <RotateCcw className="size-3 mr-1" />
              Thử lại
            </Button>
          </div>
        )}
        {!mutation.isPending && !mutation.isError && result && (
          <VocabularyResultDisplay result={result.result} />
        )}
        {!mutation.isPending && !mutation.isError && !result && (
          <p className="text-xs text-muted-foreground text-center">
            Kết quả tra cứu sẽ hiển thị ở đây
          </p>
        )}
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-2 animate-pulse">
      <div className="h-4 w-3/4 rounded bg-muted" />
      <div className="h-3 w-full rounded bg-muted" />
      <div className="h-3 w-5/6 rounded bg-muted" />
      <div className="h-3 w-2/3 rounded bg-muted" />
    </div>
  );
}
