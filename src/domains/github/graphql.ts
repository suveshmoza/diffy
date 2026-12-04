import {
  getGitHubToken,
  type GitHubPullRequestRef,
  type GitHubPullRequestReviewComment,
} from './api';
import { githubFetch } from './github-fetch';
import type {
  FileViewedState,
  MarkViewedMutation,
  MarkViewedMutationVariables,
  UnmarkViewedMutation,
  UnmarkViewedMutationVariables,
  ViewedFilesQuery,
  ViewedFilesQueryVariables,
} from './graphql.generated';
import { updateRateLimitFromResponse } from './octokit';

const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';

const reviewCommentPageFragment = `fragment ReviewCommentPage on PullRequestReviewCommentConnection {
  pageInfo {
    hasNextPage
    endCursor
  }
  nodes {
    fullDatabaseId
    body
    diffHunk
    commit { oid }
    originalCommit { oid }
    createdAt
    url
    state
    isMinimized
    minimizedReason
    author {
      login
      avatarUrl
    }
    replyTo {
      fullDatabaseId
    }
  }
}`;

const reviewThreadsQuery = `query ReviewThreads($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      reviewThreads(first: 100, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          isResolved
          path
          diffSide
          startDiffSide
          line
          startLine
          originalLine
          originalStartLine
          comments(first: 20) {
            ...ReviewCommentPage
          }
        }
      }
    }
  }
}
${reviewCommentPageFragment}`;

const reviewThreadRepliesQuery = `query ReviewThreadReplies($id: ID!, $after: String!) {
  node(id: $id) {
    ... on PullRequestReviewThread {
      isResolved
      comments(first: 100, after: $after) {
        ...ReviewCommentPage
      }
    }
  }
}
${reviewCommentPageFragment}`;

type GraphQLConnection<T> = {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: Array<T | null> | null;
};

type ReviewCommentDatabaseId = string | number | null;

type ReviewCommentNode = {
  fullDatabaseId: ReviewCommentDatabaseId;
  body: string;
  diffHunk: string;
  commit: { oid: string } | null;
  originalCommit: { oid: string } | null;
  createdAt: string;
  url: string;
  state: 'PENDING' | 'SUBMITTED';
  isMinimized: boolean;
  minimizedReason: string | null;
  author: { login: string; avatarUrl: string } | null;
  replyTo: { fullDatabaseId: ReviewCommentDatabaseId } | null;
};

type ReviewThreadPage = {
  isResolved: boolean;
  comments: GraphQLConnection<ReviewCommentNode>;
};

type ReviewThreadNode = ReviewThreadPage & {
  id: string;
  path: string;
  diffSide: 'LEFT' | 'RIGHT';
  startDiffSide: 'LEFT' | 'RIGHT' | null;
  line: number | null;
  startLine: number | null;
  originalLine: number | null;
  originalStartLine: number | null;
};

type ReviewThreadsQuery = {
  repository: {
    pullRequest: {
      reviewThreads: GraphQLConnection<ReviewThreadNode>;
    } | null;
  } | null;
};

const viewedFilesQuery = `query ViewedFiles($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      id
      files(first: 100, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          path
          viewerViewedState
        }
      }
    }
  }
}`;

const markViewedMutation = `mutation MarkViewed($pullRequestId: ID!, $path: String!) {
  markFileAsViewed(input: { pullRequestId: $pullRequestId, path: $path }) {
    clientMutationId
  }
}`;

const unmarkViewedMutation = `mutation UnmarkViewed($pullRequestId: ID!, $path: String!) {
  unmarkFileAsViewed(input: { pullRequestId: $pullRequestId, path: $path }) {
    clientMutationId
  }
}`;

export type { FileViewedState };

export type ViewedFileState = {
  path: string;
  viewerViewedState: FileViewedState;
};

export class GitHubGraphQLError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitHubGraphQLError';
  }
}

type GraphQLResponse<TData> = {
  data?: TData;
  errors?: Array<{ message: string }>;
};

async function graphqlRequest<TData, TVariables extends Record<string, unknown>>(
  query: string,
  variables: TVariables,
): Promise<TData> {
  const token = await getGitHubToken();
  if (!token) {
    throw new GitHubGraphQLError('Add a GitHub token in the diffy extension popup.');
  }

  const response = await githubFetch(GITHUB_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ query, variables }),
  });

  updateRateLimitFromResponse(response);

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new GitHubGraphQLError(
      detail
        ? `${response.status} ${response.statusText}: ${detail}`
        : `${response.status} ${response.statusText}`,
    );
  }

  const payload = (await response.json()) as GraphQLResponse<TData>;
  if (payload.errors?.length) {
    throw new GitHubGraphQLError(payload.errors.map((error) => error.message).join('; '));
  }

  if (!payload.data) {
    throw new GitHubGraphQLError('GitHub returned an empty GraphQL response.');
  }

  return payload.data;
}

function appendReviewComments(
  result: GitHubPullRequestReviewComment[],
  thread: ReviewThreadNode,
  page: GraphQLConnection<ReviewCommentNode>,
): void {
  for (const comment of page.nodes ?? []) {
    if (comment?.fullDatabaseId == null || comment.state === 'PENDING') {
      continue;
    }

    const replyToId = comment.replyTo?.fullDatabaseId;
    result.push({
      id: Number(comment.fullDatabaseId),
      thread_id: thread.id,
      body: comment.body,
      path: thread.path,
      diff_hunk: comment.diffHunk,
      commit_id: comment.commit?.oid,
      original_commit_id: comment.originalCommit?.oid,
      side: thread.diffSide,
      start_side: thread.startDiffSide,
      line: thread.line ?? undefined,
      start_line: thread.startLine,
      original_line: thread.originalLine ?? undefined,
      original_start_line: thread.originalStartLine,
      in_reply_to_id: replyToId == null ? undefined : Number(replyToId),
      created_at: comment.createdAt,
      html_url: comment.url,
      user: {
        login: comment.author?.login ?? 'ghost',
        avatar_url: comment.author?.avatarUrl ?? '',
      },
      is_minimized: comment.isMinimized,
      minimized_reason: comment.minimizedReason,
    });
  }
}

async function fetchReviewThreadComments(
  thread: ReviewThreadNode,
): Promise<GitHubPullRequestReviewComment[]> {
  const comments: GitHubPullRequestReviewComment[] = [];
  let page = thread.comments;

  while (true) {
    appendReviewComments(comments, thread, page);
    if (!page.pageInfo.hasNextPage) {
      return comments;
    }

    const data = await graphqlRequest<
      { node: ReviewThreadPage | null },
      { id: string; after: string }
    >(reviewThreadRepliesQuery, { id: thread.id, after: nextReviewCursor(page.pageInfo) });
    if (!data.node || data.node.isResolved) {
      return [];
    }

    page = data.node.comments;
  }
}

function nextReviewCursor(pageInfo: GraphQLConnection<unknown>['pageInfo']): string {
  if (!pageInfo.endCursor) {
    throw new GitHubGraphQLError('GitHub returned an incomplete review thread page.');
  }
  return pageInfo.endCursor;
}

export async function fetchUnresolvedReviewComments(
  ref: GitHubPullRequestRef,
): Promise<GitHubPullRequestReviewComment[]> {
  const comments: GitHubPullRequestReviewComment[] = [];
  const threadsWithMoreReplies: ReviewThreadNode[] = [];
  let after: string | null = null;

  do {
    const variables = {
      owner: ref.owner,
      name: ref.repo,
      number: ref.pullNumber,
      after,
    };
    const data: ReviewThreadsQuery = await graphqlRequest(reviewThreadsQuery, variables);
    const threads = data.repository?.pullRequest?.reviewThreads;
    if (!threads) {
      throw new GitHubGraphQLError('Pull request review threads not found.');
    }

    for (const thread of threads.nodes ?? []) {
      if (!thread || thread.isResolved) {
        continue;
      }

      if (thread.comments.pageInfo.hasNextPage) {
        threadsWithMoreReplies.push(thread);
      } else {
        appendReviewComments(comments, thread, thread.comments);
      }
    }

    after = threads.pageInfo.hasNextPage ? nextReviewCursor(threads.pageInfo) : null;
  } while (after);

  // Only threads that exceed their embedded first page need follow-up requests.
  for (const thread of threadsWithMoreReplies) {
    comments.push(...(await fetchReviewThreadComments(thread)));
  }

  return comments;
}

export type ViewedFilesResult = {
  pullRequestId: string;
  files: ViewedFileState[];
};

/** Fetch per-file viewed state for the current viewer. Paginates until exhausted. */
export async function fetchViewedFiles(ref: GitHubPullRequestRef): Promise<ViewedFilesResult> {
  const files: ViewedFileState[] = [];
  let after: string | null = null;
  let pullRequestId = '';

  do {
    const variables: ViewedFilesQueryVariables = {
      owner: ref.owner,
      name: ref.repo,
      number: ref.pullNumber,
      after,
    };

    const data = await graphqlRequest<ViewedFilesQuery, ViewedFilesQueryVariables>(
      viewedFilesQuery,
      variables,
    );

    const pullRequest = data.repository?.pullRequest;
    if (!pullRequest) {
      throw new GitHubGraphQLError('Pull request not found.');
    }

    pullRequestId = pullRequest.id;

    for (const node of pullRequest.files?.nodes ?? []) {
      if (node?.path && node.viewerViewedState) {
        files.push({ path: node.path, viewerViewedState: node.viewerViewedState });
      }
    }

    const pageInfo = pullRequest.files?.pageInfo;
    after = pageInfo?.hasNextPage ? (pageInfo.endCursor ?? null) : null;
  } while (after);

  return { pullRequestId, files };
}

export async function markFileAsViewed(pullRequestId: string, path: string): Promise<void> {
  const variables: MarkViewedMutationVariables = { pullRequestId, path };
  await graphqlRequest<MarkViewedMutation, MarkViewedMutationVariables>(
    markViewedMutation,
    variables,
  );
}

export async function unmarkFileAsViewed(pullRequestId: string, path: string): Promise<void> {
  const variables: UnmarkViewedMutationVariables = { pullRequestId, path };
  await graphqlRequest<UnmarkViewedMutation, UnmarkViewedMutationVariables>(
    unmarkViewedMutation,
    variables,
  );
}
