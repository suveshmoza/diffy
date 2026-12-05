import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { invalidateCodeViewItemsCache } from '@/domains/code-view/model/build-items';
import { prDiffQueryOptions, prReviewCommentsQueryOptions } from '@/domains/diff/queries/pr-diff';
import { prHeadQueryOptions } from '@/domains/diff/queries/pr-head';
import {
  getLoadProgress,
  subscribeToLoadProgress,
  type GitHubPullRequestRef,
  type PullRequestDiffData,
  type PullRequestFiles,
} from '@/domains/github/api';
import { toErrorMessage } from '@/shared/errors';
import { queryClient } from '@/shared/query-client';

export type ProgressivePullRequestDiff = Omit<PullRequestDiffData, 'patch'> & {
  patch: string | null;
};

export function usePullRequestDiff(ref: GitHubPullRequestRef | null) {
  const headQuery = useQuery({
    ...prHeadQueryOptions(ref!),
    enabled: ref != null,
  });

  const diffQuery = useQuery({
    ...prDiffQueryOptions(ref!),
    enabled: ref != null,
  });

  const commentsQuery = useQuery({
    ...prReviewCommentsQueryOptions(ref!),
    enabled: ref != null,
  });

  const incomingPreview = useSyncExternalStore(subscribeToLoadProgress, () => {
    const progress = ref && getLoadProgress(ref);
    return progress?.phase === 'diff' ? progress.preview : null;
  });
  // Keep the file tree mounted between the final progress event and the query result.
  const [previousPreview, setPreviousPreview] = useState<PullRequestFiles | null>(null);
  if (incomingPreview && incomingPreview !== previousPreview) {
    setPreviousPreview(incomingPreview);
  }
  const preview = incomingPreview ?? previousPreview;

  const data = useMemo<ProgressivePullRequestDiff | undefined>(() => {
    const content = diffQuery.data ?? (diffQuery.isError ? null : preview);
    if (!content) return undefined;

    return {
      ...content,
      patch: diffQuery.data?.patch ?? null,
      reviewComments: commentsQuery.data ?? [],
      reviewCommentsLoadError: commentsQuery.error ? toErrorMessage(commentsQuery.error) : null,
    };
  }, [diffQuery.data, diffQuery.isError, preview, commentsQuery.data, commentsQuery.error]);

  useEffect(() => {
    if (ref == null || headQuery.data == null || diffQuery.data == null) {
      return;
    }

    if (headQuery.data.sha === diffQuery.data.pullRequest.head.sha) {
      return;
    }

    invalidateCodeViewItemsCache(ref);
    void queryClient.fetchQuery({
      ...prDiffQueryOptions(ref),
      staleTime: 0,
    });
  }, [diffQuery.data, headQuery.data, ref]);

  return { ...diffQuery, data, headMeta: headQuery.data };
}
