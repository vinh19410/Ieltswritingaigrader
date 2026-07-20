import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ShareCommentIdentityMode } from "@writebuddy/contracts";
import { createSharedComment, deleteSharedComment, updateSharedComment } from "../api-client";
import { sharedCommentsQueryOptions } from "../server-state-query-options";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Label } from "./ui/label";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Textarea } from "./ui/textarea";

export function SharedCommentsSection({ shareToken }: { shareToken: string }) {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [content, setContent] = useState("");
  const [identityMode, setIdentityMode] = useState<ShareCommentIdentityMode>("anonymous");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");

  const { data, isLoading, isError } = useQuery(sharedCommentsQueryOptions(shareToken, page));

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["shared-comments", shareToken] });
  };

  const createMutation = useMutation({
    mutationFn: () => createSharedComment(shareToken, { content, identityMode }),
    onSuccess: async () => {
      setContent("");
      await invalidate();
    },
  });

  const updateMutation = useMutation({
    mutationFn: () => updateSharedComment(shareToken, editingId!, { content: editingContent }),
    onSuccess: async () => {
      setEditingId(null);
      setEditingContent("");
      await invalidate();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (commentId: string) => deleteSharedComment(shareToken, commentId),
    onSuccess: async () => {
      await invalidate();
    },
  });

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="text-lg">{t("share.commentsTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3 rounded-md border p-3">
          <Textarea
            value={content}
            maxLength={2000}
            rows={3}
            placeholder={t("share.commentPlaceholder")}
            onChange={(e) => setContent(e.target.value)}
          />
          <RadioGroup
            value={identityMode}
            onValueChange={(value) => setIdentityMode(value as ShareCommentIdentityMode)}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {(
              [
                { value: "anonymous" as const, id: "identity-anonymous", label: t("share.identityAnonymous") },
                { value: "public" as const, id: "identity-public", label: t("share.identityPublic") },
              ] as const
            ).map((option) => (
              <div key={option.value} className="relative">
                <RadioGroupItem
                  value={option.value}
                  id={option.id}
                  className="peer absolute top-1/2 left-3 z-10 size-5 -translate-y-1/2 border-border shadow-none focus-visible:border-primary focus-visible:ring-0"
                />
                <Label
                  htmlFor={option.id}
                  className="flex min-h-11 w-full cursor-pointer items-center rounded-md border border-border bg-background py-2.5 pr-3 pl-11 text-sm leading-snug font-medium transition-colors hover:bg-muted/40 peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5 peer-focus-visible:border-ring peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
                >
                  {option.label}
                </Label>
              </div>
            ))}
          </RadioGroup>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">{content.trim().length}/2000</span>
            <Button
              type="button"
              disabled={content.trim().length === 0 || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {t("share.postComment")}
            </Button>
          </div>
          {createMutation.isError && (
            <p className="text-sm text-destructive">{t("share.commentError")}</p>
          )}
        </div>

        {isLoading && <p className="text-sm text-muted-foreground">{t("share.loadingComments")}</p>}
        {isError && <p className="text-sm text-destructive">{t("share.commentError")}</p>}

        <ul className="space-y-3">
          {(data?.items ?? []).map((comment) => {
            const label =
              comment.identityMode === "public"
                ? comment.displayName ?? t("share.learner")
                : t("share.anonymousLabel");
            return (
              <li key={comment.id} className="rounded-md border p-3">
                <div className="mb-2 flex items-center gap-2">
                  {comment.identityMode === "public" ? (
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={comment.avatarUrl ?? undefined} />
                      <AvatarFallback>{label[0]?.toUpperCase() ?? "L"}</AvatarFallback>
                    </Avatar>
                  ) : (
                    <Avatar className="h-8 w-8">
                      <AvatarFallback>A</AvatarFallback>
                    </Avatar>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{label}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(comment.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {editingId === comment.id ? (
                  <div className="space-y-2">
                    <Textarea
                      value={editingContent}
                      maxLength={2000}
                      rows={3}
                      onChange={(e) => setEditingContent(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={editingContent.trim().length === 0 || updateMutation.isPending}
                        onClick={() => updateMutation.mutate()}
                      >
                        {t("share.save")}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                        {t("share.cancel")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap text-sm">{comment.content}</p>
                )}

                {comment.isMine && editingId !== comment.id && (
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingId(comment.id);
                        setEditingContent(comment.content);
                      }}
                    >
                      {t("share.edit")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(comment.id)}
                    >
                      {t("share.delete")}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {t("share.prev")}
            </Button>
            <span className="text-xs text-muted-foreground">
              {page}/{data.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              {t("share.next")}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
