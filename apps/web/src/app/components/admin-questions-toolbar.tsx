import { Loader2, Plus, RefreshCw } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

export type AdminQuestionTaskFilter = "all" | "task1" | "task2";
export type AdminQuestionStatusFilter = "all" | "draft" | "published" | "archived";

type AdminQuestionsToolbarProps = {
  taskFilter: AdminQuestionTaskFilter;
  onTaskFilterChange: (value: AdminQuestionTaskFilter) => void;
  statusFilter: AdminQuestionStatusFilter;
  onStatusFilterChange: (value: AdminQuestionStatusFilter) => void;
  searchDraft: string;
  onSearchDraftChange: (value: string) => void;
  onSearchApply: () => void;
  onCreateClick: () => void;
  isCrawlRunning: boolean;
  onCrawlClick: () => void;
};

/** Filter row + "Add question"/"Quét thủ công" triggers for the admin questions table. */
export function AdminQuestionsToolbar({
  taskFilter,
  onTaskFilterChange,
  statusFilter,
  onStatusFilterChange,
  searchDraft,
  onSearchDraftChange,
  onSearchApply,
  onCreateClick,
  isCrawlRunning,
  onCrawlClick,
}: AdminQuestionsToolbarProps) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-[14rem] flex-1 space-y-1">
        <label className="text-xs font-medium text-muted-foreground" htmlFor="admin-questions-search">
          Search
        </label>
        <Input
          id="admin-questions-search"
          value={searchDraft}
          placeholder="Title"
          onChange={(e) => onSearchDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onSearchApply();
          }}
        />
      </div>
      <Button type="button" variant="secondary" onClick={onSearchApply}>
        Search
      </Button>

      <div className="w-[10rem] space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Task</label>
        <Select value={taskFilter} onValueChange={(value) => onTaskFilterChange(value as AdminQuestionTaskFilter)}>
          <SelectTrigger size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All tasks</SelectItem>
            <SelectItem value="task1">Task 1</SelectItem>
            <SelectItem value="task2">Task 2</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="w-[12rem] space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Status</label>
        <Select
          value={statusFilter}
          onValueChange={(value) => onStatusFilterChange(value as AdminQuestionStatusFilter)}
        >
          <SelectTrigger size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Active (chưa archived)</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Button
        type="button"
        variant="outline"
        disabled={isCrawlRunning}
        onClick={onCrawlClick}
        className="gap-2"
      >
        {isCrawlRunning ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
        Quét thủ công
      </Button>

      <Button type="button" onClick={onCreateClick} className="gap-2">
        <Plus className="size-4" />
        Add question
      </Button>
    </div>
  );
}

type AdminQuestionsBulkBarProps = {
  selectedCount: number;
  isPending: boolean;
  onBulkPublish: () => void;
  onBulkDraft: () => void;
  onClearSelection: () => void;
};

/** Contextual bar shown only when one or more rows are checked. */
export function AdminQuestionsBulkBar({
  selectedCount,
  isPending,
  onBulkPublish,
  onBulkDraft,
  onClearSelection,
}: AdminQuestionsBulkBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/40 p-3">
      <p className="text-sm font-medium">Đã chọn {selectedCount} câu hỏi</p>
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={isPending} onClick={onBulkPublish}>
          Publish
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={isPending} onClick={onBulkDraft}>
          Ẩn (draft)
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={isPending} onClick={onClearSelection}>
          Bỏ chọn
        </Button>
      </div>
    </div>
  );
}
