import { queryOptions } from '@tanstack/react-query';
import type { SetStateAction } from 'react';

import {
  fetchPullRequestDiffData,
  parseGitHubPullRequestUrl,
  type GitHubPullRequestRef,
  type GitHubPullRequestReviewComment,
} from '@/domains/github/api';
import { fetchPullRequestReviewComments } from '@/domains/github/review-comments';
import { queryClient } from '@/shared/query-client';

const PR_DIFF_STALE_TIME = Number.POSITIVE_INFINITY;
const PR_DIFF_GC_TIME = 30 * 60 * 1000;

export const prDiffQueryOptions = (ref: GitHubPullRequestRef) =>
  queryOptions({
    queryKey: ['pr-diff', ref.owner, ref.repo, ref.pullNumber] as const,
    queryFn: () => fetchPullRequestDiffData(ref),
    staleTime: PR_DIFF_STALE_TIME,
    gcTime: PR_DIFF_GC_TIME,
  });

export const prReviewCommentsQueryOptions = (ref: GitHubPullRequestRef) =>
  queryOptions({
    queryKey: ['pr-review-comments', ref.owner, ref.repo, ref.pullNumber] as const,
    queryFn: () => fetchPullRequestReviewComments(ref),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

export function prefetchPullRequestDiff(url: string | null | undefined): void {
  const ref = parseGitHubPullRequestUrl(url);
  if (!ref) {
    return;
  }

  void queryClient.prefetchQuery(prDiffQueryOptions(ref)).catch(() => undefined);
}

export function updatePullRequestReviewComments(
  ref: GitHubPullRequestRef,
  updater: SetStateAction<GitHubPullRequestReviewComment[]>,
): void {
  queryClient.setQueryData(prReviewCommentsQueryOptions(ref).queryKey, (current) =>
    typeof updater === 'function' ? updater(current ?? []) : updater,
  );
}
