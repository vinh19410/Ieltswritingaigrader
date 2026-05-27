import { useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Search } from "lucide-react";

export function VocabularyPanel() {
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState<"vi-en" | "en-vi">("vi-en");

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center gap-2">
        <Search className="size-4 text-muted-foreground" />
        <span className="text-sm font-medium">Tra từ vựng</span>
      </div>

      <Tabs
        value={direction}
        onValueChange={(v) => setDirection(v as "vi-en" | "en-vi")}
      >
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
            className="text-sm"
          />
        </TabsContent>
        <TabsContent value="en-vi" className="mt-3">
          <Input
            placeholder="Enter English word to look up"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="text-sm"
          />
        </TabsContent>
      </Tabs>

      <div className="text-xs text-muted-foreground text-right">
        {query.length}/50 ký tự
      </div>

      <Button size="sm" className="w-full" disabled={!query.trim()}>
        Tra cứu
      </Button>

      <div className="mt-2 flex-1 rounded-md border border-dashed p-3">
        <p className="text-xs text-muted-foreground text-center">
          Kết quả tra cứu sẽ hiển thị ở đây
        </p>
      </div>
    </div>
  );
}
