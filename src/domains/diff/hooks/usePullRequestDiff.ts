import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { invalidateCodeViewItemsCache } from '@/domains/code-view/model/build-items';
import { prDiffQueryOptions, prReviewCommentsQueryOptions } from '@/domains/diff/queries/pr-diff';
import { prHeadQueryOptions } from '@/domains/diff/queries/pr-head';
import type { GitHubPullRequestRef, PullRequestDiffData } from '@/domains/github/api';
import { toErrorMessage } from '@/shared/errors';
import { queryClient } from '@/shared/query-client';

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

  const data = useMemo<PullRequestDiffData | undefined>(() => {
    if (!diffQuery.data) {
      return undefined;
    }

    return {
      ...diffQuery.data,
      reviewComments: commentsQuery.data ?? [],
      reviewCommentsLoadError: commentsQuery.error ? toErrorMessage(commentsQuery.error) : null,
    };
  }, [diffQuery.data, commentsQuery.data, commentsQuery.error]);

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
