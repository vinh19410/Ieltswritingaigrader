import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { UserRound } from "lucide-react";
import type { ShareCommentIdentityMode, ShareCommentList } from "@writebuddy/contracts";
import { createSharedComment, deleteSharedComment, updateSharedComment } from "../api-client";
import { sharedCommentsQueryOptions } from "../server-state-query-options";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader } from "./ui/card";
import { Label } from "./ui/label";
import { Switch } from "./ui/switch";
import { Textarea } from "./ui/textarea";

const IDENTITY_ANONYMOUS_SWITCH_ID = "share-comment-identity-anonymous";

export function SharedCommentsSection({
  shareToken,
  canComment,
}: {
  shareToken: string;
  canComment: boolean;
}) {
  const { t, i18n } = useTranslation("common");
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [content, setContent] = useState("");
  const [identityMode, setIdentityMode] = useState<ShareCommentIdentityMode>("anonymous");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");

  const { data, isLoading, isError } = useQuery(sharedCommentsQueryOptions(shareToken, page));

  const commentsKey = ["shared-comments", shareToken];
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: commentsKey });
  };

  const createMutation = useMutation({
    mutationFn: () => createSharedComment(shareToken, { content, identityMode }),
    onSuccess: () => {
      setContent("");
      // Not awaited: the comment is posted, so the next one can be written before the list reloads.
      void invalidate();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ commentId, content }: { commentId: string; content: string }) =>
      updateSharedComment(shareToken, commentId, { content }),
    onSuccess: async (updated) => {
      // A list request still in flight may hold the old text.
      await queryClient.cancelQueries({ queryKey: commentsKey });
      queryClient.setQueriesData<ShareCommentList>({ queryKey: commentsKey }, (list) =>
        list && { ...list, items: list.items.map((item) => (item.id === updated.id ? updated : item)) },
      );
      setEditingId((current) => (current === updated.id ? null : current));
      // Not awaited: the save is over, so the comment can be edited again before the list reloads.
      void invalidate();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (commentId: string) => deleteSharedComment(shareToken, commentId),
    onSuccess: async () => {
      await invalidate();
    },
  });

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg leading-7 font-semibold">{t("share.commentsTitle")}</h2>
      </CardHeader>
      <CardContent className="space-y-4">
        {canComment ? (
          <div className="space-y-3">
            <Textarea
              value={content}
              maxLength={2000}
              rows={3}
              aria-label={t("share.commentLabel")}
              placeholder={t("share.commentPlaceholder")}
              // The box is emptied once the comment is posted, so text typed until then would be lost.
              disabled={createMutation.isPending}
              onChange={(e) => setContent(e.target.value)}
            />
            <div className="flex min-h-11 items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2.5">
              <Label
                htmlFor={IDENTITY_ANONYMOUS_SWITCH_ID}
                className="min-w-0 flex-1 cursor-pointer text-sm leading-snug font-medium"
              >
                {t("share.identityAnonymous")}
              </Label>
              <Switch
                id={IDENTITY_ANONYMOUS_SWITCH_ID}
                checked={identityMode === "anonymous"}
                onCheckedChange={(checked) =>
                  setIdentityMode(checked ? "anonymous" : "public")
                }
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground tabular-nums">{content.trim().length}/2000</span>
              <Button
                type="button"
                disabled={content.trim().length === 0 || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                {t("share.postComment")}
              </Button>
            </div>
            {createMutation.isError && (
              <p role="alert" className="text-sm text-destructive">{t("share.commentError")}</p>
            )}
          </div>
        ) : (
          <p className="rounded-lg border bg-muted p-3 text-sm text-muted-foreground">
            {t("share.ownerCannotComment")}
          </p>
        )}

        {isLoading && <p role="status" className="text-sm text-muted-foreground">{t("share.loadingComments")}</p>}
        {isError && <p role="alert" className="text-sm text-destructive">{t("share.commentsLoadError")}</p>}

        <ul className="space-y-3">
          {(data?.items ?? []).map((comment) => {
            const label =
              comment.identityMode === "public"
                ? comment.displayName ?? t("share.learner")
                : t("share.anonymousLabel");
            return (
              <li key={comment.id} className="rounded-lg border p-3">
                <div className="mb-2 flex items-center gap-2">
                  {comment.identityMode === "public" ? (
                    <Avatar className="size-8">
                      <AvatarImage src={comment.avatarUrl ?? undefined} />
                      <AvatarFallback>{label[0]?.toUpperCase() ?? "L"}</AvatarFallback>
                    </Avatar>
                  ) : (
                    <Avatar className="size-8">
                      <AvatarFallback>
                        <UserRound aria-hidden="true" className="size-4 text-muted-foreground" />
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{label}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(comment.createdAt).toLocaleString(i18n.language, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  </div>
                </div>

                {editingId === comment.id ? (
                  <div className="space-y-2">
                    <Textarea
                      value={editingContent}
                      maxLength={2000}
                      rows={3}
                      aria-label={t("share.commentLabel")}
                      // The editor closes once the save lands, so text typed until then would be lost.
                      disabled={updateMutation.isPending && updateMutation.variables.commentId === comment.id}
                      onChange={(e) => setEditingContent(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="pointer-coarse:h-11"
                        disabled={editingContent.trim().length === 0 || updateMutation.isPending}
                        onClick={() => updateMutation.mutate({ commentId: comment.id, content: editingContent })}
                      >
                        {t("share.save")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="pointer-coarse:h-11"
                        onClick={() => {
                          setEditingId(null);
                          // Resetting forgets a save that is still running, which would unlock its editor.
                          if (!updateMutation.isPending) updateMutation.reset();
                        }}
                      >
                        {t("share.cancel")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm leading-6 break-words whitespace-pre-wrap">{comment.content}</p>
                )}

                {comment.isMine && editingId !== comment.id && (
                  <div className="mt-2 -ml-3 flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="pointer-coarse:h-11"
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
                      className="pointer-coarse:h-11"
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

        {(updateMutation.isError || deleteMutation.isError) && (
          <p role="alert" className="text-sm text-destructive">{t("share.commentError")}</p>
        )}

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
