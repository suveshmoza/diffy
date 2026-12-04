import { invalidateCodeViewItemsCache } from '@/domains/code-view/model/build-items';
import type { GitHubPullRequestRef } from '@/domains/github/api';
import { withBypassHttpCache } from '@/domains/github/github-fetch';
import { viewedFilesQueryOptions } from '@/domains/review/queries/viewed-files';
import { queryClient } from '@/shared/query-client';

import { prDiffQueryOptions, prReviewCommentsQueryOptions } from './pr-diff';

/** Force-refetch PR data, bypassing the browser HTTP cache. */
export async function refreshPullRequestData(ref: GitHubPullRequestRef): Promise<void> {
  invalidateCodeViewItemsCache(ref);

  await withBypassHttpCache(async () => {
    await Promise.all([
      queryClient.fetchQuery({
        ...prDiffQueryOptions(ref),
        staleTime: 0,
      }),
      queryClient.fetchQuery(prReviewCommentsQueryOptions(ref)).catch(() => undefined),
      queryClient.fetchQuery({
        ...viewedFilesQueryOptions(ref),
        staleTime: 0,
      }),
    ]);
  });
}
