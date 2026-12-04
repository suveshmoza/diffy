import {
  fetchRestPullRequestReviewComments,
  getGitHubToken,
  type GitHubPullRequestRef,
  type GitHubPullRequestReviewComment,
} from './api';
import { fetchUnresolvedReviewComments } from './graphql';

export async function fetchPullRequestReviewComments(
  ref: GitHubPullRequestRef,
): Promise<GitHubPullRequestReviewComment[]> {
  return (await getGitHubToken())
    ? fetchUnresolvedReviewComments(ref)
    : fetchRestPullRequestReviewComments(ref);
}
