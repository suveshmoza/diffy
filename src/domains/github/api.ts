import { RequestError } from '@octokit/request-error';
import type { Octokit } from '@octokit/rest';
import type { RestEndpointMethodTypes } from '@octokit/rest';

import { readGitHubToken, subscribeToGitHubTokenChanges } from './auth/token-storage';
import { githubFetch } from './github-fetch';
import { addRateLimitListener, getOctokitClient, resetOctokitClients } from './octokit';

export type GitHubPullRequestRef = {
  owner: string;
  repo: string;
  pullNumber: number;
  url: string;
};

export type GitHubPullRequest = RestEndpointMethodTypes['pulls']['get']['response']['data'];

type RestReviewComment =
  RestEndpointMethodTypes['pulls']['listReviewComments']['response']['data'][number];

export type GitHubPullRequestReviewComment = Pick<
  RestReviewComment,
  | 'id'
  | 'body'
  | 'path'
  | 'side'
  | 'line'
  | 'start_line'
  | 'start_side'
  | 'original_line'
  | 'original_start_line'
  | 'in_reply_to_id'
  | 'created_at'
  | 'html_url'
> & {
  user: Pick<RestReviewComment['user'], 'login' | 'avatar_url'>;
  diff_hunk?: RestReviewComment['diff_hunk'];
  commit_id?: RestReviewComment['commit_id'];
  original_commit_id?: RestReviewComment['original_commit_id'];
  thread_id?: string;
  is_minimized?: boolean;
  hidden?: boolean;
  minimized_reason?: string | null;
};

export type GitHubPullRequestFile =
  RestEndpointMethodTypes['pulls']['listFiles']['response']['data'][number];

export type PullRequestFiles = {
  ref: GitHubPullRequestRef;
  pullRequest: GitHubPullRequest;
  files: GitHubPullRequestFile[];
};

export type PullRequestDiffContent = PullRequestFiles & { patch: string };

export type PullRequestDiffData = PullRequestDiffContent & {
  reviewComments: GitHubPullRequestReviewComment[];
  reviewCommentsLoadError: string | null;
};

export type RateLimitState = {
  remaining: number;
  reset: number;
};

export type LoadProgress =
  | { phase: 'metadata' }
  | { phase: 'files'; loaded: number; total: number }
  | { phase: 'diff'; preview: PullRequestFiles };

const loadProgressByPr = new Map<string, LoadProgress>();
const loadProgressListeners = new Set<() => void>();

function updateLoadProgress(key: string, progress: LoadProgress | null): void {
  if (progress) loadProgressByPr.set(key, progress);
  else loadProgressByPr.delete(key);
  loadProgressListeners.forEach((fn) => fn());
}

export function getLoadProgress(ref: GitHubPullRequestRef): LoadProgress | null {
  return loadProgressByPr.get(getPullRequestRefPrefix(ref)) ?? null;
}

export function subscribeToLoadProgress(listener: () => void): () => void {
  loadProgressListeners.add(listener);
  return () => {
    loadProgressListeners.delete(listener);
  };
}

const GITHUB_PULL_URL_PATTERN = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/i;
/** GitHub rejects unified diffs above this file count. */
const GITHUB_MAX_AGGREGATE_DIFF_FILES = 300;
let cachedGitHubToken: string | null | undefined;
let githubTokenPromise: Promise<string | null> | null = null;

let latestRateLimitState: RateLimitState | null = null;
const rateLimitListeners = new Set<() => void>();

addRateLimitListener((state) => {
  latestRateLimitState = state;
  rateLimitListeners.forEach((fn) => fn());
});

export function getRateLimitState(): RateLimitState | null {
  return latestRateLimitState;
}

export function subscribeToRateLimitChanges(listener: () => void): () => void {
  rateLimitListeners.add(listener);
  return () => {
    rateLimitListeners.delete(listener);
  };
}

export function warmGitHubTokenCache(): void {
  void getGitHubToken().catch(() => undefined);
}

export async function getGitHubToken(): Promise<string | null> {
  if (cachedGitHubToken !== undefined) {
    return cachedGitHubToken;
  }

  if (!githubTokenPromise) {
    githubTokenPromise = readGitHubToken().then((token) => {
      cachedGitHubToken = token;
      githubTokenPromise = null;
      return token;
    });
  }

  return githubTokenPromise;
}

subscribeToGitHubTokenChanges(() => {
  cachedGitHubToken = undefined;
  githubTokenPromise = null;
  resetOctokitClients();
});

export function parseGitHubPullRequestUrl(
  url: string | null | undefined,
): GitHubPullRequestRef | null {
  if (typeof url !== 'string' || url.length === 0) {
    return null;
  }

  const match = url.match(GITHUB_PULL_URL_PATTERN);
  const owner = match?.[1];
  const repo = match?.[2];
  const pullNumber = match?.[3];
  if (owner == null || repo == null || pullNumber == null) {
    return null;
  }

  return {
    owner: decodeURIComponent(owner),
    repo: decodeURIComponent(repo),
    pullNumber: Number(pullNumber),
    url,
  };
}

export function parseCurrentPullRequestUrl(): GitHubPullRequestRef | null {
  return parseGitHubPullRequestUrl(window.location.href);
}

export function getPullRequestRefPrefix(ref: GitHubPullRequestRef): string {
  return `${ref.owner.toLowerCase()}/${ref.repo.toLowerCase()}#${ref.pullNumber}`;
}

export function getPullRequestContentCacheKey(ref: GitHubPullRequestRef, headSha: string): string {
  return `${getPullRequestRefPrefix(ref)}@${headSha}`;
}

export type PullRequestHeadMeta = {
  sha: string;
  title: string;
};

export async function fetchPullRequestHeadMeta(
  ref: GitHubPullRequestRef,
): Promise<PullRequestHeadMeta> {
  const octokit = await getOctokit();
  const data = await fetchPullRequestMetadata(ref, octokit);
  return { sha: data.head.sha, title: data.title };
}

export async function fetchPullRequestDiffData(
  ref: GitHubPullRequestRef,
): Promise<PullRequestDiffContent> {
  const key = getPullRequestRefPrefix(ref);
  updateLoadProgress(key, { phase: 'metadata' });
  try {
    const octokit = await getOctokit();
    const pullRequest = await fetchPullRequestMetadata(ref, octokit);
    return await fetchPullRequestDiffDataBody(ref, pullRequest, octokit, key);
  } finally {
    updateLoadProgress(key, null);
  }
}

const pendingMetadata = new WeakMap<Octokit, Map<string, Promise<GitHubPullRequest>>>();

function fetchPullRequestMetadata(
  ref: GitHubPullRequestRef,
  octokit: Octokit,
): Promise<GitHubPullRequest> {
  let requests = pendingMetadata.get(octokit);
  if (!requests) {
    requests = new Map();
    pendingMetadata.set(octokit, requests);
  }
  const inFlight = requests;
  const key = getPullRequestRefPrefix(ref);
  const existing = inFlight.get(key);
  if (existing) return existing;

  const request = octokit.rest.pulls
    .get(pullParams(ref))
    .then(({ data }) => data)
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

async function getOctokit(): Promise<Octokit> {
  const token = await getGitHubToken();
  return getOctokitClient(token ?? undefined);
}

function pullParams(ref: GitHubPullRequestRef) {
  return {
    owner: ref.owner,
    repo: ref.repo,
    pull_number: ref.pullNumber,
  };
}

async function fetchPullRequestDiffDataBody(
  ref: GitHubPullRequestRef,
  pullRequest: GitHubPullRequest,
  octokit: Octokit,
  key: string,
): Promise<PullRequestDiffContent> {
  const fileTotal = pullRequest.changed_files;
  const params = { ...pullParams(ref), per_page: 100 };

  updateLoadProgress(key, { phase: 'files', loaded: 0, total: fileTotal });
  let isActive = true;
  const filesRequest = paginatePullFiles(octokit, params, (loaded) => {
    if (isActive) updateLoadProgress(key, { phase: 'files', loaded, total: fileTotal });
  }).then((files) => {
    if (isActive) updateLoadProgress(key, { phase: 'diff', preview: { ref, pullRequest, files } });
    return files;
  });

  try {
    const [files, aggregatePatch] = await Promise.all([
      filesRequest,
      fetchAggregatePullRequestPatch(ref, octokit, pullRequest),
    ]);
    return { ref, pullRequest, files, patch: aggregatePatch ?? buildPatchFromFiles(files) };
  } finally {
    isActive = false;
  }
}

async function paginatePullFiles(
  octokit: Octokit,
  params: { owner: string; repo: string; pull_number: number; per_page: number },
  onProgress?: (loaded: number) => void,
): Promise<GitHubPullRequestFile[]> {
  const files: GitHubPullRequestFile[] = [];

  for await (const response of octokit.paginate.iterator(octokit.rest.pulls.listFiles, params)) {
    files.push(...response.data);
    onProgress?.(files.length);
  }

  return files;
}

async function paginateReviewComments(
  octokit: Octokit,
  params: { owner: string; repo: string; pull_number: number; per_page: number },
): Promise<GitHubPullRequestReviewComment[]> {
  const comments: GitHubPullRequestReviewComment[] = [];

  for await (const response of octokit.paginate.iterator(
    octokit.rest.pulls.listReviewComments,
    params,
  )) {
    comments.push(...response.data);
  }

  return comments;
}

export async function fetchRestPullRequestReviewComments(
  ref: GitHubPullRequestRef,
): Promise<GitHubPullRequestReviewComment[]> {
  const octokit = await getOctokit();
  return paginateReviewComments(octokit, { ...pullParams(ref), per_page: 100 });
}

async function fetchAggregatePullRequestPatch(
  ref: GitHubPullRequestRef,
  octokit: Octokit,
  pullRequest: GitHubPullRequest,
): Promise<string | null> {
  const diffParams = {
    ...pullParams(ref),
    mediaType: { format: 'diff' as const },
  };

  if (pullRequest.changed_files > GITHUB_MAX_AGGREGATE_DIFF_FILES) {
    return fetchFullPullRequestDiffWithFallbacks(ref, octokit, diffParams, pullRequest);
  }

  try {
    return await fetchPullRequestDiff(octokit, diffParams);
  } catch (error) {
    if (!isGitHubDiffTooLargeError(error)) {
      throw error;
    }

    return fetchFullPullRequestDiffWithFallbacks(ref, octokit, diffParams, pullRequest);
  }
}

async function fetchPullRequestDiff(
  octokit: Octokit,
  params: {
    owner: string;
    repo: string;
    pull_number: number;
    mediaType: { format: 'diff' };
  },
): Promise<string> {
  const { data } = await octokit.rest.pulls.get(params);
  return data as unknown as string;
}

async function fetchFullPullRequestDiffWithFallbacks(
  ref: GitHubPullRequestRef,
  octokit: Octokit,
  diffParams: {
    owner: string;
    repo: string;
    pull_number: number;
    mediaType: { format: 'diff' };
  },
  pullRequest: GitHubPullRequest,
): Promise<string | null> {
  const attempts = [
    () => fetchComparePullRequestDiff(ref, octokit, pullRequest),
    () => fetchWebPullRequestDiff(ref),
    () => fetchPullRequestDiff(octokit, diffParams),
  ];

  for (const attempt of attempts) {
    try {
      const patch = await attempt();
      if (patch.trim()) {
        return patch;
      }
    } catch {
      // Try the next source.
    }
  }

  return null;
}

async function fetchComparePullRequestDiff(
  ref: GitHubPullRequestRef,
  octokit: Octokit,
  pullRequest: GitHubPullRequest,
): Promise<string> {
  const { data } = await octokit.rest.repos.compareCommitsWithBasehead({
    owner: ref.owner,
    repo: ref.repo,
    basehead: `${pullRequest.base.sha}...${pullRequest.head.sha}`,
    mediaType: { format: 'diff' },
  });
  return data as unknown as string;
}

async function fetchWebPullRequestDiff(ref: GitHubPullRequestRef): Promise<string> {
  const url = `https://github.com/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/pull/${ref.pullNumber}.diff`;
  const response = await githubFetch(url, { credentials: 'include' });
  if (!response.ok) {
    throw await createFetchError(response);
  }

  return response.text();
}

export function buildPatchFromFiles(files: GitHubPullRequestFile[]): string {
  return files
    .map((file) => {
      if (file.patch) {
        return wrapGitHubFilePatch(file);
      }

      return buildSyntheticRenamePatch(file) ?? '';
    })
    .filter((chunk) => chunk.length > 0)
    .join('\n');
}

function buildSyntheticRenamePatch(file: GitHubPullRequestFile): string | null {
  if (file.status !== 'renamed' && file.status !== 'copied') {
    return null;
  }

  const newPath = file.filename;
  const oldPath = file.previous_filename;
  if (!oldPath || oldPath === newPath || file.changes !== 0) {
    return null;
  }

  const action = file.status === 'copied' ? 'copy' : 'rename';
  return [
    `diff --git a/${oldPath} b/${newPath}`,
    'similarity index 100%',
    `${action} from ${oldPath}`,
    `${action} to ${newPath}`,
    '',
  ].join('\n');
}

function wrapGitHubFilePatch(file: GitHubPullRequestFile): string {
  const newPath = file.filename;
  const oldPath = file.previous_filename ?? file.filename;

  let header: string;
  switch (file.status) {
    case 'added':
      header = `diff --git a/${newPath} b/${newPath}\nnew file mode 100644\n--- /dev/null\n+++ b/${newPath}\n`;
      break;
    case 'removed':
      header = `diff --git a/${oldPath} b/${oldPath}\ndeleted file mode 100644\n--- a/${oldPath}\n+++ /dev/null\n`;
      break;
    case 'renamed':
    case 'copied':
      header = `diff --git a/${oldPath} b/${newPath}\n--- a/${oldPath}\n+++ b/${newPath}\n`;
      break;
    default:
      header = `diff --git a/${oldPath} b/${newPath}\n--- a/${oldPath}\n+++ b/${newPath}\n`;
  }

  return `${header}${file.patch}`;
}

function isGitHubDiffTooLargeError(error: unknown): boolean {
  if (error instanceof RequestError) {
    if (error.status !== 406) {
      return false;
    }

    const body =
      typeof error.response?.data === 'string'
        ? error.response.data
        : JSON.stringify(error.response?.data ?? '');
    return body.includes('too_large');
  }

  if (!(error instanceof Error)) {
    return false;
  }

  return error.message.includes('406') && error.message.includes('too_large');
}

async function createFetchError(response: Response): Promise<Error> {
  const body = await response.text().catch(() => '');
  const message = body
    ? `${response.status} ${response.statusText}: ${body}`
    : `${response.status} ${response.statusText}`;
  return new Error(`GitHub API request failed (${message})`);
}
