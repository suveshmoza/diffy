import type { CodeViewLineSelection, SelectedLineRange } from '@pierre/diffs';
import type { CodeViewHandle } from '@pierre/diffs/react';
import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';

import type { CodeViewItemsResult } from '@/domains/code-view/model/build-items';
import { getItemPath, type ReviewAnnotationMetadata } from '@/domains/code-view/model/comments';
import { runCodeViewMutationPreservingScroll } from '@/domains/code-view/model/scroll-anchor';
import type { GitHubPullRequestRef, GitHubPullRequestReviewComment } from '@/domains/github/api';
import {
  deleteReviewComment,
  GitHubReviewWriteError,
  updateReviewComment,
} from '@/domains/github/review-write';
import {
  addDraftAnnotation,
  appendReplyToThreadAnnotation,
  hasAnyDraftAnnotation,
  removeCommentFromAnnotation,
  removeDraftAnnotation,
  replaceDraftWithThreadAnnotation,
  updateCommentInAnnotation,
} from '@/domains/review/model/review-mutations';
import {
  getReviewDraft,
  removeReviewDraft,
  setReviewDraftClosed,
  upsertReviewDraft,
} from '@/domains/review/state/review-session';
import { toErrorMessage } from '@/shared/errors';

type UseCodeViewReviewMutationsParams = {
  viewerRef: RefObject<CodeViewHandle<ReviewAnnotationMetadata, undefined> | null>;
  headSha: string;
  codeViewItems: CodeViewItemsResult | null;
  pullRequestRef: GitHubPullRequestRef;
  updateReviewComments: Dispatch<SetStateAction<GitHubPullRequestReviewComment[]>>;
  refreshCodeViewLayout: () => void;
  selectedLinesRef: RefObject<CodeViewLineSelection | null>;
  setSelectedLines: (selection: CodeViewLineSelection | null) => void;
  setHoveredThreadSelection: (selection: CodeViewLineSelection | null) => void;
  itemById: Map<string, CodeViewItemsResult['items'][number]> | undefined;
  setSelectedPath: (updater: string | null | ((current: string | null) => string | null)) => void;
  isOpeningDraftRef: RefObject<boolean>;
};

export function useCodeViewReviewMutations({
  viewerRef,
  headSha,
  codeViewItems,
  pullRequestRef,
  updateReviewComments,
  refreshCodeViewLayout,
  selectedLinesRef,
  setSelectedLines,
  setHoveredThreadSelection,
  itemById,
  setSelectedPath,
  isOpeningDraftRef,
}: UseCodeViewReviewMutationsParams) {
  const [notificationError, setNotificationError] = useState<string | null>(null);

  useEffect(() => {
    if (!notificationError) {
      return;
    }

    const id = setTimeout(() => setNotificationError(null), 6000);
    return () => clearTimeout(id);
  }, [notificationError]);

  const clearSelectionIfNoDrafts = useCallback(() => {
    const viewer = viewerRef.current;
    if (!viewer || !codeViewItems) {
      return;
    }

    if (!hasAnyDraftAnnotation(viewer, codeViewItems.items)) {
      viewer.clearSelectedLines();
      setSelectedLines(null);
      setHoveredThreadSelection(null);
    }
  }, [codeViewItems, setHoveredThreadSelection, setSelectedLines, viewerRef]);

  const clearDraftSelectionIfActive = useCallback(
    (itemId: string, range: SelectedLineRange) => {
      const activeSelection = selectedLinesRef.current;
      if (
        activeSelection?.id === itemId &&
        activeSelection.range.start === range.start &&
        activeSelection.range.end === range.end &&
        activeSelection.range.side === range.side &&
        activeSelection.range.endSide === range.endSide
      ) {
        setSelectedLines(null);
      }
    },
    [selectedLinesRef, setSelectedLines],
  );

  const openDraftComposer = useCallback(
    (selection: CodeViewLineSelection) => {
      const viewer = viewerRef.current;
      if (!viewer || !codeViewItems) {
        return;
      }

      isOpeningDraftRef.current = true;

      runCodeViewMutationPreservingScroll(
        viewer,
        () => {
          const targetItem = viewer.getItem(selection.id);
          if (!targetItem) {
            isOpeningDraftRef.current = false;
            return;
          }

          const { item: nextItem, draftId } = addDraftAnnotation(targetItem, selection.range);
          viewer.updateItem(nextItem);

          const path = getItemPath(targetItem);
          const existing = getReviewDraft(pullRequestRef, draftId);
          upsertReviewDraft(pullRequestRef, {
            itemId: selection.id,
            path,
            draftId,
            range: selection.range,
            body: existing?.body ?? '',
            headSha: existing?.headSha ?? headSha,
          });
        },
        () => {
          setSelectedLines(selection);

          const item = itemById?.get(selection.id);
          if (item) {
            const path = getItemPath(item);
            setSelectedPath((current) => (current === path ? current : path));
          }

          isOpeningDraftRef.current = false;
        },
      );
    },
    [
      codeViewItems,
      isOpeningDraftRef,
      itemById,
      headSha,
      pullRequestRef,
      setSelectedLines,
      setSelectedPath,
      viewerRef,
    ],
  );

  const handleReplySuccess = useCallback(
    (itemId: string, comment: GitHubPullRequestReviewComment, isOrphaned = false) => {
      const viewer = viewerRef.current;

      updateReviewComments((comments) => [...comments, comment]);
      if (!isOrphaned) {
        const item = viewer?.getItem(itemId);
        if (item) {
          viewer?.updateItem(appendReplyToThreadAnnotation(item, comment));
        }
      }

      refreshCodeViewLayout();
    },
    [refreshCodeViewLayout, updateReviewComments, viewerRef],
  );

  const handleCommentDelete = useCallback(
    async (itemId: string, comment: GitHubPullRequestReviewComment, isOrphaned = false) => {
      const viewer = viewerRef.current;

      try {
        await deleteReviewComment(pullRequestRef, comment.id);
      } catch (error: unknown) {
        const message =
          error instanceof GitHubReviewWriteError
            ? error.message
            : error instanceof Error
              ? error.message
              : String(error);
        setNotificationError(message);
        return;
      }

      updateReviewComments((comments) => comments.filter((entry) => entry.id !== comment.id));

      if (!isOrphaned) {
        const item = viewer?.getItem(itemId);
        if (item) {
          viewer?.updateItem(removeCommentFromAnnotation(item, comment.id));
        }
      }

      refreshCodeViewLayout();
    },
    [pullRequestRef, refreshCodeViewLayout, updateReviewComments, viewerRef],
  );

  const handleCommentEdit = useCallback(
    async (
      itemId: string,
      comment: GitHubPullRequestReviewComment,
      body: string,
      isOrphaned = false,
    ) => {
      const viewer = viewerRef.current;

      let updated: GitHubPullRequestReviewComment;
      try {
        const result = await updateReviewComment(pullRequestRef, comment.id, body);
        updated = { ...comment, body: result.body };
      } catch (error: unknown) {
        if (error instanceof GitHubReviewWriteError) {
          throw error;
        }

        throw new Error(toErrorMessage(error), { cause: error });
      }

      updateReviewComments((comments) =>
        comments.map((entry) =>
          entry.id === updated.id ? { ...entry, body: updated.body } : entry,
        ),
      );

      if (!isOrphaned) {
        const item = viewer?.getItem(itemId);
        if (item) {
          viewer?.updateItem(updateCommentInAnnotation(item, updated));
        }
      }

      refreshCodeViewLayout();
    },
    [pullRequestRef, refreshCodeViewLayout, updateReviewComments, viewerRef],
  );

  const handleCancelDraft = useCallback(
    (itemId: string, draftId: string, range: SelectedLineRange) => {
      const viewer = viewerRef.current;
      if (!viewer || !codeViewItems) {
        return;
      }

      const item = viewer.getItem(itemId);
      runCodeViewMutationPreservingScroll(
        viewer,
        () => {
          if (item) {
            viewer.updateItem(removeDraftAnnotation(item, draftId));
          }
          removeReviewDraft(pullRequestRef, draftId);
        },
        () => {
          clearDraftSelectionIfActive(itemId, range);
          clearSelectionIfNoDrafts();
        },
      );
    },
    [
      clearDraftSelectionIfActive,
      clearSelectionIfNoDrafts,
      codeViewItems,
      pullRequestRef,
      viewerRef,
    ],
  );

  const handleDraftVisibility = useCallback(
    (itemId: string, draftId: string, range: SelectedLineRange, closed: boolean) => {
      setReviewDraftClosed(pullRequestRef, draftId, closed);
      if (closed) clearDraftSelectionIfActive(itemId, range);
      else setSelectedLines({ id: itemId, range });
    },
    [clearDraftSelectionIfActive, pullRequestRef, setSelectedLines],
  );

  const handleImmediateCommentSuccess = useCallback(
    (
      itemId: string,
      comment: GitHubPullRequestReviewComment,
      draftId: string,
      range: SelectedLineRange,
    ) => {
      updateReviewComments((comments) => [...comments, comment]);
      removeReviewDraft(pullRequestRef, draftId);
      const viewer = viewerRef.current;
      if (!viewer || !codeViewItems) {
        return;
      }

      const item = viewer.getItem(itemId);
      runCodeViewMutationPreservingScroll(
        viewer,
        () => {
          if (item) {
            viewer.updateItem(replaceDraftWithThreadAnnotation(item, comment, draftId));
          }
        },
        () => {
          clearDraftSelectionIfActive(itemId, range);
          clearSelectionIfNoDrafts();
        },
      );
    },
    [
      clearDraftSelectionIfActive,
      clearSelectionIfNoDrafts,
      codeViewItems,
      pullRequestRef,
      updateReviewComments,
      viewerRef,
    ],
  );

  return {
    notificationError,
    setNotificationError,
    openDraftComposer,
    handleReplySuccess,
    handleCommentDelete,
    handleCommentEdit,
    handleCancelDraft,
    handleDraftVisibility,
    handleImmediateCommentSuccess,
    clearSelectionIfNoDrafts,
  };
}
