import assert from 'node:assert/strict';

import { test, vi } from 'vite-plus/test';

const ref = {
  owner: 'example',
  repo: 'diffy',
  pullNumber: 7,
  url: 'https://github.com/example/diffy/pull/7',
};

test('shares PR metadata and starts the patch request before the file list finishes', async ({
  onTestFinished,
}) => {
  vi.stubGlobal('browser', {});

  const fileList = Promise.withResolvers<Response>();
  const patchResponse = Promise.withResolvers<Response>();
  const patchStarted = Promise.withResolvers<void>();
  const filesReady = Promise.withResolvers<void>();
  const metadata = {
    title: 'Faster loading',
    changed_files: 1,
    head: { sha: 'head' },
    base: { sha: 'base' },
  };
  const file = { filename: 'src/example.ts', patch: '@@ -1 +1 @@\n-old\n+new' };
  const patch =
    'diff --git a/src/example.ts b/src/example.ts\n--- a/src/example.ts\n+++ b/src/example.ts\n' +
    file.patch;
  let metadataRequests = 0;
  let filesRequested = false;

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(input instanceof Request ? input.url : input).pathname;
    if (path.endsWith('/files')) {
      filesRequested = true;
      return fileList.promise;
    }

    assert.equal(path, '/repos/example/diffy/pulls/7');
    if (new Headers(init?.headers).get('accept')?.includes('.diff')) {
      patchStarted.resolve();
      return patchResponse.promise;
    }

    metadataRequests++;
    return Response.json(metadata);
  });

  const {
    fetchPullRequestDiffData,
    fetchPullRequestHeadMeta,
    getLoadProgress,
    subscribeToLoadProgress,
  } = await import('./api');
  onTestFinished(
    subscribeToLoadProgress(() => {
      if (getLoadProgress(ref)?.phase === 'diff') filesReady.resolve();
    }),
  );

  const headRequest = fetchPullRequestHeadMeta(ref);
  const diffRequest = fetchPullRequestDiffData(ref);
  assert.equal(getLoadProgress(ref)?.phase, 'metadata');
  await patchStarted.promise;
  assert.equal(filesRequested, true);
  assert.equal(metadataRequests, 1);
  assert.equal(getLoadProgress(ref)?.phase, 'files');
  assert.equal(getLoadProgress({ ...ref, pullNumber: 8 }), null);

  fileList.resolve(Response.json([file]));
  await filesReady.promise;
  assert.deepEqual(getLoadProgress(ref), {
    phase: 'diff',
    preview: { ref, pullRequest: metadata, files: [file] },
  });
  patchResponse.resolve(new Response(patch));
  const [head, diff] = await Promise.all([headRequest, diffRequest]);
  assert.deepEqual(head, { title: metadata.title, sha: 'head' });
  assert.deepEqual(diff.files, [file]);
  assert.equal(diff.patch, patch);
  assert.equal(getLoadProgress(ref), null);
});
