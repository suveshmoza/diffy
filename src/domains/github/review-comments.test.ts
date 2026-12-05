import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createServer } from 'vite';

const ref = {
  owner: 'example',
  repo: 'diffy',
  pullNumber: 7,
  url: 'https://github.com/example/diffy/pull/7',
};

const REVIEW_THREADS_QUERY = /reviewThreads/;
const IS_RESOLVED_QUERY = /isResolved/;
const HUNK_HEADER_PREFIX = /^@@/;

function page<T>(nodes: T[], endCursor: string | null = null) {
  return { nodes, pageInfo: { hasNextPage: endCursor != null, endCursor } };
}

function comment(id: number, replyToId?: number) {
  return {
    fullDatabaseId: String(id),
    body: `Comment ${id}`,
    diffHunk: '@@ -7,3 +10,3 @@\n context\n-original\n+updated\n context',
    commit: { oid: 'current' },
    originalCommit: { oid: 'reviewed' },
    createdAt: '2026-12-05T10:00:00Z',
    url: `${ref.url}#discussion_r${id}`,
    state: 'SUBMITTED',
    isMinimized: false,
    minimizedReason: null,
    author: { login: 'reviewer', avatarUrl: 'https://example.com/avatar.png' },
    replyTo: replyToId == null ? null : { fullDatabaseId: String(replyToId) },
  };
}

function thread(
  id: string,
  comments: ReturnType<typeof page<ReturnType<typeof comment>>>,
  isResolved = false,
) {
  return {
    id,
    path: 'src/example.ts',
    diffSide: 'LEFT',
    startDiffSide: 'LEFT',
    line: 12,
    startLine: 10,
    originalLine: 9,
    originalStartLine: 7,
    isResolved,
    comments,
  };
}

test('review comment loading chooses the API by token and paginates GraphQL threads and replies', async (t) => {
  let token: string | null = 'test-token';
  let singlePage = false;
  let notifyTokenChange = () => {};
  const requests: Array<{ operation: string; after?: string | null }> = [];
  const previousBrowser = Object.getOwnPropertyDescriptor(globalThis, 'browser');
  Object.defineProperty(globalThis, 'browser', {
    configurable: true,
    value: {
      storage: {
        local: { get: async () => ({ githubToken: token }) },
        onChanged: {
          addListener: (listener: (changes: object, area: string) => void) => {
            notifyTokenChange = () => listener({ githubToken: {} }, 'local');
          },
        },
      },
    },
  });
  t.after(() => {
    if (previousBrowser) {
      Object.defineProperty(globalThis, 'browser', previousBrowser);
    } else {
      Reflect.deleteProperty(globalThis, 'browser');
    }
  });

  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(input instanceof Request ? input.url : input).pathname;
    if (path === '/repos/example/diffy/pulls/7/comments') {
      requests.push({ operation: 'REST' });
      return Response.json([{ id: 900 }]);
    }

    assert.equal(path, '/graphql');
    const { query, variables } = JSON.parse(String(init?.body)) as {
      query: string;
      variables: { after: string | null; id?: string };
    };

    if (query.includes('query ReviewThreadReplies')) {
      requests.push({ operation: 'ReviewThreadReplies', after: variables.after });
      assert.equal(variables.id, 'long-thread');
      if (variables.after === 'reply-20') {
        return Response.json({
          data: {
            node: {
              isResolved: false,
              comments: page(
                Array.from({ length: 100 }, (_, index) => comment(index + 21, 1)),
                'reply-120',
              ),
            },
          },
        });
      }

      assert.equal(variables.after, 'reply-120');
      return Response.json({
        data: { node: { isResolved: false, comments: page([comment(121, 1)]) } },
      });
    }

    assert.match(query, REVIEW_THREADS_QUERY);
    assert.match(query, IS_RESOLVED_QUERY);
    requests.push({ operation: 'ReviewThreads', after: variables.after });
    if (singlePage) {
      const reviewThreads = page([thread('one-thread', page([comment(1)]))]);
      return Response.json({ data: { repository: { pullRequest: { reviewThreads } } } });
    }
    const reviewThreads =
      variables.after === null
        ? page(
            [
              thread(
                'long-thread',
                page(
                  Array.from({ length: 20 }, (_, index) =>
                    comment(index + 1, index ? 1 : undefined),
                  ),
                  'reply-20',
                ),
              ),
              ...Array.from({ length: 99 }, (_, index) =>
                thread(`resolved-${index}`, page([comment(index + 200)], 'ignored'), true),
              ),
            ],
            'thread-100',
          )
        : page([
            thread('last-thread', page([comment(400), { ...comment(401), state: 'PENDING' }])),
          ]);

    return Response.json({ data: { repository: { pullRequest: { reviewThreads } } } });
  });

  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const vite = await createServer({
    root,
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    resolve: { alias: { '@': fileURLToPath(new URL('../../', import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  t.after(() => vite.close());
  const { fetchPullRequestReviewComments } = (await vite.ssrLoadModule(
    '/src/domains/github/review-comments.ts',
  )) as typeof import('./review-comments');

  const comments = await fetchPullRequestReviewComments(ref);
  assert.deepEqual(
    comments.map(({ id }) => id).toSorted((left, right) => left - right),
    [...Array.from({ length: 121 }, (_, index) => index + 1), 400],
  );
  const lastReply = comments.find(({ id }) => id === 121);
  assert.equal(lastReply?.in_reply_to_id, 1);
  assert.equal(lastReply?.thread_id, 'long-thread');
  assert.equal(lastReply?.side, 'LEFT');
  assert.equal(lastReply?.start_side, 'LEFT');
  assert.equal(lastReply?.start_line, 10);
  assert.equal(lastReply?.original_commit_id, 'reviewed');
  assert.match(lastReply?.diff_hunk ?? '', HUNK_HEADER_PREFIX);
  assert.equal(lastReply?.user.login, 'reviewer');
  assert.deepEqual(requests, [
    { operation: 'ReviewThreads', after: null },
    { operation: 'ReviewThreads', after: 'thread-100' },
    { operation: 'ReviewThreadReplies', after: 'reply-20' },
    { operation: 'ReviewThreadReplies', after: 'reply-120' },
  ]);

  singlePage = true;
  requests.length = 0;
  assert.deepEqual(
    (await fetchPullRequestReviewComments(ref)).map(({ id }) => id),
    [1],
  );
  assert.deepEqual(requests, [{ operation: 'ReviewThreads', after: null }]);

  token = null;
  notifyTokenChange();
  requests.length = 0;
  assert.deepEqual(await fetchPullRequestReviewComments(ref), [{ id: 900 }]);
  assert.deepEqual(requests, [{ operation: 'REST' }]);
});
